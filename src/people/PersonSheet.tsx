import { useState, type ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { deviceTimeZone } from '@/auth/emailCode';
import { Banner, Button, Icon, ListRow, Sheet, Text, TextField, useToast } from '@/components';
import { cleanLabel, LABEL_MAX } from '@/invites/invites';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

import { sheetLine, type Connection } from './connections';
import { pairMessages, type PairActions, type PairResult } from './pairs';
import { PersonBird } from './PersonBird';

// One person's sheet, opened from Your people. Kept short on purpose: their
// name (with a pencil to rename), mute, then what fits how the pair stands:
// Pause and End while active, Resume while paused, Ask to reopen once ended,
// and Block. Every step that changes the pair asks first. None of them tell
// the other person, except asking to come back.

type Step = 'person' | 'rename' | 'pause' | 'end' | 'leave' | 'block' | 'unblock';

type Props = {
  /** Stays set while the sheet glides away. */
  person: Connection;
  visible: boolean;
  onClose: () => void;
  /** After something is saved, so the list shows it. */
  onChanged: () => void;
  actions: PairActions;
};

export function PersonSheet({ person, visible, onClose, onChanged, actions }: Props) {
  const t = useTheme();
  const toast = useToast();
  const { account } = useSession();
  const yourZone = account?.timeZone ?? deviceTimeZone();

  const [step, setStep] = useState<Step>('person');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // what the sheet shows until the list loads again
  const [name, setName] = useState(person.label);
  const [draft, setDraft] = useState(person.label);
  const [nameError, setNameError] = useState<string | null>(null);
  const [muted, setMuted] = useState(person.muted);

  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
  };

  /** Runs one change; on success the list loads again. */
  const run = async <R extends PairResult>(what: string, act: () => Promise<R>): Promise<R> => {
    setBusy(what);
    setProblem(null);
    const result = await act();
    setBusy(null);
    if (!result.ok) {
      setProblem(pairMessages[result.problem]);
      if (result.problem === 'changed') onChanged();
    } else {
      onChanged();
    }
    return result;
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
    Keyboard.dismiss();
    if (label === name) return go('person');
    if ((await run('name', () => actions.rename(person.personId, label))).ok) {
      setName(label);
      go('person');
    }
  };

  const toggleMute = async (on: boolean) => {
    setMuted(on);
    if (!(await run('mute', () => actions.setMuted(person.relationshipId, on))).ok) setMuted(!on);
  };

  const comeBack = async () => {
    const result = await run('back', () => actions.comeBack(person.relationshipId));
    if (!result.ok) return;
    finish(
      result.now === 'active'
        ? `You and ${name} can share again`
        : `Asked ${name}. You'll see when they say yes.`,
    );
  };

  const notNow = async (message: string) => {
    if ((await run('notNow', () => actions.notNow(person.relationshipId))).ok) finish(message);
  };

  const change = async (what: string, act: () => Promise<PairResult>, message: string) => {
    if ((await run(what, act)).ok) finish(message);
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
  const confirm = (label: string, what: string, onPress: () => void, destructive = true) => (
    <View style={{ gap: t.space.md }}>
      <Button
        label={label}
        variant={destructive ? 'destructive' : 'primary'}
        loading={busy === what}
        disabled={busy !== null}
        onPress={onPress}
      />
      <Button label="Cancel" variant="secondary" disabled={busy !== null} onPress={() => go('person')} />
    </View>
  );

  let body: ReactNode;
  if (step === 'rename') {
    body = (
      <>
        <Heading>What do you call {name}?</Heading>
        <TextField
          label="Name"
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            setNameError(null);
          }}
          autoFocus
          maxLength={LABEL_MAX}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={saveName}
          error={nameError ?? undefined}
          hint="Only you see this."
        />
        {error}
        {confirm('Save', 'name', saveName, false)}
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
          You can both still read everything you have shared, but nothing new can be shared. You can resume
          whenever you like.
        </Text>
        {quiet}
        {error}
        {confirm(
          'Pause',
          'pause',
          () => change('pause', () => actions.pause(person.relationshipId), `Paused with ${name}`),
          false,
        )}
      </>
    );
  } else if (step === 'end') {
    body = (
      <>
        <View style={styles.pair}>
          <PersonBird person={{ ...person, status: 'ended' }} size={64} />
        </View>
        <Heading>End your twig with {name}?</Heading>
        <Text color="textMuted" align="center">
          You can both still read everything you have shared, but nothing new can be shared. Either of you can
          ask to reopen it later.
        </Text>
        {quiet}
        {error}
        {confirm('End', 'end', () =>
          change(
            'end',
            () => actions.end(person.relationshipId, { leave: false, block: false }),
            `Your twig with ${name} has ended`,
          ),
        )}
      </>
    );
  } else if (step === 'leave') {
    body = (
      <>
        <Heading>Leave your twig with {name}?</Heading>
        <Text color="textMuted" align="center">
          You will see only your own posts, and {name} keeps everything you both shared. Only you can ask to
          come back.
        </Text>
        {quiet}
        {error}
        {confirm('Leave', 'end', () =>
          change(
            'end',
            () => actions.end(person.relationshipId, { leave: true, block: false }),
            `You left your twig with ${name}`,
          ),
        )}
      </>
    );
  } else if (step === 'block') {
    body = (
      <>
        <Heading>Block {name}?</Heading>
        <Text color="textMuted" align="center">
          {blockWords(person, name)} You can unblock later.
        </Text>
        {quiet}
        {error}
        {confirm('Block', 'end', () =>
          change(
            'end',
            () => actions.end(person.relationshipId, { leave: false, block: true }),
            `${name} is blocked`,
          ),
        )}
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
        {confirm(
          'Unblock',
          'unblock',
          () => change('unblock', () => actions.unblock(person.personId), `${name} is unblocked`),
          false,
        )}
      </>
    );
  } else {
    body = (
      <ScrollView
        // full width, so button shadows are not cut off at the sides
        style={[styles.shrink, { marginHorizontal: -t.gutter }]}
        contentContainerStyle={{ gap: t.space.lg, paddingHorizontal: t.gutter, paddingBottom: t.space.xs }}
      >
        <View style={[styles.row, { gap: t.space.md }]}>
          <PersonBird person={person} size={62} zzz />
          <View style={[styles.grow, { gap: t.space.xxs }]}>
            <View style={[styles.row, { gap: t.space.xs }]}>
              <Text variant="title" accessibilityRole="header" numberOfLines={2} style={styles.shrink}>
                {name}
              </Text>
              <Pressable
                onPress={() => {
                  setDraft(name);
                  go('rename');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${name}`}
                hitSlop={t.space.md}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Icon name="pencil" color="textMuted" size={t.size.iconSmall} />
              </Pressable>
            </View>
            <Text variant="footnote" color="textMuted">
              {sheetLine({ ...person, label: name }, yourZone)}
            </Text>
          </View>
        </View>
        {error}
        {!person.youLeft && (
          <ListRow
            title="Mute notifications"
            subtitle={`For ${name} only. Everything still shows in the app.`}
            toggle={{ value: muted, onValueChange: toggleMute }}
            disabled={busy === 'mute'}
          />
        )}
        <WayBack person={person} name={name} busy={busy} onComeBack={comeBack} onNotNow={notNow} />
        <View style={{ gap: t.space.xs }}>
          {person.status === 'active' && (
            <View style={[styles.row, { gap: t.space.sm }]}>
              <Button label="Pause" variant="secondary" style={styles.grow} onPress={() => go('pause')} />
              <Button label="End" variant="secondary" danger style={styles.grow} onPress={() => go('end')} />
            </View>
          )}
          <View style={[styles.row, styles.links]}>
            {person.status === 'paused' && (
              <Button label="End" variant="plain" danger onPress={() => go('end')} />
            )}
            {person.status === 'ended' && person.endedMode === 'kept_history' && !person.blocked && (
              <Button label="Leave" variant="plain" danger onPress={() => go('leave')} />
            )}
            {person.blocked ? (
              <Button label={`Unblock ${name}`} variant="plain" onPress={() => go('unblock')} />
            ) : (
              <Button label={`Block ${name}`} variant="plain" danger onPress={() => go('block')} />
            )}
          </View>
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

/**
 * How a paused or ended pair comes back: Resume if you paused it, or ask and
 * wait for a yes; their request, with a yes and a "not now"; or why there is
 * nothing to ask.
 */
function WayBack({
  person,
  name,
  busy,
  onComeBack,
  onNotNow,
}: {
  person: Connection;
  name: string;
  busy: string | null;
  onComeBack: () => void;
  onNotNow: (message: string) => void;
}) {
  const t = useTheme();
  if (person.blocked) return <Note>You blocked {name}, so neither of you can ask to reopen this twig.</Note>;
  if (person.status === 'active') return null;
  const paused = person.status === 'paused';
  const ask = (label: string) => (
    <Button label={label} loading={busy === 'back'} disabled={busy !== null} onPress={onComeBack} />
  );

  if (person.request === 'theirs') {
    const what = paused ? 'resume' : person.endedMode === 'withdrawn' ? 'come back' : 'reopen your twig';
    return (
      <View style={{ gap: t.space.md }}>
        <Note>
          {name} wants to {what}. Saying yes lets you both share again.
        </Note>
        <View style={[styles.row, { gap: t.space.sm }]}>
          <Button
            label="Not now"
            variant="secondary"
            style={styles.grow}
            disabled={busy !== null}
            onPress={() => onNotNow(`${name} can ask again later`)}
          />
          <Button
            label="Say yes"
            style={styles.grow}
            loading={busy === 'back'}
            disabled={busy !== null}
            onPress={onComeBack}
          />
        </View>
      </View>
    );
  }
  if (person.request === 'yours') {
    return (
      <View style={{ gap: t.space.xs }}>
        <Note>You asked {name}. Waiting for them to say yes.</Note>
        <Button
          label="Cancel request"
          variant="plain"
          disabled={busy !== null}
          onPress={() => onNotNow('Request cancelled')}
        />
      </View>
    );
  }
  if (paused) {
    return person.pausedByYou ? (
      ask('Resume')
    ) : (
      <View style={{ gap: t.space.md }}>
        <Note>{name} paused your twig. You can ask to resume, and it starts again when they say yes.</Note>
        {ask('Ask to resume')}
      </View>
    );
  }
  if (person.endedMode === 'withdrawn') {
    return person.youLeft ? (
      ask('Ask to come back')
    ) : (
      <Note>
        {name} left, so only {name} can ask to come back.
      </Note>
    );
  }
  return ask('Ask to reopen');
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Text variant="footnote" color="textMuted" align="center">
      {children}
    </Text>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Text variant="title" align="center" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** What blocking does, for how the pair stands now. */
export function blockWords(person: Pick<Connection, 'status' | 'youLeft'>, name: string): string {
  if (person.status !== 'ended') {
    return `This ends your twig. ${name} will not be able to invite you or ask to reopen it. You can both still read your history.`;
  }
  if (person.youLeft) {
    return `${name} will not be able to invite you, and you cannot ask to come back while ${name} is blocked.`;
  }
  return `${name} will not be able to invite you or ask to reopen your twig. Nothing you shared is deleted.`;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  links: { justifyContent: 'center', flexWrap: 'wrap' },
  pair: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
});
