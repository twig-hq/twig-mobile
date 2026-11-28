import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bird, birdColor, SAMPLE_BIRD } from '@/birds';
import { Button, Text } from '@/components';
import { Arrive, NATIVE_DRIVER } from '@/components/motion';
import { TwoOnATwig } from '@/invites/TwoOnATwig';
import { useConnections } from '@/people/connections';
import { useSession } from '@/session';
import { useMotion, useTheme } from '@/theme';

const heart = require('../../../assets/images/welcome/heart.png');
const SIZE = 92;
const HOP = Easing.bezier(0.4, 0, 0.3, 1);

const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

// You joined someone: your bird hops onto their twig and a heart appears.
// From the "connected" board on the design canvas.
export default function JoinedScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useMotion();
  const { account } = useSession();
  const { relationship, label = 'them' } = useLocalSearchParams<{ relationship?: string; label?: string }>();
  const { connections } = useConnections();
  const them = connections?.find((c) => c.relationshipId === relationship);
  const theirs = them?.bird ?? SAMPLE_BIRD;
  const mine = account?.bird ?? SAMPLE_BIRD;
  const [hop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [land] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [love] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    if (reduceMotion) return;
    const run = Animated.sequence([
      Animated.delay(200),
      Animated.timing(hop, { toValue: 1, duration: 1100, easing: HOP, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(land, { toValue: 1, duration: 380, useNativeDriver: NATIVE_DRIVER }),
      Animated.spring(love, { toValue: 1, friction: 4.5, tension: 160, useNativeDriver: NATIVE_DRIVER }),
    ]);
    run.start();
    return () => run.stop();
  }, [hop, land, love, reduceMotion]);

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: t.colors.background,
          paddingTop: insets.top + t.space.xxxl,
          paddingBottom: Math.max(insets.bottom, t.space.lg),
          paddingHorizontal: t.gutter,
        },
      ]}
    >
      <View style={[styles.fill, styles.center, { gap: t.space.xl }]}>
        <TwoOnATwig
          size={SIZE}
          accessibilityLabel={`${label}'s bird and yours, side by side on one twig`}
          left={
            <Bird color={birdColor(theirs)} seed={theirs.seed} extra={theirs.extra} size={SIZE} flipped />
          }
          right={
            <Animated.View
              style={{
                transformOrigin: '50% 95%',
                transform: [
                  {
                    translateX: hop.interpolate({
                      inputRange: [0, 0.55, 1],
                      outputRange: [SIZE * 1.6, SIZE * 0.2, 0],
                    }),
                  },
                  {
                    translateY: hop.interpolate({
                      inputRange: [0, 0.55, 1],
                      outputRange: [-SIZE * 0.75, -SIZE * 0.4, 0],
                    }),
                  },
                  {
                    scaleX: land.interpolate({
                      inputRange: [0, 0.35, 0.7, 1],
                      outputRange: [1, 1.14, 0.96, 1],
                    }),
                  },
                  {
                    scaleY: land.interpolate({
                      inputRange: [0, 0.35, 0.7, 1],
                      outputRange: [1, 0.84, 1.05, 1],
                    }),
                  },
                ],
              }}
            >
              <Bird color={birdColor(mine)} seed={mine.seed} extra={mine.extra} size={SIZE} />
            </Animated.View>
          }
          between={
            <Animated.View style={{ opacity: love, transform: [{ scale: love }] }}>
              <Image source={heart} style={{ width: 34, height: 34 }} resizeMode="contain" />
            </Animated.View>
          }
        />
        <Arrive delay={reduceMotion ? 0 : 1600}>
          <View style={{ gap: t.space.sm }}>
            <Text variant="display" align="center" accessibilityRole="header">
              You and {label} are connected
            </Text>
            <Text color="textMuted" align="center">
              You will find {label} in Your people.
            </Text>
          </View>
        </Arrive>
      </View>
      <Arrive delay={reduceMotion ? 0 : 2000}>
        <Button label="Continue" onPress={done} />
      </Arrive>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { justifyContent: 'center' },
});
