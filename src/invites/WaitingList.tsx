import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Egg } from '@/auth/Egg';
import { Button, Sheet, SmallButton, Text, useToast } from '@/components';
import { useTheme } from '@/theme';

import { inviteMessages } from './api';
import { useInvites } from './InvitesProvider';
import { isExpired, statusLine, type Invite } from './invites';

const openShare = (id: string) => router.push({ pathname: '/invite/share', params: { id } });

/**
 * "Waiting to hatch": the people you invited who have not joined yet, each as
 * an egg, with Resend and Cancel, or New code once the code has run out.
 */
export function WaitingList({ invites }: { invites: Invite[] }) {
  const t = useTheme();
  const toast = useToast();
  const { cancel, renew } = useInvites();
  // the invite the sheet asks about stays set while the sheet slides away
  const [cancelling, setCancelling] = useState<Invite | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const fresh = async (invite: Invite) => {
    setBusy(invite.id);
    const result = await renew(invite.id);
    setBusy(null);
    if (!result.ok) {
      toast.show(inviteMessages[result.problem], { tone: 'error' });
      return;
    }
    openShare(result.id);
  };

  const stop = async () => {
    if (!cancelling) return;
    setBusy(cancelling.id);
    const result = await cancel(cancelling.id);
    setBusy(null);
    if (!result.ok) {
      toast.show(inviteMessages[result.problem], { tone: 'error' });
      return;
    }
    toast.show(`The code for ${cancelling.label} no longer works`);
    setAsking(false);
  };

  return (
    <View style={{ gap: t.space.sm + t.space.xxs }}>
      <Text variant="eyebrow" color="textMuted" accessibilityRole="header">
        Waiting to hatch
      </Text>
      {invites.map((invite) => {
        const ran = isExpired(invite);
        return (
          <View
            key={invite.id}
            style={[
              styles.row,
              {
                minHeight: 84,
                gap: t.space.md,
                paddingVertical: t.space.sm + t.space.xxs,
                paddingLeft: t.space.sm + t.space.xxs,
                paddingRight: t.space.md + t.space.xxs,
                borderRadius: t.radius.lg - t.space.xxs,
                backgroundColor: t.colors.surface,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: t.colors.border,
              },
            ]}
          >
            <View style={[styles.egg, { opacity: ran ? 0.55 : 1 }]}>
              <Egg size={46} mood={ran ? 'unsure' : 'waiting'} />
            </View>
            <View style={styles.words}>
              <Text variant="headline" numberOfLines={1}>
                {invite.label}
              </Text>
              <Text variant="footnote" color="textMuted">
                {statusLine(invite)}
              </Text>
            </View>
            <View style={[styles.actions, { gap: t.space.xs + t.space.xxs }]}>
              {ran ? (
                <SmallButton
                  primary
                  label="New code"
                  accessibilityLabel={`New code for ${invite.label}`}
                  disabled={busy === invite.id}
                  onPress={() => fresh(invite)}
                />
              ) : (
                <>
                  <SmallButton
                    label="Resend"
                    accessibilityLabel={`Resend the invite for ${invite.label}`}
                    onPress={() => openShare(invite.id)}
                  />
                  <SmallButton
                    label="Cancel"
                    accessibilityLabel={`Cancel the invite for ${invite.label}`}
                    onPress={() => {
                      setCancelling(invite);
                      setAsking(true);
                    }}
                  />
                </>
              )}
            </View>
          </View>
        );
      })}
      <Text variant="footnote" color="textMuted">
        Eggs hatch when they join. Resend shares the same code again. Cancel stops the code from working.
      </Text>

      <Sheet
        visible={asking}
        onClose={() => busy === null && setAsking(false)}
        title={cancelling ? `Cancel the invite for ${cancelling.label}?` : undefined}
      >
        <Text color="textMuted" align="center">
          The code stops working straight away. You can invite them again any time.
        </Text>
        <View style={{ gap: t.space.md }}>
          <Button label="Cancel invite" variant="destructive" loading={busy !== null} onPress={stop} />
          <Button
            label="Keep it"
            variant="secondary"
            disabled={busy !== null}
            onPress={() => setAsking(false)}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  egg: { width: 52, alignItems: 'center' },
  words: { flex: 1, minWidth: 64, gap: 2 },
  actions: { flexDirection: 'row', marginLeft: 'auto' },
});
