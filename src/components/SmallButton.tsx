import { Animated, Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme';

import { usePressScale } from './motion';
import { Text } from './Text';

type Props = {
  label: string;
  onPress: () => void;
  /** Filled, for the one action a row most needs, like "New code". */
  primary?: boolean;
  /** Read after the label when the label alone is unclear, like which invite "Cancel" is for. */
  accessibilityLabel?: string;
  disabled?: boolean;
};

/** A small rounded button inside a card or row: Copy, Resend, Cancel. */
export function SmallButton({ label, onPress, primary = false, accessibilityLabel, disabled }: Props) {
  const t = useTheme();
  const press = usePressScale();
  return (
    <Animated.View style={press.style}>
      <Pressable
        {...press.handlers}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: Boolean(disabled) }}
        hitSlop={{ top: t.space.xs + t.space.xxs, bottom: t.space.xs + t.space.xxs }}
        style={({ pressed }) => [
          styles.button,
          {
            minHeight: t.size.minTapTarget - t.space.sm - t.space.xxs,
            paddingHorizontal: t.space.md + t.space.xxs,
            borderRadius: t.radius.pill,
            backgroundColor: primary ? t.colors.primary : t.colors.surfaceSunken,
            opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text
          variant="footnote"
          color={primary ? 'onPrimary' : 'text'}
          style={{ fontFamily: t.text.label.fontFamily }}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
});
