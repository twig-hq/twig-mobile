import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { INVITE_ALPHABET } from '@/components';
import { useSession } from '@/session';

import { cancelInvite, createInvite, listInvites, type Failed, type InviteProblem, type Joined } from './api';
import { DAY_MS, isExpired, sortInvites, type Invite, type Their } from './invites';
import { codes as phoneCodes, seen } from './remembered';

/** While someone is still to join, how often to look for them. */
export const WATCH_MS = 30_000;

export type InvitesValue = {
  /** Your waiting invites, open ones first. Null until the first load. */
  invites: Invite[] | null;
  /** Why the list could not load, if it could not. */
  problem: InviteProblem | null;
  reload: () => void;
  create: (their: Their, label: string) => Promise<{ ok: true; id: string } | Failed>;
  cancel: (id: string) => Promise<{ ok: true } | Failed>;
  /** A new code for the same person. The old one stops working. */
  renew: (id: string) => Promise<{ ok: true; id: string } | Failed>;
  /** The code, if this phone made it and still remembers it. */
  codeFor: (id: string) => Promise<string | null>;
  /** People who joined with your invites and have not been celebrated on this phone yet. */
  joined: Joined[];
  /** Their "joined!" moment has been shown. */
  markSeen: (inviteId: string) => void;
};

export const InvitesContext = createContext<InvitesValue | null>(null);

type Loaded = { owner: string; invites: Invite[]; joined: Joined[] };

/** The development preview's codes are made here and never reach Twig. */
function pretendCode(): string {
  return Array.from({ length: 8 }, () => INVITE_ALPHABET[Math.floor(Math.random() * 32)]).join('');
}

export function InvitesProvider({ children }: { children: ReactNode }) {
  const { session, preview } = useSession();
  const previewing = preview && !session;
  const owner = previewing ? 'preview' : (session?.user.id ?? null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<InviteProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  // the preview's invites and codes live in memory only
  const [pretend] = useState(() => new Map<string, string>());
  // codes made since the app opened, kept even if a list that was already on its way leaves them out
  const [madeHere] = useState(() => new Set<string>());
  // the joins already celebrated here; null until read
  const [shown, setShown] = useState<{ owner: string; ids: string[] } | null>(null);

  useEffect(() => {
    if (!owner || owner === 'preview') return;
    let live = true;
    listInvites().then(async (result) => {
      if (!live) return;
      if (!result.ok) {
        setProblem(result.problem);
        return;
      }
      setProblem(null);
      setLoaded({ owner, invites: result.invites, joined: result.joined });
      await phoneCodes.keepOnly([...result.invites.map((i) => i.id), ...madeHere]);
    });
    return () => {
      live = false;
    };
  }, [owner, attempt, madeHere]);

  useEffect(() => {
    if (!owner || owner === 'preview') return;
    let live = true;
    seen.read().then((ids) => live && setShown({ owner, ids }));
    return () => {
      live = false;
    };
  }, [owner]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // look again when the app comes back to the front, and every so often while someone is still to join
  const mine = loaded && loaded.owner === owner ? loaded.invites : null;
  const waiting = Boolean(mine?.some((i) => !isExpired(i)));
  useEffect(() => {
    if (!owner || owner === 'preview') return;
    const back = AppState.addEventListener('change', (state) => state === 'active' && reload());
    const timer = waiting
      ? setInterval(() => AppState.currentState === 'active' && reload(), WATCH_MS)
      : undefined;
    return () => {
      back.remove();
      if (timer) clearInterval(timer);
    };
  }, [owner, waiting, reload]);

  const invites = useMemo(
    () => (owner === 'preview' ? sortInvites(mine ?? []) : mine ? sortInvites(mine) : null),
    [owner, mine],
  );

  const put = useCallback(
    (change: (list: Invite[]) => Invite[]) => {
      if (!owner) return;
      setLoaded((l) => {
        const current = l && l.owner === owner ? l : { owner, invites: [], joined: [] };
        return { ...current, invites: change(current.invites) };
      });
    },
    [owner],
  );

  const create = useCallback(
    async (their: Their, label: string): Promise<{ ok: true; id: string } | Failed> => {
      if (owner === 'preview') {
        const now = Date.now();
        const invite: Invite = {
          id: `preview-${now}`,
          label,
          their,
          expiresAt: new Date(now + 7 * DAY_MS).toISOString(),
          createdAt: new Date(now).toISOString(),
        };
        pretend.set(invite.id, pretendCode());
        put((list) => [invite, ...list]);
        return { ok: true, id: invite.id };
      }
      const result = await createInvite(their, label);
      if (!result.ok) return result;
      const { invite, code } = result.made;
      madeHere.add(invite.id);
      await phoneCodes.remember(invite.id, code);
      put((list) => [invite, ...list.filter((i) => i.id !== invite.id)]);
      return { ok: true, id: invite.id };
    },
    [owner, pretend, madeHere, put],
  );

  const cancel = useCallback(
    async (id: string): Promise<{ ok: true } | Failed> => {
      if (owner !== 'preview') {
        const result = await cancelInvite(id);
        if (!result.ok) return result;
      }
      put((list) => list.filter((i) => i.id !== id));
      return { ok: true };
    },
    [owner, put],
  );

  const renew = useCallback(
    async (id: string): Promise<{ ok: true; id: string } | Failed> => {
      const old = mine?.find((i) => i.id === id);
      if (!old) return { ok: false, problem: 'other' };
      const made = await create(old.their, old.label);
      if (!made.ok) return made;
      // the old code stops working; if that fails it still runs out by itself
      await cancel(id);
      return made;
    },
    [mine, create, cancel],
  );

  const codeFor = useCallback(
    async (id: string) => (owner === 'preview' ? (pretend.get(id) ?? null) : phoneCodes.recall(id)),
    [owner, pretend],
  );

  const joinedAll = loaded && loaded.owner === owner ? loaded.joined : null;
  const joined = useMemo(
    () =>
      joinedAll && shown && shown.owner === owner
        ? joinedAll.filter((j) => !shown.ids.includes(j.inviteId))
        : [],
    [joinedAll, shown, owner],
  );
  const markSeen = useCallback(
    (inviteId: string) => {
      if (!owner) return;
      setShown((s) => ({ owner, ids: [...(s && s.owner === owner ? s.ids : []), inviteId] }));
      seen.add(inviteId).catch(() => {});
    },
    [owner],
  );

  const value = useMemo<InvitesValue>(
    () => ({
      invites,
      problem: invites ? null : problem,
      reload,
      create,
      cancel,
      renew,
      codeFor,
      joined,
      markSeen,
    }),
    [invites, problem, reload, create, cancel, renew, codeFor, joined, markSeen],
  );
  return <InvitesContext.Provider value={value}>{children}</InvitesContext.Provider>;
}

export function useInvites(): InvitesValue {
  const value = useContext(InvitesContext);
  if (!value) throw new Error('useInvites needs an <InvitesProvider> above it');
  return value;
}
