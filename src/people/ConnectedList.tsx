import { StyleSheet, View } from 'react-native';

import { Bird, birdColor } from '@/birds';
import { Text } from '@/components';
import { useTheme } from '@/theme';

import { sinceLine, type Connection } from './connections';

/** "Connected": the people you are paired with, each as their bird with what you call them. */
export function ConnectedList({ connections }: { connections: Connection[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.space.sm + t.space.xxs }}>
      <Text variant="eyebrow" color="textMuted" accessibilityRole="header">
        Connected
      </Text>
      {connections.map((c) => (
        <View
          key={c.relationshipId}
          accessible
          accessibilityLabel={`${c.label}. ${sinceLine(c.since)}`}
          style={[
            styles.row,
            {
              minHeight: 84,
              gap: t.space.md,
              paddingVertical: t.space.sm + t.space.xxs,
              paddingLeft: t.space.sm + t.space.xxs,
              paddingRight: t.space.md + t.space.xxs,
              borderRadius: t.radius.lg - t.space.xxs,
              backgroundColor: t.colors.surface,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: t.colors.border,
            },
          ]}
        >
          <View style={styles.bird}>
            <Bird color={birdColor(c.bird)} seed={c.bird.seed} extra={c.bird.extra} size={48} />
          </View>
          <View style={styles.words}>
            <Text variant="headline" numberOfLines={1}>
              {c.label}
            </Text>
            <Text variant="footnote" color="textMuted">
              {sinceLine(c.since)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  bird: { width: 52, alignItems: 'center' },
  words: { flex: 1, gap: 2 },
});
