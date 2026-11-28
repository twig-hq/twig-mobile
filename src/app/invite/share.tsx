import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import * as SMS from 'expo-sms';
import { useEffect, useState, type ReactNode } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import {
  Button,
  Card,
  EmptyView,
  Icon,
  LoadingView,
  ScreenHeader,
  SmallButton,
  Text,
  useToast,
} from '@/components';
import { Arrive } from '@/components/motion';
import { inviteMessages } from '@/invites/api';
import { useInvites } from '@/invites/InvitesProvider';
import {
  expiryLine,
  formatCode,
  inviteMessage,
  spokenCode,
  timeToJoin,
  type Invite,
} from '@/invites/invites';
import { Perch } from '@/invites/Perch';
import { Step } from '@/onboarding/Step';
import { useTheme } from '@/theme';

/** Where to go from here: back to whoever opened the invite. */
const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

// Your invite is ready: the code, the message they get, and ways to send it.
// Opened right after making an invite, and again by Resend.
export default function ShareInviteScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { invites, codeFor } = useInvites();
  // the code as this phone remembers it: undefined while looking, null if it does not
  const [found, setFound] = useState<{ id: string; code: string | null } | null>(null);
  const invite = invites?.find((i) => i.id === id);

  useEffect(() => {
    if (!id) return;
    let live = true;
    codeFor(id).then((code) => {
      if (live) setFound({ id, code });
    });
    return () => {
      live = false;
    };
  }, [id, codeFor]);

  const code = found && found.id === id ? found.code : undefined;
  if (invites === null || code === undefined) return <Frame />;
  if (!invite || code === null) return <Gone invite={invite} />;
  return <Ready invite={invite} code={code} />;
}

function Frame({ children }: { children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: t.colors.background }]}>
      <ScreenHeader onBack={done} />
      {children ?? <LoadingView />}
    </View>
  );
}

/** The invite was used or cancelled meanwhile, or this phone does not have its code. */
function Gone({ invite }: { invite: Invite | undefined }) {
  const t = useTheme();
  const { renew } = useInvites();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!invite) {
    return (
      <Frame>
        <EmptyView
          title="This invite is gone"
          message="It was used or cancelled. You can see who is waiting in Your people."
          action={{ label: 'Done', onPress: done }}
        />
      </Frame>
    );
  }
  const fresh = async () => {
    setBusy(true);
    const result = await renew(invite.id);
    setBusy(false);
    if (!result.ok) {
      toast.show(inviteMessages[result.problem], { tone: 'error' });
      return;
    }
    router.setParams({ id: result.id });
  };
  return (
    <Frame>
      <EmptyView
        title={`Make a new code for ${invite.label}?`}
        message="This phone no longer has the code it made, so Twig will make a new one. The old code stops working."
      />
      <View style={{ paddingHorizontal: t.gutter }}>
        <Button label="Make a new code" loading={busy} onPress={fresh} />
      </View>
    </Frame>
  );
}

function Ready({ invite, code }: { invite: Invite; code: string }) {
  const t = useTheme();
  const toast = useToast();
  const [canText, setCanText] = useState(false);
  const message = inviteMessage(invite.label, code);

  useEffect(() => {
    let live = true;
    // false on the web and on iPads and phones that cannot send texts
    SMS.isAvailableAsync()
      .then((yes) => live && setCanText(yes))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(code);
      toast.show('Code copied');
    } catch {
      toast.show("Couldn't copy. Press and hold the code to copy it.", { tone: 'error' });
    }
  };
  const text = async () => {
    try {
      const { result } = await SMS.sendSMSAsync([], message);
      if (result === 'sent') toast.show(`Invite sent to ${invite.label}`, { tone: 'success' });
    } catch {
      toast.show("Couldn't open Messages. Try More ways to share.", { tone: 'error' });
    }
  };
  const share = async () => {
    try {
      await Share.share({ message });
    } catch {
      // the web has no share sheet everywhere: the words go on the clipboard instead
      await Clipboard.setStringAsync(message);
      toast.show('Message copied. Paste it into a text to send it.');
    }
  };

  return (
    <Step
      title="Your invite is ready"
      subtitle={`Send it to ${invite.label}. ${timeToJoin(invite)}`}
      action={{ label: 'Done', onPress: done }}
      footer={
        <>
          {canText && (
            <Button
              label={`Text it to ${invite.label}`}
              icon={<Icon name="message" color="onPrimary" size={t.size.iconSmall + 2} />}
              onPress={text}
            />
          )}
          <Button
            label={canText ? 'More ways to share' : 'Share the invite'}
            variant={canText ? 'secondary' : 'primary'}
            icon={<Icon name="share" color={canText ? 'text' : 'onPrimary'} size={t.size.iconSmall + 2} />}
            onPress={share}
          />
        </>
      }
    >
      <View style={{ gap: t.space.md }}>
        <Perch
          size={58}
          leaves={false}
          egg={{ label: invite.label }}
          accessibilityLabel={`Your bird, and ${invite.label} as an egg until they join`}
        />
        <Arrive>
          <Card style={{ alignItems: 'center', gap: t.space.sm }}>
            <View style={[styles.cardTop, { alignSelf: 'stretch' }]}>
              <Text variant="eyebrow" color="textMuted">
                Invite code
              </Text>
              <SmallButton label="Copy" accessibilityLabel="Copy the code" onPress={copy} />
            </View>
            <Text
              variant="bigCode"
              accessibilityLabel={`Code: ${spokenCode(code)}`}
              selectable
              maxFontSizeMultiplier={1.4}
              // even-width digits keep the two halves the same size
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatCode(code)}
            </Text>
            <Text variant="footnote" color="textMuted" align="center">
              {expiryLine(invite.expiresAt)}
            </Text>
          </Card>
        </Arrive>
      </View>

      <Arrive delay={120}>
        <View style={{ gap: t.space.sm + t.space.xxs }}>
          <Text variant="label">The message they get</Text>
          <View
            style={[
              styles.bubble,
              {
                padding: t.space.md + t.space.xxs,
                borderRadius: t.radius.lg,
                borderBottomRightRadius: t.radius.xs,
                backgroundColor: t.colors.primary,
              },
            ]}
          >
            <Text color="onPrimary">{message}</Text>
          </View>
          <Text variant="footnote" color="textMuted">
            You can change the words before you send it. The code is what counts.
          </Text>
        </View>
      </Arrive>
    </Step>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bubble: { alignSelf: 'flex-end', maxWidth: '88%' },
});
