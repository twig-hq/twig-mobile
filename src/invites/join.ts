import { supabase } from '@/lib/supabase';
import { sessionStorage, type Store } from '@/lib/encryptedStorage';

// Joining someone with the code they sent. accept_invite (in
// supabase/migrations/0001_init.sql) does the work: it locks the invite so it
// is used once, checks blocks and existing pairs, makes the pair and saves
// what each person calls the other. A wrong code is counted, and after 10
// wrong codes in an hour the person has to wait.

export const CODE_LENGTH = 8;

// two groups of four from the code alphabet (no 0, O, 1 or I), maybe split by a space or dash
// (no lookbehind: the start is matched as the text's start or a character that is not a letter or digit)
const CODE_IN_TEXT =
  /(?:^|[^A-Za-z0-9])([A-HJ-NP-Za-hj-np-z2-9]{4})[ -]?([A-HJ-NP-Za-hj-np-z2-9]{4})(?![A-Za-z0-9])/g;

/**
 * The invite code in whatever was pasted: just the code, or the whole
 * message ("…enter this code: K7QM 2XRT"). Ordinary words can look like a
 * code too, so it prefers one with a digit in it, then one in capitals, as
 * the message writes it.
 */
export function findCode(text: string): string | null {
  const score = (c: string) => (/\d/.test(c) ? 2 : 0) + (c === c.toUpperCase() ? 1 : 0);
  let best: string | null = null;
  for (const m of text.matchAll(CODE_IN_TEXT)) {
    const c = m[1] + m[2];
    if (best === null || score(c) > score(best)) best = c;
  }
  return best ? best.toUpperCase() : null;
}

export type JoinProblem = 'wrong' | 'tooMany' | 'noLonger' | 'own' | 'already' | 'offline' | 'other';

/** What each outcome says, from the "every outcome" board on the design canvas. */
export const joinMessages: Record<JoinProblem, string> = {
  wrong: 'That code did not match. Check the message and try again.',
  tooMany: 'Too many wrong codes. Try again in an hour.',
  // used, cancelled, expired and blocked all read the same: the code no longer says who sent it
  noLonger: 'This invite has expired, been used or been cancelled. Ask for a new code.',
  own: 'This is the code you made. Send it to the other person instead.',
  already: 'You two are already connected. You can find them in Your people.',
  offline: "Can't reach Twig. Check your connection and try again.",
  other: "That didn't work. Try again in a moment.",
};

/** The outcome, from what accept_invite raised. Status 0 means the request never reached Twig. */
export function joinProblem(result: {
  status: number;
  error: { code?: string; message?: string } | null;
}): JoinProblem {
  if (result.status === 0) return 'offline';
  const { code, message = '' } = result.error ?? {};
  if (code === '54000') return 'tooMany';
  if (code === '23505') return 'already';
  if (code === '22023') return /own invite/i.test(message) ? 'own' : 'noLonger';
  return 'other';
}

export async function joinWithCode(
  code: string,
  label: string,
): Promise<{ ok: true; relationshipId: string } | { ok: false; problem: JoinProblem }> {
  const result = await supabase.rpc('accept_invite', { p_secret: code, p_label: label });
  if (result.error) return { ok: false, problem: joinProblem(result) };
  // no such invite: accept_invite counts the guess and returns nothing
  if (!result.data) return { ok: false, problem: 'wrong' };
  return { ok: true, relationshipId: result.data };
}

const PENDING = 'twig.pending-invite.v1';

/**
 * A code from an invite link, kept until the person has signed in and can
 * join. Kept encrypted, like the session.
 */
export function pendingInvite(store: Store = sessionStorage) {
  return {
    keep: (code: string) => store.setItem(PENDING, code),
    read: async (): Promise<string | null> => {
      try {
        return await store.getItem(PENDING);
      } catch {
        return null;
      }
    },
    forget: () => store.removeItem(PENDING),
  };
}

export const pending = pendingInvite();
