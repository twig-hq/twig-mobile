import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Bird, birdColor, birdScale, SAMPLE_BIRD } from '@/birds';
import { TwigLine, TWIG_INSET } from '@/birds/TwigLine';
import { Text } from '@/components';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

// Your bird on a twig, and next to it an egg for the person you are inviting:
// they stay an egg until they join. From the invite designs on the canvas.

/** Both drawings use a 120 x 140 box with the feet at 127. */
const FEET = 127 / 140;

type Props = {
  /** Your bird's width, in points. The egg is a little smaller. */
  size: number;
  /** The egg's name tag: what you call them. Leave it out for no egg. */
  egg?: { label: string } | null;
  /** An empty spot beside you instead of an egg: "room for one more". */
  room?: boolean;
  /** Draws the leaves at both ends. */
  leaves?: boolean;
  /** What screen readers say about the picture. */
  accessibilityLabel: string;
};

export function Perch({ size, egg, room = false, leaves = true, accessibilityLabel }: Props) {
  const t = useTheme();
  const { account } = useSession();
  const look = account?.bird ?? SAMPLE_BIRD;
  const [width, setWidth] = useState(0);
  const bird = size * birdScale(account?.role);
  const eggSize = size * 0.8;
  const tall = (bird * 140) / 120;
  // the twig sits a little below the feet, with room for the name tag under it
  const twigY = tall * FEET + 4;
  const beside = Boolean(egg) || room;
  const height = twigY + (beside ? 34 : 14);
  const mid = width / 2 || TWIG_INSET;
  // the bird a little left of the middle, the egg a little right
  const birdX = beside ? mid - size * 0.95 : mid;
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
          <TwigLine width={width} height={height} y={twigY} leaves={leaves} />
          <View style={[styles.at, { left: birdX - bird / 2, top: twigY - tall * FEET - 3 }]}>
            <Bird color={birdColor(look)} seed={look.seed} extra={look.extra} size={bird} flipped />
          </View>
          {room && (
            <>
              <View
                style={[
                  styles.at,
                  styles.room,
                  {
                    left: eggX - eggSize * 0.45,
                    top: twigY - eggSize * 0.95,
                    width: eggSize * 0.9,
                    height: eggSize * 0.9,
                    borderRadius: eggSize,
                    borderColor: t.colors.borderInput,
                  },
                ]}
              />
              <View style={[styles.tag, { left: eggX - 70, top: twigY + 10, width: 140 }]}>
                <Text variant="caption" color="textMuted">
                  room for one more
                </Text>
              </View>
            </>
          )}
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
  room: { borderWidth: 2, borderStyle: 'dashed' },
});
