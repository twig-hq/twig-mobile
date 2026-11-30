import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, ErrorView, Icon, LoadingView, Text } from '@/components';
import { useInvites } from '@/invites/InvitesProvider';
import { Perch } from '@/invites/Perch';
import { WaitingList } from '@/invites/WaitingList';
import { TabScreen } from '@/navigation/TabScreen';
import { ConnectedList } from '@/people/ConnectedList';
import { birdsLegend, useConnections, type Connection } from '@/people/connections';
import { FamilyTwig } from '@/people/FamilyTwig';
import { pairActions, pretendActions } from '@/people/pairs';
import { PersonSheet } from '@/people/PersonSheet';
import { useSession } from '@/session';
import { useTheme } from '@/theme';

const invite = () => router.push('/invite/new');
const join = () => router.push('/invite/join');

// Your people: everyone you are paired with on one twig, then each pair
// (active first, then paused, then ended) and the invites waiting to hatch.
// Tapping a pair opens its sheet: rename, mute, time zone, pause, end, block.
export default function PeopleTab() {
  const t = useTheme();
  const { invites, problem, reload } = useInvites();
  const connected = useConnections();
  const connections = connected.connections;
  const { account, session } = useSession();
  const me = session ? (account?.profileId ?? null) : null;
  const actions = useMemo(() => (me ? pairActions(me) : pretendActions), [me]);
  // the pair whose sheet is open; a new count each time, so it opens fresh
  const [open, setOpen] = useState<{ person: Connection; count: number } | null>(null);
  const [showing, setShowing] = useState(false);
  // the list as it loads again after a change
  const person =
    open && (connections?.find((c) => c.relationshipId === open.person.relationshipId) ?? open.person);

  // someone may have joined, or a code run out, since this tab last showed
  useFocusEffect(useCallback(() => reload(), [reload]));

  const retry = () => {
    reload();
    connected.reload();
  };

  let body;
  if (invites === null || connections === null) {
    body =
      problem || connected.problem ? (
        <ErrorView message="Your people didn't load. Check your connection and try again." onRetry={retry} />
      ) : (
        <LoadingView />
      );
  } else if (invites.length === 0 && connections.length === 0) {
    body = (
      <View
        style={[styles.center, { paddingHorizontal: t.gutter, paddingBottom: t.space.xl, gap: t.space.xl }]}
      >
        <Perch size={88} room accessibilityLabel="You, alone on your twig, with room for one more" />
        <View style={{ gap: t.space.sm }}>
          <Text variant="title" align="center" accessibilityRole="header">
            It is quiet on your twig
          </Text>
          <Text color="textMuted" align="center">
            Twig is for two. Invite a parent or your grown-up kid, or join with a code someone sent you.
          </Text>
        </View>
        <View style={{ gap: t.space.md }}>
          <Button label="Invite someone" onPress={invite} />
          <Button label="I have a code" variant="secondary" onPress={join} />
        </View>
      </View>
    );
  } else {
    const legend = birdsLegend(connections);
    body = (
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.gutter,
          paddingTop: t.space.xs,
          paddingBottom: t.space.xxl,
          gap: t.space.xl,
        }}
      >
        <FamilyTwig connections={connections} invites={invites} />
        {connections.length > 0 && (
          <View style={{ gap: t.space.sm + t.space.xxs }}>
            <ConnectedList
              connections={connections}
              onOpen={(c) => {
                setOpen({ person: c, count: (open?.count ?? 0) + 1 });
                setShowing(true);
              }}
            />
            {legend && (
              <Text variant="footnote" color="textMuted">
                {legend}
              </Text>
            )}
          </View>
        )}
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

  return (
    <TabScreen title="Your people">
      {body}
      {open && person && (
        <PersonSheet
          key={open.count}
          person={person}
          visible={showing}
          onClose={() => setShowing(false)}
          onChanged={connected.reload}
          actions={actions}
        />
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
});
