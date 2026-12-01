import type { Session } from '@supabase/supabase-js';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { supabase } from '@/lib/supabase';
import { sheetLine, type Connection } from '@/people/connections';
import { pairActions, type BackResult, type PairActions, type PairResult } from '@/people/pairs';
import { blockWords, PersonSheet } from '@/people/PersonSheet';
import { SessionContext, type SessionValue } from '@/session';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const NOW = new Date('2026-11-28T15:00:00Z');
const done = { data: null, error: null, status: 200 };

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
    timeZone: 'Europe/London',
    pausedByYou: false,
    request: null,
    muted: false,
    youLeft: false,
    blocked: false,
    bird: { color: 'green', seed: 3, extra: 'flower' },
    ...change,
  };
}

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

function fakeActions(): jest.Mocked<PairActions> {
  const ok = { ok: true } as const;
  return {
    rename: jest.fn<Promise<PairResult>, [string, string]>(async () => ok),
    setMuted: jest.fn<Promise<PairResult>, [string, boolean]>(async () => ok),
    pause: jest.fn<Promise<PairResult>, [string]>(async () => ok),
    end: jest.fn<Promise<PairResult>, [string, { leave: boolean; block: boolean }]>(async () => ok),
    comeBack: jest.fn<Promise<BackResult>, [string]>(async () => ({ ok: true, now: 'requested' })),
    notNow: jest.fn<Promise<PairResult>, [string]>(async () => ok),
    unblock: jest.fn<Promise<PairResult>, [string]>(async () => ok),
  };
}

function Wrap({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <SessionContext.Provider value={session()}>
        <ToastProvider>{children}</ToastProvider>
      </SessionContext.Provider>
    </SafeAreaProvider>
  );
}

async function open(p: Connection, actions = fakeActions()) {
  const onClose = jest.fn();
  const onChanged = jest.fn();
  await render(
    <Wrap>
      <PersonSheet person={p} visible onClose={onClose} onChanged={onChanged} actions={actions} />
    </Wrap>,
  );
  return { actions, onClose, onChanged };
}

/** A Supabase query that answers with `result`, whatever it is asked. */
function query(result: unknown) {
  const q: Record<string, unknown> = {};
  for (const name of ['select', 'update', 'insert', 'delete', 'eq']) q[name] = jest.fn(() => q);
  q.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return q;
}

beforeEach(() => jest.clearAllMocks());

describe('changing a pair in Twig', () => {
  it('renames them, adding the name if you never gave one', async () => {
    const updated = query({ data: [{ contact_id: 'p1' }], error: null, status: 200 });
    from.mockReturnValue(updated);
    expect(await pairActions('me').rename('p1', '  Mama  ')).toEqual({ ok: true });
    expect(updated.update).toHaveBeenCalledWith({ label: 'Mama' });
    expect(updated.eq).toHaveBeenCalledWith('owner_id', 'me');

    const none = query({ data: [], error: null, status: 201 });
    from.mockReturnValue(none);
    expect(await pairActions('me').rename('p1', 'Mama')).toEqual({ ok: true });
    expect(none.insert).toHaveBeenCalledWith({ owner_id: 'me', contact_id: 'p1', label: 'Mama' });
  });

  it('mutes only your side of the pair', async () => {
    const prefs = query(done);
    from.mockReturnValue(prefs);
    await pairActions('me').setMuted('r1', true);
    expect(from).toHaveBeenCalledWith('relationship_preferences');
    expect(prefs.update).toHaveBeenCalledWith({ notifications_muted: true });
    expect(prefs.eq).toHaveBeenCalledWith('user_id', 'me');
  });

  it('pauses, ends, comes back and says not now through the database functions', async () => {
    rpc.mockResolvedValue(done);
    const act = pairActions('me');
    await act.pause('r1');
    await act.end('r1', { leave: true, block: false });
    await act.notNow('r1');
    expect(rpc.mock.calls).toEqual([
      ['pause_relationship', { p_relationship_id: 'r1' }],
      ['end_relationship', { p_relationship_id: 'r1', p_withdraw: true, p_block: false }],
      ['reconnect_relationship', { p_relationship_id: 'r1', p_accept: false }],
    ]);
  });

  it('tells resuming straight away from asking', async () => {
    rpc.mockResolvedValueOnce({ data: 'active', error: null, status: 200 });
    expect(await pairActions('me').comeBack('r1')).toEqual({ ok: true, now: 'active' });
    rpc.mockResolvedValueOnce({ data: 'requested', error: null, status: 200 });
    expect(await pairActions('me').comeBack('r1')).toEqual({ ok: true, now: 'requested' });
    expect(rpc).toHaveBeenCalledWith('reconnect_relationship', { p_relationship_id: 'r1' });
  });

  it('tells offline, changed first and refused apart', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '' }, status: 0 });
    expect(await pairActions('me').pause('r1')).toEqual({ ok: false, problem: 'offline' });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023' }, status: 400 });
    expect(await pairActions('me').pause('r1')).toEqual({ ok: false, problem: 'changed' });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501' }, status: 403 });
    expect(await pairActions('me').comeBack('r1')).toEqual({ ok: false, problem: 'refused' });
  });

  it('unblocks only a block you made', async () => {
    const blocks = query(done);
    from.mockReturnValue(blocks);
    await pairActions('me').unblock('p1');
    expect(blocks.delete).toHaveBeenCalled();
    expect(blocks.eq).toHaveBeenCalledWith('blocker_id', 'me');
    expect(blocks.eq).toHaveBeenCalledWith('blocked_id', 'p1');
  });
});

describe('the words', () => {
  it('says who they are and since when, at the top of the sheet', () => {
    expect(sheetLine(person(), 'America/Toronto', NOW, 'en-GB')).toBe('Your parent · since 14 October');
    expect(sheetLine(person({ since: '2025-10-14T10:00:00Z' }), 'UTC', NOW, 'en-GB')).toBe(
      'Your parent · since 14 October 2025',
    );
  });

  it('says blocking an open pair ends it', () => {
    expect(blockWords({ status: 'active', youLeft: false }, 'Mom')).toMatch(/^This ends your twig\./);
    expect(blockWords({ status: 'ended', youLeft: true }, 'Mom')).toMatch(/you cannot ask to come back/);
  });
});

describe("an active pair's sheet", () => {
  it('shows only the name, mute, Pause, End and Block', async () => {
    await open(person());
    expect(screen.getByRole('header', { name: 'Mom' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: /^Mute notifications/ })).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Rename Mom',
      'Pause',
      'End',
      'Block Mom',
    ]);
  });

  it('renames them from the pencil', async () => {
    const { actions, onChanged } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Rename Mom' }));
    expect(screen.getByRole('header', { name: 'What do you call Mom?' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Mama ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(actions.rename).toHaveBeenCalledWith('p1', 'Mama');
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Mama' })).toBeTruthy();
  });

  it('will not save an empty name', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Rename Mom' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(actions.rename).not.toHaveBeenCalled();
    expect(screen.getByText('Add a name, like Mom or Sam.')).toBeTruthy();
  });

  it('mutes this pair, and puts the switch back if that fails', async () => {
    const actions = fakeActions();
    actions.setMuted
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, problem: 'offline' });
    await open(person(), actions);
    const mute = () => screen.getByRole('switch', { name: /^Mute notifications, For Mom only/ });
    await fireEvent.press(mute());
    expect(actions.setMuted).toHaveBeenCalledWith('r1', true);
    expect(mute().props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(mute());
    expect(mute().props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("Can't reach Twig. Check your connection and try again.")).toBeTruthy();
  });

  it('asks before pausing, and says the other person is not told', async () => {
    const { actions, onClose } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('header', { name: 'Pause with Mom?' })).toBeTruthy();
    expect(screen.getByText('Mom will not get a notification.')).toBeTruthy();
    expect(actions.pause).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(actions.pause).toHaveBeenCalledWith('r1');
    expect(onClose).toHaveBeenCalled();
  });

  it('stays open and says so when the other person changed the pair first', async () => {
    const actions = fakeActions();
    actions.pause.mockResolvedValue({ ok: false, problem: 'changed' });
    const { onClose, onChanged } = await open(person(), actions);
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Something changed in the meantime. Have another look.')).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ends with one question, always keeping the history', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'End' }));
    expect(screen.getByRole('header', { name: 'End your twig with Mom?' })).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'End' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: false, block: false });
  });

  it('blocks on its own, which ends the pair', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Block Mom' }));
    expect(screen.getByRole('header', { name: 'Block Mom?' })).toBeTruthy();
    expect(screen.getByText(/^This ends your twig\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: false, block: true });
  });
});

describe('coming back', () => {
  const paused = (change: Partial<Connection> = {}) =>
    person({ status: 'paused', statusSince: '2026-11-02T10:00:00Z', ...change });

  it('you paused it, so you can resume straight away', async () => {
    const actions = fakeActions();
    actions.comeBack.mockResolvedValue({ ok: true, now: 'active' });
    const { onClose } = await open(paused({ pausedByYou: true }), actions);
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    expect(actions.comeBack).toHaveBeenCalledWith('r1');
    expect(onClose).toHaveBeenCalled();
  });

  it('they paused it, so you ask', async () => {
    const { actions } = await open(paused());
    expect(screen.getByText(/^Mom paused your twig/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ask to resume' }));
    expect(actions.comeBack).toHaveBeenCalledWith('r1');
  });

  it('while you wait, you can cancel your request', async () => {
    const { actions } = await open(paused({ request: 'yours' }));
    expect(screen.getByText('You asked Mom. Waiting for them to say yes.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel request' }));
    expect(actions.notNow).toHaveBeenCalledWith('r1');
  });

  it('when they ask, you say yes or not now', async () => {
    const { actions } = await open(person({ status: 'ended', endedMode: 'kept_history', request: 'theirs' }));
    expect(screen.getByText(/^Mom wants to reopen your twig/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Say yes' }));
    expect(actions.comeBack).toHaveBeenCalledWith('r1');
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(actions.notNow).toHaveBeenCalledWith('r1');
  });

  it('an ended pair can be reopened, or left', async () => {
    const { actions } = await open(person({ status: 'ended', endedMode: 'kept_history' }));
    expect(screen.getByRole('button', { name: 'Ask to reopen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'End' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(screen.getByRole('header', { name: 'Leave your twig with Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: true, block: false });
  });

  it('only the one who left can ask to come back', async () => {
    await open(person({ status: 'ended', endedMode: 'withdrawn' }));
    expect(screen.getByText('Mom left, so only Mom can ask to come back.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Ask/ })).toBeNull();
  });

  it('after you left: ask to come back, and no mute', async () => {
    await open(person({ status: 'ended', endedMode: 'withdrawn', youLeft: true }));
    expect(screen.getByRole('button', { name: 'Ask to come back' })).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('a block stops any way back until you unblock, which asks first', async () => {
    const { actions } = await open(
      person({ status: 'ended', endedMode: 'withdrawn', youLeft: true, blocked: true }),
    );
    expect(screen.queryByRole('button', { name: /^Ask/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Unblock Mom' }));
    expect(screen.getByRole('header', { name: 'Unblock Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Unblock' }));
    expect(actions.unblock).toHaveBeenCalledWith('p1');
  });
});
