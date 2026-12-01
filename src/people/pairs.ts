import { cleanLabel } from '@/invites/invites';
import { supabase } from '@/lib/supabase';

// What you can change about one pair, from its sheet. The database checks
// each one: only members can change a pair, only an active pair can be
// paused, and a block stops any way back. None of these send the other
// person a notification, except asking to resume, reopen or come back
// (Architecture §13).

export type PairProblem = 'offline' | 'changed' | 'refused' | 'other';

export const pairMessages: Record<PairProblem, string> = {
  offline: "Can't reach Twig. Check your connection and try again.",
  changed: 'Something changed in the meantime. Have another look.',
  refused: "This twig can't be reopened.",
  other: "That didn't work. Try again in a moment.",
};

export type PairResult = { ok: true } | { ok: false; problem: PairProblem };
/** Asking to come back: straight back together, or waiting for the other person's yes. */
export type BackResult = { ok: true; now: 'active' | 'requested' } | { ok: false; problem: PairProblem };

type Reply = { status: number; error: { code?: string } | null };

function failure(result: Reply): { ok: false; problem: PairProblem } {
  if (result.status === 0) return { ok: false, problem: 'offline' };
  const code = result.error?.code;
  // the other person paused or ended it first, or it is gone
  if (code === '22023' || code === 'P0002') return { ok: false, problem: 'changed' };
  // a block in either direction, they left Twig, or they are already paired with you again
  if (code === '42501' || code === '23505') return { ok: false, problem: 'refused' };
  return { ok: false, problem: 'other' };
}

const outcome = (result: Reply): PairResult => (result.error ? failure(result) : { ok: true });

export type PairActions = {
  rename: (personId: string, label: string) => Promise<PairResult>;
  setMuted: (relationshipId: string, muted: boolean) => Promise<PairResult>;
  pause: (relationshipId: string) => Promise<PairResult>;
  /** End, keeping the history; or leave (withdraw); or block, which ends it too. */
  end: (relationshipId: string, choice: { leave: boolean; block: boolean }) => Promise<PairResult>;
  /** Resume, reopen or come back; or say yes to the other person asking. */
  comeBack: (relationshipId: string) => Promise<BackResult>;
  /** Cancel your request, or say "not now" to theirs. */
  notNow: (relationshipId: string) => Promise<PairResult>;
  unblock: (personId: string) => Promise<PairResult>;
};

/** The real thing, for your own pairs. `me` is your profile id. */
export function pairActions(me: string): PairActions {
  return {
    async rename(personId, typed) {
      const label = cleanLabel(typed);
      // you may not have named them yet when you joined with their code
      const updated = await supabase
        .from('contact_labels')
        .update({ label })
        .eq('owner_id', me)
        .eq('contact_id', personId)
        .select('contact_id');
      if (updated.error || updated.data.length > 0) return outcome(updated);
      return outcome(
        await supabase.from('contact_labels').insert({ owner_id: me, contact_id: personId, label }),
      );
    },
    async setMuted(relationshipId, muted) {
      return outcome(
        await supabase
          .from('relationship_preferences')
          .update({ notifications_muted: muted })
          .eq('relationship_id', relationshipId)
          .eq('user_id', me),
      );
    },
    async pause(relationshipId) {
      return outcome(await supabase.rpc('pause_relationship', { p_relationship_id: relationshipId }));
    },
    async end(relationshipId, { leave, block }) {
      return outcome(
        await supabase.rpc('end_relationship', {
          p_relationship_id: relationshipId,
          p_withdraw: leave,
          p_block: block,
        }),
      );
    },
    async comeBack(relationshipId) {
      const result = await supabase.rpc('reconnect_relationship', { p_relationship_id: relationshipId });
      if (result.error) return failure(result);
      return { ok: true, now: result.data === 'active' ? 'active' : 'requested' };
    },
    async notNow(relationshipId) {
      return outcome(
        await supabase.rpc('reconnect_relationship', { p_relationship_id: relationshipId, p_accept: false }),
      );
    },
    async unblock(personId) {
      return outcome(await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', personId));
    },
  };
}

/** For the development screens: everything works and nothing is saved. */
export const pretendActions: PairActions = {
  rename: async () => ({ ok: true }),
  setMuted: async () => ({ ok: true }),
  pause: async () => ({ ok: true }),
  end: async () => ({ ok: true }),
  comeBack: async () => ({ ok: true, now: 'requested' }),
  notNow: async () => ({ ok: true }),
  unblock: async () => ({ ok: true }),
};
