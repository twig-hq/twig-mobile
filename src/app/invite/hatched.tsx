import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CRACKS, Egg } from '@/auth/Egg';
import { Bird, birdColor, SAMPLE_BIRD } from '@/birds';
import { Button, ScreenHeader, Text } from '@/components';
import { Arrive, NATIVE_DRIVER } from '@/components/motion';
import { useInvites } from '@/invites/InvitesProvider';
import { TwoOnATwig } from '@/invites/TwoOnATwig';
import { useConnections } from '@/people/connections';
import { useSession } from '@/session';
import { useMotion, useTheme } from '@/theme';

const heart = require('../../../assets/images/welcome/heart.png');
const SIZE = 92;
/** Each crack, then the hatch. */
const CRACK_MS = 120;
/** Hearts float up from between the two of you: where they start, how big, and when. */
const HEARTS = [
  { x: 0.1, size: 30, delay: 0 },
  { x: 0.45, size: 20, delay: 300 },
  { x: -0.2, size: 16, delay: 600 },
];

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

// Someone joined with your invite: their egg cracks, they hatch as their own
// bird, and hearts float up. Shown once per person on this phone.
export default function HatchedScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useMotion();
  const { account } = useSession();
  const { joined, markSeen } = useInvites();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // kept from the first render: once seen, it leaves the list of people to celebrate
  const [who] = useState(() => joined.find((j) => j.inviteId === id) ?? null);
  const { connections } = useConnections();
  const them = connections?.find((c) => c.relationshipId === who?.relationshipId);
  const theirs = them?.bird ?? SAMPLE_BIRD;
  const mine = account?.bird ?? SAMPLE_BIRD;
  const name = who?.label ?? them?.label ?? null;
  const [cracks, setCracks] = useState(reduceMotion ? CRACKS : 0);
  const [floating] = useState(() => HEARTS.map(() => new Animated.Value(0)));

  useEffect(() => {
    if (id) markSeen(id);
  }, [id, markSeen]);

  // the egg cracks a stroke at a time, then hatches
  useEffect(() => {
    if (cracks > CRACKS) return;
    const timer = setTimeout(() => setCracks((n) => n + 1), cracks === 0 ? 600 : CRACK_MS);
    return () => clearTimeout(timer);
  }, [cracks]);
  const hatched = cracks > CRACKS || reduceMotion;

  useEffect(() => {
    if (!hatched || reduceMotion) return;
    const up = Animated.parallel(
      floating.map((v, i) =>
        Animated.sequence([
          Animated.delay(500 + HEARTS[i].delay),
          Animated.timing(v, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: NATIVE_DRIVER,
          }),
        ]),
      ),
    );
    up.start();
    return () => up.stop();
  }, [hatched, reduceMotion, floating]);

  return (
    <View style={[styles.fill, { backgroundColor: t.colors.background }]}>
      <ScreenHeader onBack={close} />
      <View
        style={[
          styles.fill,
          {
            paddingHorizontal: t.gutter,
            paddingBottom: Math.max(insets.bottom, t.space.lg),
            gap: t.space.md,
          },
        ]}
      >
        <View style={[styles.fill, styles.center, { gap: t.space.xl }]}>
          <TwoOnATwig
            size={SIZE}
            accessibilityLabel={`Your bird, and ${name ?? 'the person you invited'} hatched next to you`}
            left={<Bird color={birdColor(mine)} seed={mine.seed} extra={mine.extra} size={SIZE} flipped />}
            right={
              <Egg
                size={SIZE}
                cracks={Math.min(cracks, CRACKS)}
                mood={hatched ? 'hatched' : 'waiting'}
                inside={
                  <Bird color={birdColor(theirs)} seed={theirs.seed} extra={theirs.extra} size={SIZE} />
                }
              />
            }
            between={
              <View style={styles.hearts}>
                {floating.map((v, i) => (
                  <Animated.View
                    key={i}
                    style={[
                      styles.heart,
                      {
                        left: SIZE * HEARTS[i].x,
                        opacity: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                        transform: [
                          {
                            translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -SIZE * 0.7] }),
                          },
                          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.1] }) },
                        ],
                      },
                    ]}
                  >
                    <Image
                      source={heart}
                      style={{ width: HEARTS[i].size, height: HEARTS[i].size }}
                      resizeMode="contain"
                    />
                  </Animated.View>
                ))}
              </View>
            }
          />
          <Arrive delay={reduceMotion ? 0 : 1500}>
            <View style={{ gap: t.space.sm }}>
              <Text variant="display" align="center" accessibilityRole="header">
                {name ? `${name} joined!` : 'Someone joined!'}
              </Text>
              <Text color="textMuted" align="center">
                You are connected. You will find {name ?? 'them'} in Your people.
              </Text>
            </View>
          </Arrive>
        </View>
        <Arrive delay={reduceMotion ? 0 : 1900}>
          <View style={{ gap: t.space.xs }}>
            <Button label="Open Your people" onPress={() => router.navigate('/people')} />
            <Button label="Later" variant="plain" onPress={close} />
          </View>
        </Arrive>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { justifyContent: 'center' },
  hearts: { width: '100%', height: 1 },
  heart: { position: 'absolute', top: 0 },
});
