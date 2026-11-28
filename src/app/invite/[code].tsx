import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Button, cleanCode, CodeEntry, ErrorView, INVITE_ALPHABET, ScreenHeader, Text } from '@/components';
import { CODE_LENGTH, pending } from '@/invites/join';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

// Where an invite link lands: twig://invite/K7QM2XRT. Someone signed in goes
// straight to joining with the code filled in. Someone signed out keeps the
// code for after they sign in, when joining fills it in for them.
export default function InviteLinkScreen() {
  const t = useTheme();
  const { status } = useSession();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = cleanCode(params.code ?? '', INVITE_ALPHABET, CODE_LENGTH);
  const valid = code.length === CODE_LENGTH;
  const signedIn = status === 'signedIn' || status === 'onboarding';
  const home = () => router.replace('/');

  useEffect(() => {
    if (valid && !signedIn) pending.keep(code).catch(() => {});
  }, [valid, signedIn, code]);

  if (valid && signedIn) return <Redirect href={{ pathname: '/invite/join', params: { code } }} />;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <ScreenHeader onBack={home} title="Invite" />
      {valid ? (
        <View style={{ padding: t.gutter, gap: t.space.xl }}>
          <View style={{ gap: t.space.sm }}>
            <Text variant="display" align="center" accessibilityRole="header">
              You have an invite
            </Text>
            <Text color="textMuted" align="center">
              Sign in, or make an account with your email. Twig keeps this code and fills it in for you.
            </Text>
          </View>
          <CodeEntry label="Invite code" value={code} onChangeText={() => {}} editable={false} />
          <Button label="Continue" onPress={home} />
        </View>
      ) : (
        <ErrorView
          title="That invite link doesn't look right"
          message="Ask the person who sent it for the 8-character code."
          onRetry={undefined}
        />
      )}
    </View>
  );
}
