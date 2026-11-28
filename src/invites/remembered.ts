import { sessionStorage, type Store } from '@/lib/encryptedStorage';

// The database keeps only a code's HMAC, so this phone remembers the codes it
// made, to share the same code again with Resend. They are kept encrypted,
// like the sign-in session, and go with everything else on sign-out. Another
// phone, or this one after signing out, makes a new code instead.

const KEY = 'twig.invite-codes.v1';

type Codes = Record<string, string>;

export function rememberedCodes(store: Store = sessionStorage) {
  const read = async (): Promise<Codes> => {
    try {
      const raw = await store.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Codes) : {};
    } catch {
      return {};
    }
  };
  const write = (codes: Codes) => store.setItem(KEY, JSON.stringify(codes));

  return {
    async remember(id: string, code: string): Promise<void> {
      await write({ ...(await read()), [id]: code });
    },
    async recall(id: string): Promise<string | null> {
      return (await read())[id] ?? null;
    },
    /** Forgets the codes of invites that are gone: used, cancelled or long expired. */
    async keepOnly(ids: string[]): Promise<void> {
      const codes = await read();
      const kept = Object.fromEntries(Object.entries(codes).filter(([id]) => ids.includes(id)));
      if (Object.keys(kept).length !== Object.keys(codes).length) await write(kept);
    },
  };
}

export const codes = rememberedCodes();

const SEEN = 'twig.joined-seen.v1';

/** The invites whose "joined!" moment this phone has already shown. */
export function seenJoins(store: Store = sessionStorage) {
  const read = async (): Promise<string[]> => {
    try {
      const raw = await store.getItem(SEEN);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };
  return {
    read,
    async add(id: string): Promise<void> {
      const ids = await read();
      // the last 50 is plenty: the app only tells you about the past week
      if (!ids.includes(id)) await store.setItem(SEEN, JSON.stringify([...ids, id].slice(-50)));
    },
  };
}

export const seen = seenJoins();
