import type { Session } from '@supabase/supabase-js';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components';
import { supabase } from '@/lib/supabase';
import { sheetLine, type Connection } from '@/people/connections';
import { pairActions, type PairActions, type PairResult } from '@/people/pairs';
import { PersonSheet, zoneChoices, type SheetStart } from '@/people/PersonSheet';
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
    pairTimeZone: 'America/Toronto',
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
    setTimeZone: jest.fn<Promise<PairResult>, [string, string]>(async () => ok),
    pause: jest.fn<Promise<PairResult>, [string]>(async () => ok),
    end: jest.fn<Promise<PairResult>, [string, { leave: boolean; block: boolean }]>(async () => ok),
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

async function open(p: Connection, actions = fakeActions(), start: SheetStart = 'person') {
  const onClose = jest.fn();
  const onChanged = jest.fn();
  await render(
    <Wrap>
      <PersonSheet
        person={p}
        visible
        onClose={onClose}
        onChanged={onChanged}
        actions={actions}
        start={start}
      />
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

  it('pauses, ends and sets the time zone through the database functions', async () => {
    rpc.mockResolvedValue(done);
    const act = pairActions('me');
    await act.pause('r1');
    await act.end('r1', { leave: true, block: true });
    await act.setTimeZone('r1', 'Europe/London');
    expect(rpc.mock.calls).toEqual([
      ['pause_relationship', { p_relationship_id: 'r1' }],
      ['end_relationship', { p_relationship_id: 'r1', p_withdraw: true, p_block: true }],
      ['set_relationship_timezone', { p_relationship_id: 'r1', p_timezone: 'Europe/London' }],
    ]);
  });

  it('tells "offline" from "the other person changed it first"', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '' }, status: 0 });
    expect(await pairActions('me').pause('r1')).toEqual({ ok: false, problem: 'offline' });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023' }, status: 400 });
    expect(await pairActions('me').pause('r1')).toEqual({ ok: false, problem: 'changed' });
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

  it('offers your time zone and theirs, and keeps the current one if it is neither', () => {
    expect(zoneChoices('America/Toronto', 'America/Toronto', 'Europe/London', 'Mom')).toEqual([
      { zone: 'America/Toronto', label: 'Toronto · yours' },
      { zone: 'Europe/London', label: "London · Mom's" },
    ]);
    expect(zoneChoices('Europe/Paris', 'America/New_York', 'America/New_York', 'Dad')).toEqual([
      { zone: 'America/New_York', label: 'New York · you both' },
      { zone: 'Europe/Paris', label: 'Paris' },
    ]);
  });
});

describe("one person's sheet", () => {
  it('saves a new name, and only offers Save once it has changed', async () => {
    const { actions, onChanged } = await open(person());
    expect(screen.getByRole('header', { name: 'Mom' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save the name' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('What you call them'), 'Mama ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save the name' }));
    expect(actions.rename).toHaveBeenCalledWith('p1', 'Mama');
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Mama' })).toBeTruthy();
  });

  it('will not save an empty name', async () => {
    const { actions } = await open(person());
    await fireEvent.changeText(screen.getByLabelText('What you call them'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save the name' }));
    expect(actions.rename).not.toHaveBeenCalled();
    expect(screen.getByText('Add a name, like Mom or Sam.')).toBeTruthy();
  });

  it('mutes this pair', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('switch', { name: /^Mute notifications, For Mom only/ }));
    expect(actions.setMuted).toHaveBeenCalledWith('r1', true);
    expect(
      screen.getByRole('switch', { name: /^Mute notifications/ }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    });
  });

  it('puts the switch back if muting fails', async () => {
    const actions = fakeActions();
    actions.setMuted.mockResolvedValue({ ok: false, problem: 'offline' });
    await open(person(), actions);
    await fireEvent.press(screen.getByRole('switch', { name: /^Mute notifications/ }));
    expect(
      screen.getByRole('switch', { name: /^Mute notifications/ }).props.accessibilityState,
    ).toMatchObject({
      checked: false,
    });
    expect(screen.getByText("Can't reach Twig. Check your connection and try again.")).toBeTruthy();
  });

  it('moves the pair to their time zone', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: /^Time zone: Toronto/ }));
    expect(screen.getByRole('header', { name: 'Time zone for you and Mom' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: "London · Mom's" }));
    expect(actions.setTimeZone).toHaveBeenCalledWith('r1', 'Europe/London');
    expect(screen.getByRole('button', { name: /^Time zone: London/ })).toBeTruthy();
  });

  it('asks before pausing, and says the other person is not told', async () => {
    const { actions, onClose } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('header', { name: 'Pause with Mom?' })).toBeTruthy();
    expect(screen.getByText(/Mom will not get a notification/)).toBeTruthy();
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

  it('ends keeping the history unless you choose to leave, and can block too', async () => {
    const { actions } = await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'End' }));
    expect(screen.getByRole('header', { name: 'End your twig with Mom?' })).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: /^End and keep our history/ }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('radio', { name: /^End and leave/ }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /^Also block Mom/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'End and block' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: true, block: true });
  });

  it('blocks an open pair by ending it, with Block already ticked', async () => {
    await open(person());
    await fireEvent.press(screen.getByRole('button', { name: 'Block Mom' }));
    expect(screen.getByRole('header', { name: 'End your twig with Mom?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End and block' })).toBeTruthy();
  });

  it('a paused pair can be ended, but not paused again or given a time zone', async () => {
    await open(person({ status: 'paused', statusSince: '2026-11-02T10:00:00Z' }));
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Time zone/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'End' })).toBeTruthy();
  });

  it('from an ended pair you can still leave, or block', async () => {
    const { actions } = await open(person({ status: 'ended', endedMode: 'kept_history' }));
    expect(screen.queryByRole('button', { name: 'End' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave this twig' }));
    expect(screen.getByRole('header', { name: 'Leave your twig with Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: true, block: false });
  });

  it('blocks an ended pair on its own', async () => {
    const { actions } = await open(
      person({ status: 'ended', endedMode: 'kept_history' }),
      fakeActions(),
      'block',
    );
    expect(screen.getByRole('header', { name: 'Block Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
    expect(actions.end).toHaveBeenCalledWith('r1', { leave: false, block: true });
  });

  it('after you left and blocked them: no mute, and Unblock asks first', async () => {
    const { actions } = await open(
      person({ status: 'ended', endedMode: 'withdrawn', youLeft: true, blocked: true }),
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Leave this twig' })).toBeNull();
    expect(screen.getByText('You blocked Mom.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Unblock' }));
    expect(screen.getByRole('header', { name: 'Unblock Mom?' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Unblock' }));
    expect(actions.unblock).toHaveBeenCalledWith('p1');
  });
});
