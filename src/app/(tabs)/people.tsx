import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Button, EmptyView, ErrorView, Icon, LoadingView } from '@/components';
import { useInvites } from '@/invites/InvitesProvider';
import { WaitingList } from '@/invites/WaitingList';
import { TabScreen } from '@/navigation/TabScreen';
import { ConnectedList } from '@/people/ConnectedList';
import { useConnections } from '@/people/connections';
import { useTheme } from '@/theme';

const invite = () => router.push('/invite/new');
const join = () => router.push('/invite/join');

// Your people: the people you are connected with, and the ones you invited
// who have not joined yet. Each pair's actions (rename, pause, end) arrive
// with issue #33.
export default function PeopleTab() {
  const t = useTheme();
  const { invites, problem, reload } = useInvites();
  const connected = useConnections();

  // someone may have joined, or a code run out, since this tab last showed
  useFocusEffect(useCallback(() => reload(), [reload]));

  const retry = () => {
    reload();
    connected.reload();
  };

  let body;
  if (invites === null || connected.connections === null) {
    body =
      problem || connected.problem ? (
        <ErrorView message="Your people didn't load. Check your connection and try again." onRetry={retry} />
      ) : (
        <LoadingView />
      );
  } else if (invites.length === 0 && connected.connections.length === 0) {
    body = (
      <View style={[styles.center, { paddingBottom: t.space.xxxl, gap: t.space.xs }]}>
        <EmptyView
          art={<Egg size={64} wobble />}
          title="No one here yet"
          message="Invite a parent, or a son or daughter. Or join someone with the code they sent you."
          action={{ label: 'Invite someone', onPress: invite }}
        />
        <View style={{ paddingHorizontal: t.gutter }}>
          <Button label="I have an invite code" variant="plain" onPress={join} />
        </View>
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
        {connected.connections.length > 0 && <ConnectedList connections={connected.connections} />}
        {invites.length > 0 && <WaitingList invites={invites} />}
        <View style={{ gap: t.space.xs }}>
          <Button
            label="Invite someone"
            variant="secondary"
            icon={<Icon name="plus" size={t.size.iconSmall + 2} strokeWidth={2.6} />}
            onPress={invite}
          />
          <Button label="I have an invite code" variant="plain" onPress={join} />
        </View>
      </ScrollView>
    );
  }

  return <TabScreen title="Your people">{body}</TabScreen>;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
});
