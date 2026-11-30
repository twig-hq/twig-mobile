import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { palette, useTheme } from '@/theme';

const LEAF = 'M 0 0 C 5 -6 14 -6 20 0 C 14 6 5 6 0 0 Z';
/** Space left at each end of the twig, in points. */
export const TWIG_INSET = 16;

type Props = {
  width: number;
  height: number;
  /** Where the twig runs, from the top. It sags a little in the middle. */
  y: number;
  /** A leaf at each end. */
  leaves?: boolean;
};

/** The pen-drawn twig the birds stand on, filling the space it is given. Decoration only. */
export function TwigLine({ width, height, y, leaves = true }: Props) {
  const t = useTheme();
  const x0 = TWIG_INSET;
  const x1 = Math.max(x0 + 1, width - TWIG_INSET);
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path
        d={`M ${x0} ${y} C ${x0 + (x1 - x0) * 0.3} ${y + 7} ${x0 + (x1 - x0) * 0.7} ${y + 7} ${x1} ${y - 4}`}
        stroke={t.colors.pen}
        strokeWidth={4.4}
        strokeLinecap="round"
        fill="none"
      />
      {leaves && (
        <>
          <Path d={LEAF} fill={palette.sage} transform={`translate(${x1 - 14} ${y - 8}) rotate(-40)`} />
          <Path d={LEAF} fill={palette.orange} transform={`translate(${x0 + 8} ${y + 2}) rotate(160)`} />
        </>
      )}
    </Svg>
  );
}
