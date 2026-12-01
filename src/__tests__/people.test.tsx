import type { Session } from '@supabase/supabase-js';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import PeopleTab from '@/app/(tabs)/people';
import { ToastProvider } from '@/components';
import { InvitesContext, type InvitesValue } from '@/invites/InvitesProvider';
import type { Invite } from '@/invites/invites';
import { supabase } from '@/lib/supabase';
import {
  birdsLegend,
  connectionLine,
  listConnections,
  sinceLine,
  theirTime,
  type Connection,
} from '@/people/connections';
import { twigLabel } from '@/people/FamilyTwig';
import { SessionContext, type SessionValue } from '@/session';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
const mockConnections = jest.fn(() => [] as Connection[] | null);
jest.mock('@/people/connections', () => ({
  ...jest.requireActual('@/people/connections'),
  useConnections: () => ({ connections: mockConnections(), problem: null, reload: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]),
}));

const from = supabase.from as jest.Mock;
const NOW = new Date('2026-11-28T15:00:00Z');

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function person(change: Partial<Connection> = {}): Connection {
  return {
    relationshipId: 'r1',
    personId: 'p1',
    label: 'Mom',
    role: 'parent',
    status: 'active',
    since: '2026-10-14T10:00:00Z',
    statusSince: '2026-10-14T10:00:00Z',
    endedMode: null,
    timeZone: 'America/Toronto',
    pausedByYou: false,
    request: null,
    muted: false,
    youLeft: false,
    blocked: false,
    bird: { color: 'green', seed: 3, extra: 'flower' },
    ...change,
  };
}

const waiting: Invite = {
  id: 'i1',
  label: 'Grandma',
  their: 'parent',
  expiresAt: new Date(Date.now() + 5 * 86400000).toISOString(),
  createdAt: new Date().toISOString(),
};

function session(): SessionValue {
  return {
    status: 'signedIn',
    session: { user: { id: 'u1' } } as unknown as Session,
    account: {
      profileId: 'me',
      displayName: 'Sam',
      timeZone: 'America/Toronto',
      bird: { color: 'gold', seed: 7, extra: 'headphones' },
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
  };
}

function invites(list: Invite[]): InvitesValue {
  return {
    invites: list,
    problem: null,
    reload: jest.fn(),
    create: jest.fn(),
    cancel: jest.fn(),
    renew: jest.fn(),
    codeFor: jest.fn(async () => null),
    joined: [],
    markSeen: jest.fn(),
  };
}

function Wrap({ list = [], children }: { list?: Invite[]; children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SessionContext.Provider value={session()}>
        <ToastProvider>
          <InvitesContext.Provider value={invites(list)}>{children}</InvitesContext.Provider>
        </ToastProvider>
      </SessionContext.Provider>
    </SafeAreaProvider>
  );
}

/** A Supabase query that answers with `result`, whatever it is asked. */
function query(result: unknown) {
  const q: Record<string, unknown> = {};
  for (const name of ['select', 'neq', 'eq']) q[name] = () => q;
  q.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return q;
}

/** relationship_members: the other people with `.neq('user_id', me)`, your own rows with `.eq`. */
function members(theirs: unknown, yours: unknown) {
  return { select: () => ({ neq: () => query(theirs), eq: () => query(yours) }) };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConnections.mockReturnValue([]);
});

describe('reading your pairs', () => {
  it('reads each pair with what you call them, how it stands and whether you muted it', async () => {
    const theirs = {
      data: [
        {
          relationship_id: 'r2',
          user_id: 'sam',
          role: 'child',
          relationships: {
            status: 'paused',
            created_at: '2026-11-20T10:00:00Z',
            activated_at: '2026-11-22T10:00:00Z',
            status_changed_at: '2026-11-25T10:00:00Z',
            status_changed_by: 'me',
            ended_mode: null,
            reconnect_requested_by: null,
          },
          profiles: {
            display_name: 'Sam',
            timezone: 'Europe/London',
            bird_seed: 7,
            bird_color: null,
            bird_extra: 'nope',
          },
        },
        {
          relationship_id: 'r1',
          user_id: 'dad',
          role: 'parent',
          relationships: {
            status: 'active',
            created_at: '2026-10-02T10:00:00Z',
            activated_at: '2026-10-02T10:00:00Z',
            status_changed_at: '2026-10-02T10:00:00Z',
            status_changed_by: null,
            ended_mode: null,
            reconnect_requested_by: 'dad',
          },
          profiles: {
            display_name: 'Robert',
            timezone: 'America/Toronto',
            bird_seed: 21,
            bird_color: 'green',
            bird_extra: 'hat',
          },
        },
      ],
      error: null,
      status: 200,
    };
    const yours = {
      data: [
        { relationship_id: 'r1', withdrawn_at: null },
        { relationship_id: 'r2', withdrawn_at: null },
      ],
      error: null,
      status: 200,
    };
    const labels = query({ data: [{ contact_id: 'dad', label: 'Dad' }], error: null, status: 200 });
    const prefs = query({
      data: [
        { relationship_id: 'r2', notifications_muted: true },
        { relationship_id: 'r1', notifications_muted: false },
      ],
      error: null,
      status: 200,
    });
    const blocks = query({ data: [{ blocked_id: 'sam' }], error: null, status: 200 });
    const tables: Record<string, unknown> = {
      relationship_members: members(theirs, yours),
      contact_labels: labels,
      relationship_preferences: prefs,
      blocks,
    };
    from.mockImplementation((table: string) => tables[table]);
    const result = await listConnections('me');
    expect(result).toEqual({
      ok: true,
      // the active pair first, even though the paused one is newer
      connections: [
        {
          relationshipId: 'r1',
          personId: 'dad',
          label: 'Dad',
          role: 'parent',
          status: 'active',
          since: '2026-10-02T10:00:00Z',
          statusSince: '2026-10-02T10:00:00Z',
          endedMode: null,
          timeZone: 'America/Toronto',
          pausedByYou: false,
          request: 'theirs',
          muted: false,
          youLeft: false,
          blocked: false,
          bird: { color: 'green', seed: 21, extra: 'hat' },
        },
        {
          relationshipId: 'r2',
          personId: 'sam',
          label: 'Sam',
          role: 'child',
          status: 'paused',
          since: '2026-11-20T10:00:00Z',
          statusSince: '2026-11-25T10:00:00Z',
          endedMode: null,
          timeZone: 'Europe/London',
          pausedByYou: true,
          request: null,
          muted: true,
          youLeft: false,
          blocked: true,
          bird: { color: null, seed: 7, extra: 'none' },
        },
      ],
    });
  });

  it('says so when Twig cannot be reached', async () => {
    const offline = { data: null, error: { code: '' }, status: 0 };
    from.mockReturnValue({ select: () => ({ neq: () => query(offline) }) });
    expect(await listConnections('me')).toEqual({ ok: false, problem: 'offline' });
  });
});

describe('the line under each name', () => {
  it('gives who they are, and the time where they are when it is not yours', () => {
    expect(theirTime('Europe/London', 'America/Toronto', NOW, 'en-GB')).toBe('15:00');
    expect(theirTime('America/Toronto', 'America/Toronto', NOW)).toBeNull();
    // another name for the same clock
    expect(theirTime('America/New_York', 'America/Toronto', NOW)).toBeNull();
    expect(theirTime('Not/AZone', 'America/Toronto', NOW)).toBeNull();
    expect(connectionLine(person({ timeZone: 'Europe/London' }), 'America/Toronto', NOW, 'en-GB')).toBe(
      'Your parent · it is 15:00 for them',
    );
    expect(connectionLine(person({ role: 'child' }), 'America/Toronto', NOW, 'en-GB')).toBe(
      'Your son or daughter · connected since October',
    );
  });

  it('says when a pair was paused, and what an ended pair can still do', () => {
    expect(
      connectionLine(person({ status: 'paused', statusSince: '2026-11-02T10:00:00Z' }), 'UTC', NOW, 'en-GB'),
    ).toBe('Paused since 2 November');
    expect(connectionLine(person({ status: 'ended', endedMode: 'kept_history' }), 'UTC', NOW)).toBe(
      'Ended · you can both still read your history',
    );
    expect(connectionLine(person({ status: 'ended', endedMode: 'withdrawn' }), 'UTC', NOW)).toBe(
      'Ended · you can still read your history',
    );
    expect(
      connectionLine(person({ status: 'ended', endedMode: 'withdrawn', youLeft: true }), 'UTC', NOW),
    ).toBe('You left · you can still read your own posts');
  });

  it('says when someone is waiting for a yes', () => {
    const asked = (change: Partial<Connection>) => connectionLine(person(change), 'UTC', NOW);
    expect(asked({ status: 'paused', request: 'theirs' })).toBe('Wants to resume · tap to answer');
    expect(asked({ status: 'ended', endedMode: 'kept_history', request: 'theirs' })).toBe(
      'Wants to reopen · tap to answer',
    );
    expect(asked({ status: 'ended', endedMode: 'withdrawn', request: 'theirs' })).toBe(
      'Wants to come back · tap to answer',
    );
    expect(asked({ status: 'paused', request: 'yours' })).toBe('Paused · waiting for them to say yes');
  });

  it('counts the time together', () => {
    expect(sinceLine('2026-11-28T09:00:00Z', NOW, 'en-GB')).toBe('Connected today');
    expect(sinceLine('2026-10-02T10:00:00Z', NOW, 'en-GB')).toBe('Connected since October');
    expect(sinceLine('2025-10-02T10:00:00Z', NOW, 'en-GB')).toBe('Connected since October 2025');
  });

  it('explains sleeping and faded birds only when there are some', () => {
    expect(birdsLegend([person()])).toBeNull();
    expect(birdsLegend([person({ status: 'paused' })])).toBe('A sleeping bird is paused.');
    expect(birdsLegend([person({ status: 'paused' }), person({ status: 'ended' })])).toBe(
      'A sleeping bird is paused, a faded one has ended.',
    );
  });

  it('names everyone on the twig for screen readers', () => {
    expect(twigLabel([person(), person({ label: 'Dad', status: 'paused' })], [waiting])).toBe(
      'Your people on a twig: Mom, Dad (paused) and Grandma (invited)',
    );
    expect(twigLabel([person()], [])).toBe('Your people on a twig: Mom');
  });
});

describe('Your people', () => {
  it('shows everyone: pairs as they stand, muted ones marked, then the invites', async () => {
    mockConnections.mockReturnValue([
      person({ timeZone: 'America/Toronto' }),
      person({
        relationshipId: 'r2',
        label: 'Dad',
        status: 'paused',
        statusSince: '2026-11-02T10:00:00Z',
        muted: true,
      }),
      person({ relationshipId: 'r3', label: 'Jo', status: 'ended', endedMode: 'kept_history' }),
    ]);
    await render(
      <Wrap list={[waiting]}>
        <PeopleTab />
      </Wrap>,
    );
    expect(
      screen.getByRole('image', { name: /^Your people on a twig: Mom, Dad \(paused\), Jo \(ended\)/ }),
    ).toBeTruthy();
    expect(screen.getByLabelText(/^Mom\. Your parent · connected since/)).toBeTruthy();
    expect(screen.getByLabelText(/^Dad, muted\. Paused since/)).toBeTruthy();
    expect(screen.getByLabelText('Jo. Ended · you can both still read your history')).toBeTruthy();
    expect(screen.getByText('A sleeping bird is paused, a faded one has ended.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Waiting to hatch' })).toBeTruthy();
  });

  it("opens a person's sheet when you tap them", async () => {
    mockConnections.mockReturnValue([person()]);
    await render(
      <Wrap>
        <PeopleTab />
      </Wrap>,
    );
    await fireEvent.press(screen.getByRole('button', { name: /^Mom\. Your parent/ }));
    expect(screen.getByRole('header', { name: 'Mom' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rename Mom' })).toBeTruthy();
  });

  it('is quiet with no one on your twig yet, and offers both ways in', async () => {
    await render(
      <Wrap>
        <PeopleTab />
      </Wrap>,
    );
    expect(screen.getByRole('header', { name: 'It is quiet on your twig' })).toBeTruthy();
    expect(
      screen.getByRole('image', { name: 'You, alone on your twig, with room for one more' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Invite someone' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I have a code' })).toBeTruthy();
  });
});
