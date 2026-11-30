import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import * as SMS from 'expo-sms';
import { useEffect, type ReactNode } from 'react';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import PeopleTab from '@/app/(tabs)/people';
import NewInviteScreen from '@/app/invite/new';
import ShareInviteScreen from '@/app/invite/share';
import { INVITE_ALPHABET, ToastProvider } from '@/components';
import { supabase } from '@/lib/supabase';
import type { Store } from '@/lib/encryptedStorage';
import { cancelInvite, createInvite, inviteMessages, listInvites, problemOf } from '@/invites/api';
import { InvitesContext, InvitesProvider, useInvites, type InvitesValue } from '@/invites/InvitesProvider';
import {
  cleanLabel,
  DAY_MS,
  daysLeft,
  expiryLine,
  formatCode,
  inviteMessage,
  inviterRole,
  likelyTheir,
  sortInvites,
  spokenCode,
  statusLine,
  theirRole,
  timeToJoin,
  type Invite,
} from '@/invites/invites';
import { rememberedCodes } from '@/invites/remembered';
import { SessionContext, type SessionValue } from '@/session';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-sms', () => ({
  isAvailableAsync: jest.fn(async () => true),
  sendSMSAsync: jest.fn(async () => ({ result: 'sent' })),
}));
// the codes this phone remembers, kept in memory
jest.mock('@/invites/remembered', () => {
  const actual = jest.requireActual('@/invites/remembered');
  const kept = new Map<string, string>();
  return {
    ...actual,
    codes: actual.rememberedCodes({
      getItem: async (k: string) => kept.get(k) ?? null,
      setItem: async (k: string, v: string) => void kept.set(k, v),
      removeItem: async (k: string) => void kept.delete(k),
    }),
  };
});
// nobody is connected yet in these tests
jest.mock('@/people/connections', () => ({
  ...jest.requireActual('@/people/connections'),
  useConnections: () => ({ connections: [], problem: null, reload: jest.fn() }),
}));
const mockParams = jest.fn(() => ({}) as { id?: string });
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams(),
  // there is no navigator in these tests: a focus is the first render
  useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]),
}));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const NOW = Date.parse('2026-11-23T12:00:00Z');
const CODE = 'K7QM2XRT';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function invite(change: Partial<Invite> = {}): Invite {
  return {
    id: 'i1',
    label: 'Mom',
    their: 'parent',
    expiresAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
    createdAt: new Date().toISOString(),
    ...change,
  };
}

function session(change: Partial<SessionValue> = {}): SessionValue {
  return {
    status: 'signedIn',
    session: { user: { id: 'u1' } } as unknown as Session,
    account: {
      profileId: 'p1',
      displayName: 'Sam',
      timeZone: 'UTC',
      bird: { color: 'gold', seed: 7, extra: 'none' },
      role: 'child',
      onboarded: true,
    },
    preview: false,
    startPreview: jest.fn(),
    holdSignedOut: jest.fn(),
    setOnboarded: jest.fn(async () => {}),
    saveProfile: jest.fn(async () => {}),
    finishOnboarding: jest.fn(async () => {}),
    reloadAccount: jest.fn(),
    signOut: jest.fn(async () => ({ ok: true })),
    ...change,
  };
}

function invites(change: Partial<InvitesValue> = {}): InvitesValue {
  return {
    invites: [invite()],
    problem: null,
    reload: jest.fn(),
    create: jest.fn(async () => ({ ok: true as const, id: 'i2' })),
    cancel: jest.fn(async () => ({ ok: true as const })),
    renew: jest.fn(async () => ({ ok: true as const, id: 'i3' })),
    codeFor: jest.fn(async () => CODE),
    joined: [],
    markSeen: jest.fn(),
    ...change,
  };
}

function Wrap({
  value = session(),
  list,
  children,
}: {
  value?: SessionValue;
  list?: InvitesValue;
  children: ReactNode;
}) {
  const inner = list ? (
    <InvitesContext.Provider value={list}>{children}</InvitesContext.Provider>
  ) : (
    <InvitesProvider>{children}</InvitesProvider>
  );
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SessionContext.Provider value={value}>
        <ToastProvider>{inner}</ToastProvider>
      </SessionContext.Provider>
    </SafeAreaProvider>
  );
}

/** A Supabase query that records its filters and answers with `result`. */
function query(result: unknown) {
  const calls: [string, unknown[]][] = [];
  const q: Record<string, unknown> = {};
  for (const name of ['select', 'is', 'gt', 'or', 'order', 'neq', 'eq']) {
    q[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return q;
    };
  }
  q.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return { q, calls };
}

let push: jest.SpyInstance;
let replace: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  push = jest.spyOn(router, 'push').mockImplementation(() => {});
  replace = jest.spyOn(router, 'replace').mockImplementation(() => {});
});
afterEach(() => {
  push.mockRestore();
  replace.mockRestore();
});

describe('invite rules', () => {
  it('shows the code in two halves, and spells it out for screen readers', () => {
    expect(formatCode(CODE)).toBe('K7QM 2XRT');
    expect(spokenCode(CODE)).toBe('K 7 Q M 2 X R T');
  });

  it('gives the other person the opposite role, and guesses who you are inviting', () => {
    expect(inviterRole('parent')).toBe('child');
    expect(theirRole('child')).toBe('parent');
    expect(likelyTheir('child')).toBe('parent');
    expect(likelyTheir('parent')).toBe('child');
    expect(likelyTheir(null)).toBeNull();
  });

  it('tidies a name to at most 40 characters', () => {
    expect(cleanLabel('  Mom  ')).toBe('Mom');
    expect(cleanLabel('x'.repeat(50))).toHaveLength(40);
  });

  it('counts the days left, and says when the code has run out', () => {
    const at = (days: number) => new Date(NOW + days * DAY_MS).toISOString();
    expect(daysLeft(at(7), NOW)).toBe(7);
    expect(statusLine({ expiresAt: at(4.2) }, NOW)).toBe('5 days left');
    expect(statusLine({ expiresAt: at(0.3) }, NOW)).toBe('Last day');
    expect(statusLine({ expiresAt: at(-1) }, NOW)).toBe('Code ran out');
    expect(timeToJoin({ expiresAt: at(7) }, NOW)).toBe('The code works for 7 days.');
    expect(timeToJoin({ expiresAt: at(4.2) }, NOW)).toBe('5 days left to join.');
    expect(timeToJoin({ expiresAt: at(0.5) }, NOW)).toBe('Today is the last day to join.');
  });

  it('says the code works once, and the day it runs out', () => {
    expect(expiryLine('2026-11-29T12:00:00Z', 'en-GB')).toBe('Works once · expires Sunday 29 November');
  });

  it('writes the text message around the code', () => {
    expect(inviteMessage('Mom', CODE)).toBe(
      'Hi Mom! I would love for us to use Twig together. Get the app and enter this code: K7QM 2XRT',
    );
  });

  it('lists open invites by when they run out, then the ones that ran out', () => {
    const at = (days: number) => new Date(NOW + days * DAY_MS).toISOString();
    const list = [
      invite({ id: 'old', expiresAt: at(-3) }),
      invite({ id: 'late', expiresAt: at(6) }),
      invite({ id: 'recent', expiresAt: at(-1) }),
      invite({ id: 'soon', expiresAt: at(2) }),
    ];
    expect(sortInvites(list, NOW).map((i) => i.id)).toEqual(['soon', 'late', 'recent', 'old']);
  });
});

describe('talking to Twig', () => {
  it('makes an invite with your role, and keeps the code it returns', async () => {
    rpc.mockResolvedValue({
      data: [{ invite_id: 'i9', token: 't', code: CODE, expires_at: '2026-11-30T12:00:00Z' }],
      error: null,
      status: 200,
    });
    const result = await createInvite('parent', 'Mom');
    expect(rpc).toHaveBeenCalledWith('create_invite', { p_inviter_role: 'child', p_invitee_label: 'Mom' });
    expect(result).toMatchObject({ ok: true, made: { code: CODE, invite: { id: 'i9', their: 'parent' } } });
  });

  it('reads what went wrong', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '54000' }, status: 400 });
    expect(await createInvite('parent', 'Mom')).toEqual({ ok: false, problem: 'tooMany' });
    expect(problemOf({ status: 0, error: { code: '' } })).toBe('offline');
    expect(problemOf({ status: 500, error: { code: 'XX000' } })).toBe('other');
    expect(inviteMessages.tooMany).toMatch(/10 invites/);
  });

  it('lists the invites still waiting, and the ones used in the last week', async () => {
    const { q, calls } = query({
      data: [
        {
          id: 'i1',
          invitee_label: 'Mom',
          inviter_role: 'child',
          expires_at: '2026-11-30T12:00:00Z',
          created_at: '2026-11-23T12:00:00Z',
          accepted_at: null,
          accepted_by: null,
          relationship_id: null,
        },
        {
          id: 'i0',
          invitee_label: 'Dad',
          inviter_role: 'child',
          expires_at: '2026-11-28T12:00:00Z',
          created_at: '2026-11-21T12:00:00Z',
          accepted_at: '2026-11-22T09:00:00Z',
          accepted_by: 'dad',
          relationship_id: 'r1',
        },
      ],
      error: null,
      status: 200,
    });
    from.mockReturnValue(q);
    const result = await listInvites(NOW);
    expect(from).toHaveBeenCalledWith('relationship_invites');
    expect(calls).toContainEqual(['is', ['revoked_at', null]]);
    expect(calls).toContainEqual([
      'or',
      [`accepted_at.is.null,accepted_at.gt.${new Date(NOW - 7 * DAY_MS).toISOString()}`],
    ]);
    expect(calls).toContainEqual(['gt', ['expires_at', new Date(NOW - 30 * DAY_MS).toISOString()]]);
    expect(result).toEqual({
      ok: true,
      invites: [
        {
          id: 'i1',
          label: 'Mom',
          their: 'parent',
          expiresAt: '2026-11-30T12:00:00Z',
          createdAt: '2026-11-23T12:00:00Z',
        },
      ],
      joined: [
        {
          inviteId: 'i0',
          label: 'Dad',
          personId: 'dad',
          relationshipId: 'r1',
          acceptedAt: '2026-11-22T09:00:00Z',
        },
      ],
    });
  });

  it('cancels an invite, and counts one already gone as cancelled', async () => {
    rpc.mockResolvedValue({ data: null, error: null, status: 204 });
    expect(await cancelInvite('i1')).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('revoke_invite', { p_invite_id: 'i1' });
    rpc.mockResolvedValue({ data: null, error: { code: 'P0002' }, status: 400 });
    expect(await cancelInvite('i1')).toEqual({ ok: true });
    rpc.mockResolvedValue({ data: null, error: { code: '' }, status: 0 });
    expect(await cancelInvite('i1')).toEqual({ ok: false, problem: 'offline' });
  });
});

describe('the codes this phone remembers', () => {
  it('remembers, recalls and forgets the codes of invites that are gone', async () => {
    const kept = new Map<string, string>();
    const store: Store = {
      getItem: async (k) => kept.get(k) ?? null,
      setItem: async (k, v) => void kept.set(k, v),
      removeItem: async (k) => void kept.delete(k),
    };
    const codes = rememberedCodes(store);
    await codes.remember('a', 'AAAA2222');
    await codes.remember('b', 'BBBB3333');
    expect(await codes.recall('a')).toBe('AAAA2222');
    await codes.keepOnly(['b']);
    expect(await codes.recall('a')).toBeNull();
    expect(await codes.recall('b')).toBe('BBBB3333');
  });

  it('starts again if what was kept cannot be read', async () => {
    const codes = rememberedCodes({
      getItem: async () => 'not json',
      setItem: async () => {},
      removeItem: async () => {},
    });
    expect(await codes.recall('a')).toBeNull();
  });
});

describe('InvitesProvider', () => {
  function Probe({ onValue }: { onValue: (v: InvitesValue) => void }) {
    const value = useInvites();
    useEffect(() => {
      onValue(value);
    });
    return null;
  }

  it('loads your invites, and keeps the code of a new one for Resend', async () => {
    from.mockReturnValue(query({ data: [], error: null, status: 200 }).q);
    let value: InvitesValue | undefined;
    await render(
      <Wrap>
        <Probe onValue={(v) => (value = v)} />
      </Wrap>,
    );
    expect(value?.invites).toEqual([]);
    rpc.mockResolvedValue({
      data: [
        {
          invite_id: 'i9',
          token: 't',
          code: CODE,
          expires_at: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        },
      ],
      error: null,
      status: 200,
    });
    let made;
    await act(async () => {
      made = await value!.create('parent', 'Mom');
    });
    expect(made).toEqual({ ok: true, id: 'i9' });
    expect(value?.invites?.map((i) => i.label)).toEqual(['Mom']);
    expect(await value!.codeFor('i9')).toBe(CODE);
  });

  it('makes pretend codes in the development preview, without asking Twig', async () => {
    let value: InvitesValue | undefined;
    await render(
      <Wrap value={session({ session: null, preview: true, account: null })}>
        <Probe onValue={(v) => (value = v)} />
      </Wrap>,
    );
    let made: { ok: boolean; id?: string } = { ok: false };
    await act(async () => {
      made = await value!.create('child', 'Alex');
    });
    expect(rpc).not.toHaveBeenCalled();
    const code = await value!.codeFor(made.id!);
    expect(code).toHaveLength(8);
    expect([...code!].every((c) => INVITE_ALPHABET.includes(c))).toBe(true);
    await act(async () => {
      await value!.cancel(made.id!);
    });
    expect(value?.invites).toEqual([]);
  });
});

describe('NewInviteScreen', () => {
  it('guesses a parent for a son or daughter, and makes the invite once it has a name', async () => {
    const list = invites();
    await render(
      <Wrap list={list}>
        <NewInviteScreen />
      </Wrap>,
    );
    expect(screen.getByRole('radio', { name: 'Parent' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Create invite' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('What do you call them?'), '  Mom ');
    expect(screen.getByRole('image', { name: 'Your bird, and an egg for Mom until they join' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Create invite' }));
    expect(list.create).toHaveBeenCalledWith('parent', 'Mom');
    expect(replace).toHaveBeenCalledWith({ pathname: '/invite/share', params: { id: 'i2' } });
  });

  it('asks who they are when it cannot guess, and says why an invite was not made', async () => {
    const list = invites({
      create: jest.fn(async () => ({ ok: false as const, problem: 'tooMany' as const })),
    });
    await render(
      <Wrap list={list} value={session({ account: { ...session().account!, role: null } })}>
        <NewInviteScreen />
      </Wrap>,
    );
    await fireEvent.changeText(screen.getByLabelText('What do you call them?'), 'Alex');
    expect(screen.getByRole('button', { name: 'Create invite' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Son or daughter' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create invite' }));
    expect(list.create).toHaveBeenCalledWith('child', 'Alex');
    expect(screen.getByRole('alert')).toHaveTextContent(inviteMessages.tooMany);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('ShareInviteScreen', () => {
  beforeEach(() => mockParams.mockReturnValue({ id: 'i1' }));

  it('shows the code and the message, and copies, texts or shares it', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(
      <Wrap list={invites()}>
        <ShareInviteScreen />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'Your invite is ready' })).toBeTruthy();
    expect(screen.getByText('Send it to Mom. The code works for 7 days.')).toBeTruthy();
    expect(screen.getByLabelText('Code: K 7 Q M 2 X R T')).toHaveTextContent('K7QM 2XRT');
    const message = inviteMessage('Mom', CODE);
    expect(screen.getByText(message)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Copy the code' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(CODE);
    expect(screen.getByText('Code copied', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Text it to Mom' }));
    expect(SMS.sendSMSAsync).toHaveBeenCalledWith([], message);

    await fireEvent.press(screen.getByRole('button', { name: 'More ways to share' }));
    expect(share).toHaveBeenCalledWith({ message });
    share.mockRestore();
  });

  it('offers the share sheet alone where texts cannot be sent', async () => {
    (SMS.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await render(
      <Wrap list={invites()}>
        <ShareInviteScreen />
      </Wrap>,
    );
    expect(screen.queryByRole('button', { name: 'Text it to Mom' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Share the invite' })).toBeTruthy();
  });

  it('offers a new code when this phone no longer has the old one', async () => {
    const setParams = jest.spyOn(router, 'setParams').mockImplementation(() => {});
    const list = invites({ codeFor: jest.fn(async () => null) });
    await render(
      <Wrap list={list}>
        <ShareInviteScreen />
      </Wrap>,
    );
    expect(screen.getByText('Make a new code for Mom?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Make a new code' }));
    expect(list.renew).toHaveBeenCalledWith('i1');
    expect(setParams).toHaveBeenCalledWith({ id: 'i3' });
    setParams.mockRestore();
  });

  it('says so when the invite was used or cancelled meanwhile', async () => {
    await render(
      <Wrap list={invites({ invites: [] })}>
        <ShareInviteScreen />
      </Wrap>,
    );
    expect(screen.getByText('This invite is gone')).toBeTruthy();
  });
});

describe('Your people', () => {
  it('invites someone when nobody is here yet', async () => {
    const list = invites({ invites: [] });
    await render(
      <Wrap list={list}>
        <PeopleTab />
      </Wrap>,
    );
    expect(list.reload).toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'It is quiet on your twig' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Invite someone' }));
    expect(push).toHaveBeenCalledWith('/invite/new');
  });

  it('lists the people waiting to hatch, with Resend and Cancel', async () => {
    const list = invites();
    await render(
      <Wrap list={list}>
        <PeopleTab />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'Waiting to hatch' })).toBeTruthy();
    expect(screen.getByText('7 days left')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend the invite for Mom' }));
    expect(push).toHaveBeenCalledWith({ pathname: '/invite/share', params: { id: 'i1' } });

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel the invite for Mom' }));
    expect(screen.getByRole('header', { name: 'Cancel the invite for Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel invite' }));
    expect(list.cancel).toHaveBeenCalledWith('i1');
  });

  it('makes a new code for an invite that ran out', async () => {
    const list = invites({ invites: [invite({ expiresAt: new Date(Date.now() - DAY_MS).toISOString() })] });
    await render(
      <Wrap list={list}>
        <PeopleTab />
      </Wrap>,
    );
    expect(screen.getByText('Code ran out')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resend the invite for Mom' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'New code for Mom' }));
    expect(list.renew).toHaveBeenCalledWith('i1');
    expect(push).toHaveBeenCalledWith({ pathname: '/invite/share', params: { id: 'i3' } });
  });

  it('offers to try again when the list does not load', async () => {
    const list = invites({ invites: null, problem: 'offline' });
    await render(
      <Wrap list={list}>
        <PeopleTab />
      </Wrap>,
    );
    expect(screen.getByText("Your people didn't load. Check your connection and try again.")).toBeTruthy();
  });
});
