import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { palette, useTheme } from '@/theme';

// Two of you on one twig, for the moments a pair is made: someone joining,
// and the egg hatching. Each side holds a drawing in the 120 x 140 box the
// birds and the egg share, with the feet at 127.

const FEET = 127 / 140;
const LEAF = 'M 0 0 C 5 -6 14 -6 20 0 C 14 6 5 6 0 0 Z';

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
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const tall = (size * 140) / 120;
  // room above the birds for a hop and for hearts floating up
  const above = size * 0.9;
  const twigY = above + tall * FEET + 4;
  const height = twigY + 16;
  const x0 = 16;
  const x1 = Math.max(x0 + 1, width - 16);
  const mid = (x0 + x1) / 2;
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
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Path
              d={`M ${x0} ${twigY} C ${x0 + (x1 - x0) * 0.3} ${twigY + 7} ${x0 + (x1 - x0) * 0.7} ${twigY + 7} ${x1} ${twigY - 4}`}
              stroke={t.colors.pen}
              strokeWidth={4.4}
              strokeLinecap="round"
              fill="none"
            />
            <Path d={LEAF} fill={palette.sage} transform={`translate(${x1 - 14} ${twigY - 8}) rotate(-40)`} />
            <Path
              d={LEAF}
              fill={palette.orange}
              transform={`translate(${x0 + 8} ${twigY + 2}) rotate(160)`}
            />
          </Svg>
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
