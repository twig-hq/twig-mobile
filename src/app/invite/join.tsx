import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CRACKS, Egg } from '@/auth/Egg';
import {
  Banner,
  Button,
  cleanCode,
  CodeEntry,
  INVITE_ALPHABET,
  SmallButton,
  Text,
  TextField,
  useToast,
} from '@/components';
import { cleanLabel, LABEL_MAX } from '@/invites/invites';
import { CODE_LENGTH, findCode, joinMessages, joinWithCode, pending, type JoinProblem } from '@/invites/join';
import { Step } from '@/onboarding/Step';
import { useSession } from '@/session';
import { useMotion, useTheme } from '@/theme';

/** How long the egg takes to hatch before the next screen. */
export const HATCH_MS = 900;

const clean = (typed: string) => cleanCode(typed, INVITE_ALPHABET, CODE_LENGTH);

// Join someone: the code from their message, and what you call them. Opened
// from the end of onboarding, from Your people, and by an invite link (which
// fills the code in). The egg cracks as the code is typed and hatches when it works.
export default function JoinScreen() {
  const t = useTheme();
  const toast = useToast();
  const { reduceMotion } = useMotion();
  const { preview, session, status } = useSession();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() => clean(params.code ?? ''));
  const [fromLink, setFromLink] = useState(Boolean(params.code));
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [hatched, setHatched] = useState(false);
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const [previewNote, setPreviewNote] = useState(false);
  const label = cleanLabel(typed);
  const ready = code.length === CODE_LENGTH && label.length > 0;

  // a code kept from an invite link opened before signing in
  useEffect(() => {
    if (params.code) return;
    let live = true;
    pending.read().then((kept) => {
      const found = kept ? clean(kept) : '';
      if (!live || found.length !== CODE_LENGTH) return;
      setCode((c) => c || found);
      setFromLink(true);
    });
    return () => {
      live = false;
    };
  }, [params.code]);

  const change = (next: string) => {
    setCode(next);
    setProblem(null);
    setFromLink(false);
  };

  const paste = async () => {
    const found = findCode(await Clipboard.getStringAsync().catch(() => ''));
    if (!found) {
      toast.show('There is no code to paste. Copy it from the message first.');
      return;
    }
    change(found);
  };

  const join = async () => {
    if (!ready || busy) return;
    if (preview && !session) {
      // the preview has no account, so there is no one to join
      setPreviewNote(true);
      return;
    }
    setBusy(true);
    setProblem(null);
    const result = await joinWithCode(code, label);
    if (!result.ok) {
      setBusy(false);
      setProblem(result.problem);
      return;
    }
    await pending.forget().catch(() => {});
    setHatched(true);
    setTimeout(
      () =>
        router.replace({
          pathname: '/invite/joined',
          params: { relationship: result.relationshipId, label },
        }),
      reduceMotion ? 0 : HATCH_MS,
    );
  };

  return (
    <Step
      title="Enter your invite code"
      subtitle="8 letters and numbers, from the message you got."
      footer={<Button label="Join" loading={busy} disabled={!ready} onPress={join} />}
    >
      <View style={styles.center}>
        <Egg
          size={64}
          cracks={Math.floor((code.length * CRACKS) / CODE_LENGTH)}
          mood={hatched ? 'hatched' : problem === 'wrong' ? 'unsure' : 'waiting'}
          wobble={code.length === 0}
        />
      </View>
      {fromLink && <Banner message="Code filled in from your link. Just say what you call them and join." />}
      <View style={{ gap: t.space.sm + t.space.xxs }}>
        <CodeEntry
          label="Invite code"
          value={code}
          onChangeText={change}
          length={CODE_LENGTH}
          alphabet={INVITE_ALPHABET}
          find={findCode}
          status={problem === 'wrong' ? 'error' : hatched ? 'success' : 'normal'}
          editable={!busy && !hatched}
        />
        <View style={[styles.row, { gap: t.space.md }]}>
          <Text variant="footnote" color="textMuted" style={styles.grow}>
            Codes never use 0, O, 1 or I, so they are hard to mix up.
          </Text>
          <SmallButton label="Paste" accessibilityLabel="Paste the code" onPress={paste} />
        </View>
      </View>
      <TextField
        label="What do you call them?"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          if (problem !== 'wrong') setProblem(null);
        }}
        placeholder="Mom"
        maxLength={LABEL_MAX}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={join}
        hint="This is the name you will see for them."
      />
      {problem && (
        <Banner
          tone="error"
          message={joinMessages[problem]}
          action={
            problem === 'already' && status === 'signedIn'
              ? { label: 'Open Your people', onPress: () => router.replace('/people') }
              : undefined
          }
        />
      )}
      {previewNote && <Banner message="Joining needs a real account. Sign in with your email to try it." />}
    </Step>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
