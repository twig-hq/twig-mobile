import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import InviteLinkScreen from '@/app/invite/[code]';
import HatchedScreen from '@/app/invite/hatched';
import JoinScreen, { HATCH_MS } from '@/app/invite/join';
import JoinedScreen from '@/app/invite/joined';
import { ToastProvider } from '@/components';
import { InvitesContext, InvitesProvider, useInvites, type InvitesValue } from '@/invites/InvitesProvider';
import { CODE_LENGTH, findCode, joinMessages, joinProblem, joinWithCode, pending } from '@/invites/join';
import { inviteMessage } from '@/invites/invites';
import { JoinedWatcher } from '@/invites/JoinedWatcher';
import { supabase } from '@/lib/supabase';
import { ConnectedList } from '@/people/ConnectedList';
import { listConnections, sinceLine, type Connection } from '@/people/connections';
import { SessionContext, type SessionValue } from '@/session';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
// what the app keeps on the phone, in memory
jest.mock('@/lib/encryptedStorage', () => {
  const kept = new Map<string, string>();
  return {
    sessionStorage: {
      getItem: async (k: string) => kept.get(k) ?? null,
      setItem: async (k: string, v: string) => void kept.set(k, v),
      removeItem: async (k: string) => void kept.delete(k),
    },
    clearLocalData: async () => kept.clear(),
  };
});
jest.mock('expo-clipboard', () => ({ getStringAsync: jest.fn(async () => '') }));
const mockConnections = jest.fn(() => [] as Connection[] | null);
jest.mock('@/people/connections', () => ({
  ...jest.requireActual('@/people/connections'),
  useConnections: () => ({ connections: mockConnections(), problem: null, reload: jest.fn() }),
}));
const mockParams = jest.fn(() => ({}) as Record<string, string | undefined>);
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams(),
  useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]),
}));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const CODE = 'K7QM2XRT';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function session(change: Partial<SessionValue> = {}): SessionValue {
  return {
    status: 'signedIn',
    session: { user: { id: 'u1' } } as unknown as Session,
    account: {
      profileId: 'me',
      displayName: 'Mom',
      timeZone: 'UTC',
      bird: { color: 'green', seed: 3, extra: 'flower' },
      role: 'parent',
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
    invites: [],
    problem: null,
    reload: jest.fn(),
    create: jest.fn(),
    cancel: jest.fn(),
    renew: jest.fn(),
    codeFor: jest.fn(async () => null),
    joined: [],
    markSeen: jest.fn(),
    ...change,
  };
}

function Wrap({
  value = session(),
  list = invites(),
  children,
}: {
  value?: SessionValue;
  list?: InvitesValue | 'real';
  children: ReactNode;
}) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SessionContext.Provider value={value}>
        <ToastProvider>
          {list === 'real' ? (
            <InvitesProvider>{children}</InvitesProvider>
          ) : (
            <InvitesContext.Provider value={list}>{children}</InvitesContext.Provider>
          )}
        </ToastProvider>
      </SessionContext.Provider>
    </SafeAreaProvider>
  );
}

/** A Supabase query that answers with `result`, whatever it is asked. */
function query(result: unknown) {
  const q: Record<string, unknown> = {};
  for (const name of ['select', 'is', 'gt', 'or', 'order', 'neq', 'eq']) q[name] = () => q;
  q.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return q;
}

const fail = (code: string, message: string, status = 400) => ({
  data: null,
  error: { code, message },
  status,
});

let replace: jest.SpyInstance;
let push: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  mockParams.mockReturnValue({});
  mockConnections.mockReturnValue([]);
  replace = jest.spyOn(router, 'replace').mockImplementation(() => {});
  push = jest.spyOn(router, 'push').mockImplementation(() => {});
  await pending.forget();
});
afterEach(() => {
  replace.mockRestore();
  push.mockRestore();
});

describe('joining with a code', () => {
  it('reads each outcome from what the database said', () => {
    expect(joinProblem({ status: 0, error: { code: '' } })).toBe('offline');
    expect(joinProblem(fail('54000', 'too many wrong codes; try again in an hour'))).toBe('tooMany');
    expect(joinProblem(fail('23505', 'you are already connected; reconnect instead', 409))).toBe('already');
    expect(joinProblem(fail('22023', 'you cannot accept your own invite'))).toBe('own');
    expect(joinProblem(fail('22023', 'this invite is no longer valid'))).toBe('noLonger');
    expect(joinProblem(fail('XX000', 'boom', 500))).toBe('other');
    expect(joinMessages.noLonger).toBe(
      'This invite has expired, been used or been cancelled. Ask for a new code.',
    );
  });

  it('sends the code and the name, and counts no answer as a wrong code', async () => {
    rpc.mockResolvedValue({ data: 'r1', error: null, status: 200 });
    expect(await joinWithCode(CODE, 'Sam')).toEqual({ ok: true, relationshipId: 'r1' });
    expect(rpc).toHaveBeenCalledWith('accept_invite', { p_secret: CODE, p_label: 'Sam' });
    rpc.mockResolvedValue({ data: null, error: null, status: 200 });
    expect(await joinWithCode(CODE, 'Sam')).toEqual({ ok: false, problem: 'wrong' });
  });

  it('finds the code in whatever was pasted', () => {
    expect(findCode('k7qm-2xrt')).toBe(CODE);
    expect(findCode('Code: K7QM 2XRT')).toBe(CODE);
    expect(findCode(inviteMessage('Mom', CODE))).toBe(CODE);
    // words that could pass for a code lose to one with a digit
    expect(findCode('MAKE SURE you enter K7QM 2XRT')).toBe(CODE);
    expect(findCode('nothing here')).toBeNull();
    expect(findCode('K7QM2XRTX')).toBeNull();
  });

  it('keeps a code from a link until it is used', async () => {
    await pending.keep(CODE);
    expect(await pending.read()).toBe(CODE);
    await pending.forget();
    expect(await pending.read()).toBeNull();
  });
});

describe('JoinScreen', () => {
  const type = async (code: string, name: string) => {
    await fireEvent.changeText(screen.getByLabelText('Invite code'), code);
    await fireEvent.changeText(screen.getByLabelText('What do you call them?'), name);
  };

  it('joins with the code and the name, hatches, then shows who you joined', async () => {
    jest.useFakeTimers();
    rpc.mockResolvedValue({ data: 'r1', error: null, status: 200 });
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
    await type('k7qm 2xrt', 'Sam');
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(rpc).toHaveBeenCalledWith('accept_invite', { p_secret: CODE, p_label: 'Sam' });
    expect(replace).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(HATCH_MS);
    });
    expect(replace).toHaveBeenCalledWith({
      pathname: '/invite/joined',
      params: { relationship: 'r1', label: 'Sam' },
    });
    jest.useRealTimers();
  });

  it('says a wrong code did not match, and clears that once the code changes', async () => {
    rpc.mockResolvedValue({ data: null, error: null, status: 200 });
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    await type(CODE, 'Sam');
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent(joinMessages.wrong);
    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'K7QM2XR');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('points someone already connected to Your people', async () => {
    rpc.mockResolvedValue(fail('23505', 'you are already connected; reconnect instead', 409));
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    await type(CODE, 'Sam');
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert')).toHaveTextContent(joinMessages.already);
    await fireEvent.press(screen.getByRole('button', { name: 'Open Your people' }));
    expect(replace).toHaveBeenCalledWith('/people');
  });

  it('pastes a code, tidying what was copied', async () => {
    (Clipboard.getStringAsync as jest.Mock).mockResolvedValueOnce('Code: k7qm-2xrt');
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Paste the code' }));
    expect(screen.getByLabelText('Invite code')).toHaveAccessibilityValue({ text: 'K 7 Q M 2 X R T' });
  });

  it('picks the code out of a whole message pasted into the boxes', async () => {
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    await fireEvent.changeText(screen.getByLabelText('Invite code'), inviteMessage('Mom', CODE));
    expect(screen.getByLabelText('Invite code')).toHaveAccessibilityValue({ text: 'K 7 Q M 2 X R T' });
  });

  it('fills in the code from a link', async () => {
    mockParams.mockReturnValue({ code: 'k7qm2xrt' });
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    expect(
      screen.getByText('Code filled in from your link. Just say what you call them and join.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Invite code')).toHaveAccessibilityValue({ text: 'K 7 Q M 2 X R T' });
  });

  it('fills in a code kept from a link opened before signing in', async () => {
    await pending.keep(CODE);
    await render(
      <Wrap>
        <JoinScreen />
      </Wrap>,
    );
    expect(screen.getByLabelText('Invite code')).toHaveAccessibilityValue({ text: 'K 7 Q M 2 X R T' });
  });

  it('explains that the preview cannot join anyone', async () => {
    await render(
      <Wrap value={session({ session: null, preview: true })}>
        <JoinScreen />
      </Wrap>,
    );
    await type(CODE, 'Sam');
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(rpc).not.toHaveBeenCalled();
    expect(screen.getByText('Joining needs a real account. Sign in with your email to try it.')).toBeTruthy();
  });
});

describe('an invite link', () => {
  it('keeps the code for after signing in', async () => {
    mockParams.mockReturnValue({ code: 'k7qm-2xrt' });
    await render(
      <Wrap value={session({ status: 'signedOut', session: null, account: null })}>
        <InviteLinkScreen />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'You have an invite' })).toBeTruthy();
    expect(await pending.read()).toBe(CODE);
  });
});

describe('the people you are connected with', () => {
  it('reads each pair with what you call them, newest first', async () => {
    const members = query({
      data: [
        {
          relationship_id: 'r1',
          user_id: 'dad',
          role: 'parent',
          relationships: { status: 'active', activated_at: '2026-10-02T10:00:00Z' },
          profiles: { display_name: 'Robert', bird_seed: 21, bird_color: 'green', bird_extra: 'hat' },
        },
        {
          relationship_id: 'r2',
          user_id: 'sam',
          role: 'child',
          relationships: { status: 'paused', activated_at: '2026-11-20T10:00:00Z' },
          profiles: { display_name: 'Sam', bird_seed: 7, bird_color: null, bird_extra: 'nope' },
        },
      ],
      error: null,
      status: 200,
    });
    const labels = query({ data: [{ contact_id: 'dad', label: 'Dad' }], error: null, status: 200 });
    from.mockImplementation((table: string) => (table === 'contact_labels' ? labels : members));
    const result = await listConnections('me');
    expect(result).toEqual({
      ok: true,
      connections: [
        {
          relationshipId: 'r2',
          personId: 'sam',
          label: 'Sam',
          role: 'child',
          status: 'paused',
          since: '2026-11-20T10:00:00Z',
          bird: { color: null, seed: 7, extra: 'none' },
        },
        {
          relationshipId: 'r1',
          personId: 'dad',
          label: 'Dad',
          role: 'parent',
          status: 'active',
          since: '2026-10-02T10:00:00Z',
          bird: { color: 'green', seed: 21, extra: 'hat' },
        },
      ],
    });
  });

  it('says how long you have been connected', () => {
    const now = new Date('2026-11-28T15:00:00Z');
    expect(sinceLine('2026-11-28T09:00:00Z', now, 'en-GB')).toBe('Connected today');
    expect(sinceLine('2026-10-02T10:00:00Z', now, 'en-GB')).toBe('Connected since October');
    expect(sinceLine('2025-10-02T10:00:00Z', now, 'en-GB')).toBe('Connected since October 2025');
  });

  it('lists each person by what you call them', async () => {
    await render(
      <Wrap>
        <ConnectedList
          connections={[
            {
              relationshipId: 'r1',
              personId: 'dad',
              label: 'Dad',
              role: 'parent',
              status: 'active',
              since: new Date().toISOString(),
              bird: { color: 'green', seed: 21, extra: 'hat' },
            },
          ]}
        />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'Connected' })).toBeTruthy();
    expect(screen.getByLabelText('Dad. Connected today')).toBeTruthy();
  });
});

describe('when someone joins', () => {
  const sam = { inviteId: 'i1', label: 'Sam', personId: 'sam', relationshipId: 'r1', acceptedAt: '' };

  it('shows the person who joined once, and only once you are in the app', async () => {
    const list = invites({ joined: [sam] });
    const view = await render(
      <Wrap value={session({ status: 'onboarding' })} list={list}>
        <JoinedWatcher />
      </Wrap>,
    );
    expect(push).not.toHaveBeenCalled();
    await view.rerender(
      <Wrap list={list}>
        <JoinedWatcher />
      </Wrap>,
    );
    expect(push).toHaveBeenCalledWith({ pathname: '/invite/hatched', params: { id: 'i1' } });
    await view.rerender(
      <Wrap list={invites({ joined: [sam] })}>
        <JoinedWatcher />
      </Wrap>,
    );
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('hatches their egg, says they joined, and remembers it was shown', async () => {
    jest.useFakeTimers();
    mockParams.mockReturnValue({ id: 'i1' });
    const list = invites({ joined: [sam] });
    const navigate = jest.spyOn(router, 'navigate').mockImplementation(() => {});
    await render(
      <Wrap list={list}>
        <HatchedScreen />
      </Wrap>,
    );
    expect(list.markSeen).toHaveBeenCalledWith('i1');
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('header', { name: 'Sam joined!' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Your people' }));
    expect(navigate).toHaveBeenCalledWith('/people');
    navigate.mockRestore();
    jest.useRealTimers();
  });

  it('tells the person who joined that you are connected', async () => {
    mockParams.mockReturnValue({ relationship: 'r1', label: 'Mom' });
    await render(
      <Wrap>
        <JoinedScreen />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'You and Mom are connected' })).toBeTruthy();
    expect(
      screen.getByRole('image', { name: "Mom's bird and yours, side by side on one twig" }),
    ).toBeTruthy();
  });

  it('celebrates each join once on this phone', async () => {
    from.mockReturnValue(
      query({
        data: [
          {
            id: 'i1',
            invitee_label: 'Sam',
            inviter_role: 'parent',
            expires_at: '2099-01-01T00:00:00Z',
            created_at: '2026-11-20T00:00:00Z',
            accepted_at: new Date().toISOString(),
            accepted_by: 'sam',
            relationship_id: 'r1',
          },
        ],
        error: null,
        status: 200,
      }),
    );
    let value: InvitesValue | undefined;
    function Probe() {
      const current = useInvites();
      useEffect(() => {
        value = current;
      });
      return null;
    }
    await render(
      <Wrap list="real">
        <Probe />
      </Wrap>,
    );
    expect(value?.joined.map((j) => j.label)).toEqual(['Sam']);
    expect(value?.invites).toEqual([]);
    await act(async () => value!.markSeen('i1'));
    expect(value?.joined).toEqual([]);
  });
});

it('codes are 8 characters', () => {
  expect(CODE_LENGTH).toBe(8);
});
