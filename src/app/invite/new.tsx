import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner, Button, Chip, Text, TextField } from '@/components';
import { inviteMessages, type InviteProblem } from '@/invites/api';
import { useInvites } from '@/invites/InvitesProvider';
import { cleanLabel, LABEL_MAX, likelyTheir, type Their } from '@/invites/invites';
import { Perch } from '@/invites/Perch';
import { Step } from '@/onboarding/Step';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

// Invite someone: who they are to you and what you call them. Opened from the
// end of onboarding and from Your people. Making the invite opens the share screen.
export default function NewInviteScreen() {
  const t = useTheme();
  const { account } = useSession();
  const { create } = useInvites();
  const [their, setTheir] = useState<Their | null>(() => likelyTheir(account?.role ?? null));
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<InviteProblem | null>(null);
  const label = cleanLabel(typed);
  const ready = their !== null && label.length > 0;

  const make = async () => {
    if (!their || !label || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await create(their, label);
    if (!result.ok) {
      setBusy(false);
      setProblem(result.problem);
      return;
    }
    router.replace({ pathname: '/invite/share', params: { id: result.id } });
  };

  return (
    <Step
      title="Invite someone"
      subtitle="They get a code to join you on Twig."
      footer={<Button label="Create invite" loading={busy} disabled={!ready} onPress={make} />}
    >
      <Perch
        size={74}
        egg={{ label }}
        accessibilityLabel={
          label
            ? `Your bird, and an egg for ${label} until they join`
            : 'Your bird, and an egg for the person you are inviting'
        }
      />
      <View style={{ gap: t.space.sm + t.space.xxs }}>
        <Text variant="label">They are your</Text>
        <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: t.space.sm + t.space.xxs }]}>
          <Chip
            kind="radio"
            label="Parent"
            selected={their === 'parent'}
            onPress={() => setTheir('parent')}
          />
          <Chip
            kind="radio"
            label="Son or daughter"
            selected={their === 'child'}
            onPress={() => setTheir('child')}
          />
        </View>
      </View>
      <TextField
        label="What do you call them?"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setProblem(null);
        }}
        placeholder={their === 'child' ? 'Sam' : 'Mom'}
        maxLength={LABEL_MAX}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={make}
        hint="This is the name you will see for them. They choose their own name for you."
      />
      {problem && <Banner tone="error" message={inviteMessages[problem]} />}
    </Step>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
