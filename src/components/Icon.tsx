import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme, type ColorTokens } from '@/theme';

// Pen-drawn line icons in the hand of the designs: round caps, 24 x 24 grid.
const paths = {
  back: 'M 14.5 5 L 7.5 12 L 14.5 19',
  forward: 'M 9.5 5 L 16.5 12 L 9.5 19',
  close: 'M 6 6 L 18 18 M 18 6 L 6 18',
  check: 'M 5 12.5 L 10 17.5 L 19 7',
  plus: 'M 12 5 V 19 M 5 12 H 19',
  lock: 'M 7 11 H 17 C 18.1 11 19 11.9 19 13 V 19 C 19 20.1 18.1 21 17 21 H 7 C 5.9 21 5 20.1 5 19 V 13 C 5 11.9 5.9 11 7 11 Z M 8 11 V 8 C 8 5.5 9.8 3.5 12 3.5 C 14.2 3.5 16 5.5 16 8 V 11',
  mail: 'M 5.5 5 H 18.5 C 19.9 5 21 6.1 21 7.5 V 16.5 C 21 17.9 19.9 19 18.5 19 H 5.5 C 4.1 19 3 17.9 3 16.5 V 7.5 C 3 6.1 4.1 5 5.5 5 Z M 3.5 6.5 L 12 13 L 20.5 6.5',
  alert:
    'M 12 7.5 V 13 M 12 16.6 V 16.8 M 12 3.5 C 16.7 3.5 20.5 7.3 20.5 12 C 20.5 16.7 16.7 20.5 12 20.5 C 7.3 20.5 3.5 16.7 3.5 12 C 3.5 7.3 7.3 3.5 12 3.5 Z',
  message:
    'M 4 5.5 H 20 C 21 5.5 21.5 6 21.5 7 V 15.5 C 21.5 16.5 21 17 20 17 H 10 L 5.5 20.5 V 17 H 4 C 3 17 2.5 16.5 2.5 15.5 V 7 C 2.5 6 3 5.5 4 5.5 Z',
  bellOff:
    'M 6 16.5 V 11 C 6 7.7 8.4 5 12 5 C 13.6 5 15 5.5 16 6.5 M 18 10.5 V 16.5 H 7.5 M 10 19.5 C 10.5 20.3 11.2 20.6 12 20.6 C 12.8 20.6 13.5 20.3 14 19.5 M 4 4 L 20 20',
  share:
    'M 12 3.5 V 15 M 7.5 8 L 12 3.5 L 16.5 8 M 5 12 V 19 C 5 20 5.5 20.5 6.5 20.5 H 17.5 C 18.5 20.5 19 20 19 19 V 12',
  pencil:
    'M 4.5 19.5 L 5.3 15.6 L 15.4 5.5 C 16.2 4.7 17.4 4.7 18.2 5.5 L 18.5 5.8 C 19.3 6.6 19.3 7.8 18.5 8.6 L 8.4 18.7 Z M 13.7 7.2 L 16.8 10.3',
} as const;

export type IconName = keyof typeof paths;

type Props = {
  name: IconName;
  /** A colour role from the theme. Defaults to `text`. */
  color?: keyof ColorTokens;
  size?: number;
  strokeWidth?: number;
};

/** A decorative icon: screen readers skip it, so give its button or row a label. */
export function Icon({ name, color = 'text', size, strokeWidth = 2.3 }: Props) {
  const t = useTheme();
  const s = size ?? t.size.icon;
  return (
    // hidden on the wrapping View: react-native-svg passes these props to the DOM on web
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <Path
          d={paths[name]}
          stroke={t.colors[color]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
