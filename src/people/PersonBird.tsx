import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Bird, birdColor } from '@/birds';
import { NATIVE_DRIVER } from '@/components/motion';
import { useMotion, useTheme } from '@/theme';

import type { Connection } from './connections';

// A person's bird as their pair stands: awake, asleep with Zzz floating up
// (paused), or faded (ended). From the Your people board on the design canvas.

const FADED = 0.38;
const Z_MS = 2600;

/** Two Zs drifting up from a sleeping bird, in the drawing's 120 x 140 box. */
function Zzz({ size, flipped }: { size: number; flipped: boolean }) {
  const t = useTheme();
  const { reduceMotion } = useMotion();
  const [drift] = useState(() => [new Animated.Value(0), new Animated.Value(0)]);
  const u = size / 120;

  useEffect(() => {
    if (reduceMotion) return;
    const loops = drift.map((v, i) =>
      Animated.sequence([
        Animated.delay(i * (Z_MS / 2)),
        Animated.loop(
          Animated.timing(v, {
            toValue: 1,
            duration: Z_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: NATIVE_DRIVER,
          }),
        ),
      ]),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [drift, reduceMotion]);

  const zs = [
    // above and behind the head, clear of a hat
    { d: 'M 0 0 L 10 0 L 0 10 L 10 10', x: 82, y: 8, w: 2.6 },
    { d: 'M 0 0 L 7 0 L 0 7 L 7 7', x: 97, y: -6, w: 2.2 },
  ];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {zs.map((z, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            // over the back of the head, whichever way the bird faces
            left: (flipped ? 120 - z.x - 10 : z.x) * u,
            top: z.y * u,
            opacity: reduceMotion
              ? 1
              : drift[i].interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
            transform: reduceMotion
              ? []
              : [
                  {
                    translateX: drift[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, (flipped ? 8 : -8) * u],
                    }),
                  },
                  { translateY: drift[i].interpolate({ inputRange: [0, 1], outputRange: [0, -16 * u] }) },
                ],
          }}
        >
          <Svg width={12 * u} height={12 * u} viewBox="-1 -1 12 12">
            <Path
              d={z.d}
              stroke={t.colors.pen}
              strokeWidth={z.w}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

type Props = {
  person: Pick<Connection, 'bird' | 'status'>;
  size: number;
  flipped?: boolean;
  /** The Zs over a paused bird. Off in small places, like a row. */
  zzz?: boolean;
};

export function PersonBird({ person, size, flipped, zzz = false }: Props) {
  const { bird, status } = person;
  return (
    <View style={{ width: size, opacity: status === 'ended' ? FADED : 1 }}>
      <Bird
        color={birdColor(bird)}
        seed={bird.seed}
        extra={bird.extra}
        size={size}
        flipped={flipped}
        asleep={status === 'paused'}
      />
      {status === 'paused' && zzz && <Zzz size={size} flipped={Boolean(flipped)} />}
    </View>
  );
}
