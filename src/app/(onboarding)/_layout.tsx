import { Stack } from 'expo-router';

import { DraftProvider } from '@/onboarding/draft';

// The first run after signing up: your name, making your bird, a few optional
// questions, then inviting someone. Only people who have not finished it can
// reach it. The answers are kept together until the last step saves them.
export default function OnboardingLayout() {
  return (
    <DraftProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </DraftProvider>
  );
}
