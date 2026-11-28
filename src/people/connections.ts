import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { toExtra, type BirdLook } from '@/birds';
import { problemOf, type Failed, type InviteProblem } from '@/invites/api';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/session';

// The people you are connected with: one row per pair, with what you call
// them and their bird. Row-level security shows each person only their own
// pairs, and the other person's profile only once they are connected.

export type Connection = {
  relationshipId: string;
  personId: string;
  /** What you call them, or their own name if you have not named them. */
  label: string;
  /** Who they are in this pair. */
  role: 'parent' | 'child';
  status: 'active' | 'paused' | 'ended';
  since: string;
  bird: BirdLook;
};

export async function listConnections(me: string): Promise<{ ok: true; connections: Connection[] } | Failed> {
  const members = await supabase
    .from('relationship_members')
    .select(
      'relationship_id, user_id, role, relationships(status, activated_at), profiles(display_name, bird_seed, bird_color, bird_extra)',
    )
    .neq('user_id', me);
  if (members.error) return { ok: false, problem: problemOf(members) };
  const labels = await supabase.from('contact_labels').select('contact_id, label').eq('owner_id', me);
  if (labels.error) return { ok: false, problem: problemOf(labels) };
  const named = new Map(labels.data.map((l) => [l.contact_id, l.label]));

  const connections: Connection[] = [];
  for (const m of members.data) {
    const pair = m.relationships;
    const person = m.profiles;
    if (!pair || !person) continue;
    connections.push({
      relationshipId: m.relationship_id,
      personId: m.user_id,
      label: named.get(m.user_id) ?? person.display_name,
      role: m.role === 'parent' ? 'parent' : 'child',
      status: pair.status === 'paused' || pair.status === 'ended' ? pair.status : 'active',
      since: pair.activated_at,
      bird: { color: person.bird_color, seed: person.bird_seed, extra: toExtra(person.bird_extra) },
    });
  }
  connections.sort((a, b) => b.since.localeCompare(a.since));
  return { ok: true, connections };
}

/** "Connected today", or "Connected since November" (with the year once it is a different one). */
export function sinceLine(since: string, now = new Date(), locale?: string): string {
  const day = new Date(since);
  if (day.toDateString() === now.toDateString()) return 'Connected today';
  const month = day.toLocaleDateString(locale, {
    month: 'long',
    ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `Connected since ${month}`;
}

/**
 * Your connections, loaded each time the screen comes into view. Null until
 * the first load. The development preview has no one.
 */
export function useConnections() {
  const { account, preview, session } = useSession();
  const previewing = preview && !session;
  const me = previewing ? null : (account?.profileId ?? null);
  const [loaded, setLoaded] = useState<{ me: string; list: Connection[] } | null>(null);
  const [problem, setProblem] = useState<InviteProblem | null>(null);

  const reload = useCallback(() => {
    if (!me) return;
    listConnections(me).then((result) => {
      if (result.ok) {
        setLoaded({ me, list: result.connections });
        setProblem(null);
      } else {
        setProblem(result.problem);
      }
    });
  }, [me]);
  useFocusEffect(reload);

  const connections = previewing ? [] : loaded && loaded.me === me ? loaded.list : null;
  return { connections, problem: connections ? null : problem, reload };
}
