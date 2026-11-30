import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components';
import { deviceTimeZone } from '@/auth/emailCode';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

import { connectionLine, type Connection } from './connections';
import { PersonBird } from './PersonBird';

/**
 * The people you are paired with, active pairs first: their bird (asleep if
 * paused, faded if ended), what you call them, and who they are to you or
 * how the pair stands.
 */
export function ConnectedList({ connections }: { connections: Connection[] }) {
  const t = useTheme();
  const yourZone = useSession().account?.timeZone ?? deviceTimeZone();
  return (
    <View style={{ gap: t.space.sm + t.space.xxs }}>
      {connections.map((c) => {
        const line = connectionLine(c, yourZone);
        return (
          <View
            key={c.relationshipId}
            accessible
            accessibilityLabel={`${c.label}${c.muted ? ', muted' : ''}. ${line}`}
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
              <PersonBird person={c} size={48} />
            </View>
            <View style={[styles.words, { opacity: c.status === 'ended' ? 0.7 : 1 }]}>
              <View style={[styles.name, { gap: t.space.xs + t.space.xxs }]}>
                <Text variant="headline" numberOfLines={1} style={styles.shrink}>
                  {c.label}
                </Text>
                {c.muted && (
                  <Icon name="bellOff" color="textMuted" size={t.size.iconSmall - 2} strokeWidth={2} />
                )}
              </View>
              <Text variant="footnote" color="textMuted">
                {line}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  bird: { width: 52, alignItems: 'center' },
  words: { flex: 1, gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
});
