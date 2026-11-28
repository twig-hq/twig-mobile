import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useSession } from '@/session';

import { useInvites } from './InvitesProvider';

/**
 * Shows "Mom joined!" when someone joins with one of your invites: once per
 * person on this phone, while you are in the app. (Push notifications come
 * with milestone 4.)
 */
export function JoinedWatcher() {
  const { status } = useSession();
  const { joined } = useInvites();
  const opened = useRef(new Set<string>());

  useEffect(() => {
    if (status !== 'signedIn') return;
    const next = joined.find((j) => !opened.current.has(j.inviteId));
    if (!next) return;
    opened.current.add(next.inviteId);
    router.push({ pathname: '/invite/hatched', params: { id: next.inviteId } });
  }, [status, joined]);

  return null;
}
