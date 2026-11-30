import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bird } from '@/birds/Bird';
import { EXTRAS } from '@/birds/drawing';
import { Button, ScreenHeader, Text } from '@/components';
import type { Invite } from '@/invites/invites';
import { ConnectedList } from '@/people/ConnectedList';
import type { Connection } from '@/people/connections';
import { FamilyTwig } from '@/people/FamilyTwig';
import { birdColors, useTheme } from '@/theme';

const DAY = 86400000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

/** Made-up pairs, to see how each one looks on Your people. */
const SAMPLE_PAIRS: Connection[] = [
  {
    relationshipId: 'mom',
    personId: 'mom',
    label: 'Mom',
    role: 'parent',
    status: 'active',
    since: ago(45),
    statusSince: ago(45),
    endedMode: null,
    timeZone: 'Europe/London',
    muted: false,
    bird: { color: 'green', seed: 3, extra: 'flower' },
  },
  {
    relationshipId: 'dad',
    personId: 'dad',
    label: 'Dad',
    role: 'parent',
    status: 'paused',
    since: ago(80),
    statusSince: ago(26),
    endedMode: null,
    timeZone: 'America/Toronto',
    muted: true,
    bird: { color: 'forest', seed: 21, extra: 'hat' },
  },
  {
    relationshipId: 'jo',
    personId: 'jo',
    label: 'Jo',
    role: 'child',
    status: 'ended',
    since: ago(200),
    statusSince: ago(60),
    endedMode: 'kept_history',
    timeZone: 'America/Toronto',
    muted: false,
    bird: { color: 'rose', seed: 34, extra: 'glasses' },
  },
];
const SAMPLE_INVITE: Invite = {
  id: 'grandma',
  label: 'Grandma',
  their: 'parent',
  expiresAt: new Date(Date.now() + 5 * DAY).toISOString(),
  createdAt: ago(2),
};

// Development only: every bird colour and extra, to compare with the canvas,
// and how pairs look on Your people (made up, not anyone's data).
export default function BirdsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [seed, setSeed] = useState(23);
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <ScreenHeader onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} title="Birds" />
      <ScrollView
        contentContainerStyle={{
          padding: t.gutter,
          paddingBottom: insets.bottom + t.space.xxl,
          gap: t.space.xl,
        }}
      >
        <View style={{ alignItems: 'center', gap: t.space.sm }}>
          <Bird color={birdColors[1].color} seed={seed} extra="headphones" size={200} />
          <Text variant="footnote" color="textMuted">
            Seed {seed}
          </Text>
          <Button
            label="New print"
            variant="secondary"
            onPress={() => setSeed(Math.floor(Math.random() * 1e9))}
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md }}>
          {birdColors.map((c, i) => (
            <View key={c.name} style={{ alignItems: 'center' }}>
              <Bird
                color={c.color}
                seed={100 + i}
                extra={EXTRAS[i % EXTRAS.length]}
                size={88}
                flipped={i % 2 === 1}
              />
              <Text variant="caption" color="textMuted">
                {c.name} · {EXTRAS[i % EXTRAS.length]}
              </Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: t.space.md, alignItems: 'flex-end' }}>
          <Bird color={birdColors[4].color} seed={7} size={100} bare />
          <Bird color={birdColors[4].color} seed={7} size={100} />
          <Bird color={birdColors[4].color} seed={7} size={48} />
          <Bird color={birdColors[4].color} seed={7} size={28} />
        </View>
        <View style={{ gap: t.space.md }}>
          <Text variant="eyebrow" color="textMuted">
            Your people: active, paused, ended, invited
          </Text>
          <FamilyTwig connections={SAMPLE_PAIRS} invites={[SAMPLE_INVITE]} />
          <ConnectedList connections={SAMPLE_PAIRS} />
        </View>
      </ScrollView>
    </View>
  );
}
