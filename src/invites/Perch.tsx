import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Egg } from '@/auth/Egg';
import { Bird, birdColor, birdScale, SAMPLE_BIRD } from '@/birds';
import { Text } from '@/components';
import { useSession } from '@/session';
import { palette, useTheme } from '@/theme';

// Your bird on a twig, and next to it an egg for the person you are inviting:
// they stay an egg until they join. From the invite designs on the canvas.

/** Both drawings use a 120 x 140 box with the feet at 127. */
const FEET = 127 / 140;
const LEAF = 'M 0 0 C 5 -6 14 -6 20 0 C 14 6 5 6 0 0 Z';

type Props = {
  /** Your bird's width, in points. The egg is a little smaller. */
  size: number;
  /** The egg's name tag: what you call them. Leave it out for no egg. */
  egg?: { label: string } | null;
  /** Draws the leaves at both ends. */
  leaves?: boolean;
  /** What screen readers say about the picture. */
  accessibilityLabel: string;
};

export function Perch({ size, egg, leaves = true, accessibilityLabel }: Props) {
  const t = useTheme();
  const { account } = useSession();
  const look = account?.bird ?? SAMPLE_BIRD;
  const [width, setWidth] = useState(0);
  const bird = size * birdScale(account?.role);
  const eggSize = size * 0.8;
  const tall = (bird * 140) / 120;
  // the twig sits a little below the feet, with room for the name tag under it
  const twigY = tall * FEET + 4;
  const height = twigY + (egg ? 34 : 14);
  const x0 = 16;
  const x1 = Math.max(x0 + 1, width - 16);
  const mid = (x0 + x1) / 2;
  // the bird a little left of the middle, the egg a little right
  const birdX = egg ? mid - size * 0.95 : mid;
  const eggX = mid + size * 0.85;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ height }}
    >
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Path
              d={`M ${x0} ${twigY} C ${x0 + (x1 - x0) * 0.3} ${twigY + 7} ${x0 + (x1 - x0) * 0.7} ${twigY + 7} ${x1} ${twigY - 4}`}
              stroke={t.colors.pen}
              strokeWidth={4.4}
              strokeLinecap="round"
              fill="none"
            />
            {leaves && (
              <>
                <Path
                  d={LEAF}
                  fill={palette.sage}
                  transform={`translate(${x1 - 14} ${twigY - 8}) rotate(-40)`}
                />
                <Path
                  d={LEAF}
                  fill={palette.orange}
                  transform={`translate(${x0 + 8} ${twigY + 2}) rotate(160)`}
                />
              </>
            )}
          </Svg>
          <View style={[styles.at, { left: birdX - bird / 2, top: twigY - tall * FEET - 3 }]}>
            <Bird color={birdColor(look)} seed={look.seed} extra={look.extra} size={bird} flipped />
          </View>
          {egg && (
            <>
              <View
                style={[
                  styles.at,
                  { left: eggX - eggSize / 2, top: twigY - ((eggSize * 140) / 120) * FEET - 1 },
                ]}
              >
                <Egg size={eggSize} wobble />
              </View>
              <View style={[styles.tag, { left: eggX - 70, top: twigY + 10, width: 140 }]}>
                <View
                  style={{
                    paddingHorizontal: t.space.md - t.space.xxs,
                    paddingVertical: t.space.xxs,
                    borderRadius: t.radius.pill,
                    backgroundColor: t.colors.surface,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: t.colors.border,
                  }}
                >
                  <Text variant="caption" numberOfLines={1} style={{ fontFamily: t.text.label.fontFamily }}>
                    {egg.label || '?'}
                  </Text>
                </View>
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  tag: { position: 'absolute', alignItems: 'center' },
});
