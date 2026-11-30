import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components';
import { deviceTimeZone } from '@/auth/emailCode';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

import { connectionLine, type Connection } from './connections';
import { PersonBird } from './PersonBird';

/**
 * The people you are paired with, active pairs first: their bird (asleep if
 * paused, faded if ended), what you call them, and who they are to you or
 * how the pair stands. With `onOpen`, tapping a row opens that pair's sheet.
 */
export function ConnectedList({
  connections,
  onOpen,
}: {
  connections: Connection[];
  onOpen?: (c: Connection) => void;
}) {
  const t = useTheme();
  const yourZone = useSession().account?.timeZone ?? deviceTimeZone();
  return (
    <View style={{ gap: t.space.sm + t.space.xxs }}>
      {connections.map((c) => {
        const line = connectionLine(c, yourZone);
        return (
          <Pressable
            key={c.relationshipId}
            disabled={!onOpen}
            onPress={() => onOpen?.(c)}
            accessible
            accessibilityRole={onOpen ? 'button' : undefined}
            accessibilityLabel={`${c.label}${c.muted ? ', muted' : ''}. ${line}`}
            accessibilityHint={onOpen ? `What you can change for ${c.label}` : undefined}
            style={({ pressed }) => [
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
                opacity: pressed ? 0.75 : 1,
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
            {onOpen && <Icon name="forward" color="textMuted" size={t.size.iconSmall} />}
          </Pressable>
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
