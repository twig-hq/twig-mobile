import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Button, EmptyView, ErrorView, Icon, LoadingView } from '@/components';
import { useInvites } from '@/invites/InvitesProvider';
import { WaitingList } from '@/invites/WaitingList';
import { TabScreen } from '@/navigation/TabScreen';
import { useTheme } from '@/theme';

const invite = () => router.push('/invite/new');

// Your people: for now, the people you invited who have not joined yet. The
// people you are connected with join this list with issue #31.
export default function PeopleTab() {
  const t = useTheme();
  const { invites, problem, reload } = useInvites();

  // someone may have joined, or a code run out, since this tab last showed
  useFocusEffect(useCallback(() => reload(), [reload]));

  let body;
  if (invites === null) {
    body = problem ? (
      <ErrorView message="Your invites didn't load. Check your connection and try again." onRetry={reload} />
    ) : (
      <LoadingView />
    );
  } else if (invites.length === 0) {
    body = (
      <View style={[styles.center, { paddingBottom: t.space.xxxl }]}>
        <EmptyView
          art={<Egg size={64} wobble />}
          title="No one here yet"
          message="Invite a parent, or a son or daughter. They join you with a code."
          action={{ label: 'Invite someone', onPress: invite }}
        />
      </View>
    );
  } else {
    body = (
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.gutter,
          paddingTop: t.space.sm,
          paddingBottom: t.space.xxl,
          gap: t.space.xl,
        }}
      >
        <WaitingList invites={invites} />
        <Button
          label="Invite someone"
          variant="secondary"
          icon={<Icon name="plus" size={t.size.iconSmall + 2} strokeWidth={2.6} />}
          onPress={invite}
        />
      </ScrollView>
    );
  }

  return <TabScreen title="Your people">{body}</TabScreen>;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
});
