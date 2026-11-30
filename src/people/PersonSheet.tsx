import { useState, type ReactNode } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { deviceTimeZone } from '@/auth/emailCode';
import {
  Banner,
  Button,
  ChoiceRow,
  ListRow,
  Sheet,
  SmallButton,
  Text,
  TextField,
  useToast,
} from '@/components';
import { cleanLabel, LABEL_MAX } from '@/invites/invites';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

import { placeName, sheetLine, type Connection } from './connections';
import { pairMessages, type PairActions, type PairResult } from './pairs';
import { PersonBird } from './PersonBird';

// One person's sheet, from the Your people board (People3 to People5 on the
// design canvas): what you call them, mute, the pair's time zone, then
// Pause, End and Block, each confirmed first. None of these tell the other
// person; they see the new state the next time they open Twig.

export type SheetStart = 'person' | 'block';
type Step = 'person' | 'zone' | 'pause' | 'end' | 'leave' | 'block' | 'unblock';

type Props = {
  /** Stays set while the sheet glides away. */
  person: Connection;
  visible: boolean;
  onClose: () => void;
  /** After something is saved, so the list shows it. */
  onChanged: () => void;
  actions: PairActions;
  /** Where the sheet opens. "block" goes straight to ending with Block ticked. */
  start?: SheetStart;
};

export function PersonSheet({ person, visible, onClose, onChanged, actions, start = 'person' }: Props) {
  const t = useTheme();
  const toast = useToast();
  const { account } = useSession();
  const yourZone = account?.timeZone ?? deviceTimeZone();
  const open = person.status !== 'ended';

  const [step, setStep] = useState<Step>(() => (start === 'block' ? blockStep(person) : 'person'));
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // what the sheet shows until the list loads again
  const [name, setName] = useState(person.label);
  const [draft, setDraft] = useState(person.label);
  const [nameError, setNameError] = useState<string | null>(null);
  const [muted, setMuted] = useState(person.muted);
  const [zone, setZone] = useState(person.pairTimeZone);
  const [leave, setLeave] = useState(false);
  const [block, setBlock] = useState(start === 'block');

  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
  };

  /** Runs one change; on success the list loads again. */
  const run = async (what: string, act: () => Promise<PairResult>): Promise<boolean> => {
    setBusy(what);
    setProblem(null);
    const result = await act();
    setBusy(null);
    if (!result.ok) {
      setProblem(pairMessages[result.problem]);
      if (result.problem === 'changed') onChanged();
      return false;
    }
    onChanged();
    return true;
  };

  const finish = (message: string) => {
    onClose();
    toast.show(message);
  };

  const saveName = async () => {
    const label = cleanLabel(draft);
    if (!label) {
      setNameError('Add a name, like Mom or Sam.');
      return;
    }
    setNameError(null);
    Keyboard.dismiss();
    if (await run('name', () => actions.rename(person.personId, label))) {
      setName(label);
      setDraft(label);
    }
  };

  const toggleMute = async (on: boolean) => {
    setMuted(on);
    if (!(await run('mute', () => actions.setMuted(person.relationshipId, on)))) setMuted(!on);
  };

  const pickZone = async (next: string) => {
    if (next === zone) return go('person');
    if (await run('zone', () => actions.setTimeZone(person.relationshipId, next))) {
      setZone(next);
      go('person');
    }
  };

  const pause = async () => {
    if (await run('pause', () => actions.pause(person.relationshipId))) finish(`Paused with ${name}`);
  };

  const end = async (choice: { leave: boolean; block: boolean }, message: string) => {
    if (await run('end', () => actions.end(person.relationshipId, choice))) finish(message);
  };

  const unblock = async () => {
    if (await run('unblock', () => actions.unblock(person.personId))) finish(`${name} is unblocked`);
  };

  const close = () => {
    if (busy === null) onClose();
  };
  const error = problem ? <Banner tone="error" message={problem} /> : null;
  const quiet = (
    <Text variant="footnote" color="textMuted" align="center">
      {name} will not get a notification.
    </Text>
  );
  const cancel = (
    <Button label="Cancel" variant="secondary" disabled={busy !== null} onPress={() => go('person')} />
  );

  let body: ReactNode;
  if (step === 'zone') {
    body = (
      <>
        <Heading>Time zone for you and {name}</Heading>
        <Text color="textMuted" align="center">
          Weekly questions run from Monday to Sunday night in this time zone, and monthly recaps follow it.
        </Text>
        {error}
        <View accessibilityRole="radiogroup" style={{ gap: t.space.sm }}>
          {zoneChoices(zone, yourZone, person.timeZone, name).map((choice) => (
            <ChoiceRow
              key={choice.zone}
              label={choice.label}
              selected={choice.zone === zone}
              onPress={() => busy === null && pickZone(choice.zone)}
            />
          ))}
        </View>
        <Button label="Back" variant="secondary" disabled={busy !== null} onPress={() => go('person')} />
      </>
    );
  } else if (step === 'pause') {
    body = (
      <>
        <View style={[styles.pair, { gap: t.space.xs }]}>
          {account && <PersonBird person={{ bird: account.bird, status: 'paused' }} size={56} flipped />}
          <PersonBird person={{ ...person, status: 'paused' }} size={64} zzz />
        </View>
        <Heading>Pause with {name}?</Heading>
        <Text color="textMuted" align="center">
          You can both still read everything you have shared. Nothing new can be shared until one of you asks
          to reconnect and the other says yes.
        </Text>
        <Text variant="footnote" color="textMuted" align="center">
          {name} will not get a notification. It will show as paused the next time {name} opens Twig.
        </Text>
        {error}
        <View style={{ gap: t.space.md }}>
          <Button label="Pause" loading={busy === 'pause'} disabled={busy !== null} onPress={pause} />
          {cancel}
        </View>
      </>
    );
  } else if (step === 'end') {
    body = (
      <ScrollView style={styles.shrink} contentContainerStyle={{ gap: t.space.lg }}>
        <View style={[styles.head, { gap: t.space.md }]}>
          <Heading left>End your twig with {name}?</Heading>
          <PersonBird person={{ ...person, status: 'ended' }} size={48} />
        </View>
        <View accessibilityRole="radiogroup" style={{ gap: t.space.sm }}>
          <ChoiceRow
            label="End and keep our history"
            detail="You can both still read everything you shared. Either of you can ask to reopen later."
            selected={!leave}
            onPress={() => setLeave(false)}
          />
          <ChoiceRow
            label="End and leave"
            detail={`You will see only your own posts, and ${name} keeps everything. Only you can ask to come back.`}
            selected={leave}
            onPress={() => setLeave(true)}
          />
        </View>
        <BlockChoice name={name} on={block} onChange={setBlock} />
        {quiet}
        {error}
        <View style={{ gap: t.space.md }}>
          <Button
            label={block ? 'End and block' : 'End'}
            variant="destructive"
            loading={busy === 'end'}
            disabled={busy !== null}
            onPress={() =>
              end(
                { leave, block },
                block
                  ? `Your twig with ${name} has ended, and ${name} is blocked`
                  : `Your twig with ${name} has ended`,
              )
            }
          />
          {cancel}
        </View>
      </ScrollView>
    );
  } else if (step === 'leave') {
    body = (
      <>
        <Heading>Leave your twig with {name}?</Heading>
        <Text color="textMuted" align="center">
          You will see only your own posts, and {name} keeps everything you both shared. Only you can ask to
          come back.
        </Text>
        <BlockChoice name={name} on={block} onChange={setBlock} />
        {quiet}
        {error}
        <View style={{ gap: t.space.md }}>
          <Button
            label={block ? 'Leave and block' : 'Leave'}
            variant="destructive"
            loading={busy === 'end'}
            disabled={busy !== null}
            onPress={() =>
              end(
                { leave: true, block },
                block ? `You left, and ${name} is blocked` : `You left your twig with ${name}`,
              )
            }
          />
          {cancel}
        </View>
      </>
    );
  } else if (step === 'block') {
    body = (
      <>
        <Heading>Block {name}?</Heading>
        <Text color="textMuted" align="center">
          {person.youLeft
            ? `${name} will not be able to invite you, and you cannot ask to come back while ${name} is blocked.`
            : `${name} will not be able to invite you or ask to reopen your twig.`}{' '}
          Nothing you shared is deleted, and you can unblock later.
        </Text>
        {quiet}
        {error}
        <View style={{ gap: t.space.md }}>
          <Button
            label="Block"
            variant="destructive"
            loading={busy === 'end'}
            disabled={busy !== null}
            onPress={() => end({ leave: false, block: true }, `${name} is blocked`)}
          />
          {cancel}
        </View>
      </>
    );
  } else if (step === 'unblock') {
    body = (
      <>
        <Heading>Unblock {name}?</Heading>
        <Text color="textMuted" align="center">
          {person.youLeft
            ? `${name} will be able to invite you again, and you can ask to come back.`
            : `${name} will be able to invite you again, or ask to reopen your twig.`}
        </Text>
        {error}
        <View style={{ gap: t.space.md }}>
          <Button label="Unblock" loading={busy === 'unblock'} disabled={busy !== null} onPress={unblock} />
          {cancel}
        </View>
      </>
    );
  } else {
    const dirty = cleanLabel(draft) !== name;
    body = (
      <ScrollView
        style={styles.shrink}
        contentContainerStyle={{ gap: t.space.md }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.row, { gap: t.space.md, marginBottom: t.space.xs }]}>
          <PersonBird person={person} size={62} zzz />
          <View style={[styles.grow, { gap: t.space.xxs }]}>
            <Text variant="title" accessibilityRole="header" numberOfLines={2}>
              {name}
            </Text>
            <Text variant="footnote" color="textMuted">
              {sheetLine({ ...person, label: name }, yourZone)}
            </Text>
          </View>
        </View>
        {error}
        <TextField
          label="What you call them"
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            setNameError(null);
          }}
          maxLength={LABEL_MAX}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={saveName}
          error={nameError ?? undefined}
          hint="Only you see this."
          trailing={
            dirty ? (
              <SmallButton
                primary
                label="Save"
                accessibilityLabel="Save the name"
                disabled={busy !== null}
                onPress={saveName}
              />
            ) : null
          }
        />
        {!person.youLeft && (
          <ListRow
            title="Mute notifications"
            subtitle={`For ${name} only. Everything still shows in the app.`}
            toggle={{ value: muted, onValueChange: toggleMute }}
            disabled={busy === 'mute'}
          />
        )}
        {person.status === 'active' && (
          <ListRow
            title="Time zone"
            value={placeName(zone)}
            subtitle="Weekly questions and recaps follow it."
            onPress={() => go('zone')}
          />
        )}
        <View style={{ gap: t.space.sm, marginTop: t.space.sm }}>
          {person.status === 'active' && (
            <Button label="Pause" variant="secondary" onPress={() => go('pause')} />
          )}
          {open && <Button label="End" variant="secondary" danger onPress={() => go('end')} />}
          {person.status === 'ended' && person.endedMode === 'kept_history' && (
            <Button label="Leave this twig" variant="secondary" danger onPress={() => go('leave')} />
          )}
          {person.blocked ? (
            <View style={[styles.row, styles.center, { gap: t.space.xs }]}>
              <Text variant="footnote" color="textMuted">
                You blocked {name}.
              </Text>
              <Button label="Unblock" variant="plain" onPress={() => go('unblock')} />
            </View>
          ) : (
            <Button
              label={`Block ${name}`}
              variant="plain"
              danger
              onPress={() => {
                setBlock(true);
                go(blockStep(person));
              }}
            />
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <Sheet visible={visible} onClose={close}>
      {body}
    </Sheet>
  );
}

/** Blocking an open pair ends it, so it goes through End with Block ticked. */
function blockStep(person: Connection): Step {
  return person.status === 'ended' ? 'block' : 'end';
}

function Heading({ children, left = false }: { children: ReactNode; left?: boolean }) {
  return (
    <Text
      variant="title"
      align={left ? undefined : 'center'}
      accessibilityRole="header"
      style={left ? styles.grow : undefined}
    >
      {children}
    </Text>
  );
}

function BlockChoice({ name, on, onChange }: { name: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <ChoiceRow
      kind="checkbox"
      label={`Also block ${name}`}
      detail={`${name} will not be able to invite you or ask to reconnect.`}
      selected={on}
      onPress={() => onChange(!on)}
    />
  );
}

/** The time zones to pick from: yours, theirs, and the one the pair has now if it is neither. */
export function zoneChoices(
  current: string,
  yours: string,
  theirs: string,
  name: string,
): { zone: string; label: string }[] {
  const choices: { zone: string; label: string }[] = [];
  const add = (zone: string, whose: string | null) => {
    if (!zone || choices.some((c) => c.zone === zone)) return;
    choices.push({ zone, label: whose ? `${placeName(zone)} · ${whose}` : placeName(zone) });
  };
  add(yours, yours === theirs ? 'you both' : 'yours');
  add(theirs, `${name}'s`);
  add(current, null);
  return choices;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  pair: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  center: { justifyContent: 'center', flexWrap: 'wrap' },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
});
