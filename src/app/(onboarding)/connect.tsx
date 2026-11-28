import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Button, Card, Text, useToast } from '@/components';
import { useInvites } from '@/invites/InvitesProvider';
import { Perch } from '@/invites/Perch';
import { WaitingList } from '@/invites/WaitingList';
import { useDraft } from '@/onboarding/draft';
import { Step } from '@/onboarding/Step';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

// The last onboarding step: invite the person you want to be closer to, or do
// it later from Your people. Leaving this screen saves the answers and opens
// the app. Joining someone with their code joins this screen with issue #31.
export default function ConnectScreen() {
  const t = useTheme();
  const toast = useToast();
  const { draft } = useDraft();
  const { finishOnboarding } = useSession();
  const { invites } = useInvites();
  const [saving, setSaving] = useState(false);
  const invited = (invites?.length ?? 0) > 0;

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
      subtitle="Twig is for two people at a time. Invite the person you want to be closer to."
      footer={
        <Button
          label={invited ? 'Continue' : 'Do this later'}
          variant={invited ? 'primary' : 'plain'}
          loading={saving}
          onPress={finish}
        />
      }
    >
      <Perch size={72} leaves={false} accessibilityLabel="Your bird on a twig" />
      <Card
        raised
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
      {invited && invites && <WaitingList invites={invites} />}
    </Step>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', minHeight: 100 },
  words: { flex: 1 },
});
