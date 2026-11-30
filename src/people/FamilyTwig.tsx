import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Egg } from '@/auth/Egg';
import { TwigLine, TWIG_INSET } from '@/birds/TwigLine';
import type { Invite } from '@/invites/invites';

import type { Connection } from './connections';
import { PersonBird } from './PersonBird';

// Everyone on one twig, as at the top of the Your people board: the people
// you are paired with (asleep if paused, faded if ended), then an egg for
// each invite still waiting.

const FEET = 127 / 140;
/** More than this and the birds get too small; the list below has everyone. */
export const MOST_ON_TWIG = 5;

/** What screen readers say about the twig: "Mom, Dad (paused), and Grandma (invited)". */
export function twigLabel(connections: Connection[], invites: Invite[]): string {
  const names = [
    ...connections.map((c) => (c.status === 'active' ? c.label : `${c.label} (${c.status})`)),
    ...invites.map((i) => `${i.label} (invited)`),
  ];
  const list =
    names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Your people on a twig: ${list}`;
}

export function FamilyTwig({ connections, invites }: { connections: Connection[]; invites: Invite[] }) {
  const [width, setWidth] = useState(0);
  const items = [
    ...connections.map((c) => ({ key: c.relationshipId, person: c })),
    ...invites.map((i) => ({ key: i.id, person: null })),
  ].slice(0, MOST_ON_TWIG);
  const span = Math.max(1, width - TWIG_INSET * 2);
  const slot = span / Math.max(items.length, 1);
  const size = Math.min(64, slot * 0.78);
  const tall = (size * 140) / 120;
  // room above for the Zzz
  const twigY = size * 0.25 + tall * FEET + 4;
  const height = twigY + 14;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={twigLabel(connections, invites)}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: width > 0 ? height : 90 }}
    >
      {width > 0 && (
        <>
          <TwigLine width={width} height={height} y={twigY} />
          {items.map(({ key, person }, i) => {
            const cx = TWIG_INSET + slot * (i + 0.5);
            const w = person ? size : size * 0.8;
            return (
              <View
                key={key}
                style={[styles.at, { left: cx - w / 2, top: twigY - ((w * 140) / 120) * FEET - 2 }]}
              >
                {person ? <PersonBird person={person} size={w} zzz /> : <Egg size={w} wobble />}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
});
