import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { TwigLine, TWIG_INSET } from '@/birds/TwigLine';

// Two of you on one twig, for the moments a pair is made: someone joining,
// and the egg hatching. Each side holds a drawing in the 120 x 140 box the
// birds and the egg share, with the feet at 127.

const FEET = 127 / 140;

type Props = {
  /** Width of each drawing, in points. */
  size: number;
  left: ReactNode;
  right: ReactNode;
  /** Something above the twig between the two, like a heart. */
  between?: ReactNode;
  /** What screen readers say about the picture. */
  accessibilityLabel: string;
};

export function TwoOnATwig({ size, left, right, between, accessibilityLabel }: Props) {
  const [width, setWidth] = useState(0);
  const tall = (size * 140) / 120;
  // room above the birds for a hop and for hearts floating up
  const above = size * 0.9;
  const twigY = above + tall * FEET + 4;
  const height = twigY + 16;
  const mid = width / 2 || TWIG_INSET;
  const top = twigY - tall * FEET - 3;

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
          <TwigLine width={width} height={height} y={twigY} />
          <View style={[styles.at, { left: mid - size * 1.05 - size / 2, top, width: size, height: tall }]}>
            {left}
          </View>
          <View style={[styles.at, { left: mid + size * 1.05 - size / 2, top, width: size, height: tall }]}>
            {right}
          </View>
          {between && (
            <View
              style={[
                styles.at,
                styles.between,
                { left: mid - size / 2, top: top - size * 0.1, width: size },
              ]}
            >
              {between}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  between: { alignItems: 'center' },
});
