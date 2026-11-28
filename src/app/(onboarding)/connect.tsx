import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Button, Card, Text, useToast } from '@/components';
import { useInvites } from '@/invites/InvitesProvider';
import { Perch } from '@/invites/Perch';
import { WaitingList } from '@/invites/WaitingList';
import { useDraft } from '@/onboarding/draft';
import { ConnectedList } from '@/people/ConnectedList';
import { useConnections } from '@/people/connections';
import { Step } from '@/onboarding/Step';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

// The last onboarding step: join someone with the code they sent, or invite
// the person you want to be closer to, or do it later from Your people.
// Leaving this screen saves the answers and opens the app.
export default function ConnectScreen() {
  const t = useTheme();
  const toast = useToast();
  const { draft } = useDraft();
  const { finishOnboarding } = useSession();
  const { invites } = useInvites();
  const { connections } = useConnections();
  const [saving, setSaving] = useState(false);
  const invited = (invites?.length ?? 0) > 0;
  const connected = (connections?.length ?? 0) > 0;

  const finish = async () => {
    setSaving(true);
    try {
      await finishOnboarding({
        lifeStage: draft.lifeStage,
        depth: draft.depth,
        avoidTopics: draft.avoidTopics,
        avoidPhrases: draft.avoidPhrases,
      });
      // the app moves on to Home by itself
    } catch {
      setSaving(false);
      toast.show("That didn't save. Check your connection and try again.", { tone: 'error' });
    }
  };

  return (
    <Step
      title="Find your people"
      subtitle="Twig is for two people at a time. Join someone, or invite them."
      footer={
        <Button
          label={invited || connected ? 'Continue' : 'Do this later'}
          variant={invited || connected ? 'primary' : 'plain'}
          loading={saving}
          onPress={finish}
        />
      }
    >
      <Perch size={72} leaves={false} accessibilityLabel="Your bird on a twig" />
      <Card
        raised
        onPress={() => router.push('/invite/join')}
        accessibilityLabel="I have an invite code. Someone sent you a code by text."
        style={{ backgroundColor: t.colors.primary, borderColor: t.colors.primary }}
      >
        <View style={[styles.card, { gap: t.space.lg }]}>
          <View style={[styles.words, { gap: t.space.xs }]}>
            <Text variant="title" color="onPrimary">
              I have an invite code
            </Text>
            <Text color="onPrimary">Someone sent you a code by text.</Text>
          </View>
          <View
            style={[
              styles.ticket,
              {
                paddingHorizontal: t.space.md,
                paddingVertical: t.space.sm,
                borderRadius: t.radius.sm,
                backgroundColor: t.colors.surface,
                boxShadow: t.elevation.card,
              },
            ]}
          >
            <Text variant="eyebrow" color="textMuted">
              Code
            </Text>
            <Text variant="headline" style={{ letterSpacing: 1.5 }}>
              K7QM
            </Text>
          </View>
        </View>
      </Card>
      <Card
        onPress={() => router.push('/invite/new')}
        accessibilityLabel="Invite someone. Send them a code to join you."
      >
        <View style={[styles.card, { gap: t.space.lg }]}>
          <View style={[styles.words, { gap: t.space.xs }]}>
            <Text variant="title">Invite someone</Text>
            <Text color="textMuted">Send them a code to join you.</Text>
          </View>
          <Egg size={64} wobble />
        </View>
      </Card>
      {connected && connections && <ConnectedList connections={connections} />}
      {invited && invites && <WaitingList invites={invites} />}
    </Step>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', minHeight: 100 },
  words: { flex: 1 },
  ticket: { alignItems: 'center', transform: [{ rotate: '-6deg' }] },
});
