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
  /** When the pair first started (resuming does not change it). */
  since: string;
  /** When it was paused or ended; the start for an active pair. */
  statusSince: string;
  /** For an ended pair: whether both can still read their history, or someone left. */
  endedMode: 'kept_history' | 'withdrawn' | null;
  /** Their own time zone, from their profile. */
  timeZone: string;
  /** You paused it, so you can resume it on your own. */
  pausedByYou: boolean;
  /** A request to resume, reopen or come back: yours, waiting for them, or theirs, waiting for you. */
  request: 'yours' | 'theirs' | null;
  /** You muted notifications from this pair. */
  muted: boolean;
  /** You ended this pair and left it, so you see only your own posts. */
  youLeft: boolean;
  /** You blocked them. */
  blocked: boolean;
  bird: BirdLook;
};

const ORDER = { active: 0, paused: 1, ended: 2 } as const;

export async function listConnections(me: string): Promise<{ ok: true; connections: Connection[] } | Failed> {
  const members = await supabase
    .from('relationship_members')
    .select(
      'relationship_id, user_id, role, relationships(status, created_at, activated_at, status_changed_at, status_changed_by, ended_mode, reconnect_requested_by), profiles(display_name, timezone, bird_seed, bird_color, bird_extra)',
    )
    .neq('user_id', me);
  if (members.error) return { ok: false, problem: problemOf(members) };
  const mine = await supabase
    .from('relationship_members')
    .select('relationship_id, withdrawn_at')
    .eq('user_id', me);
  if (mine.error) return { ok: false, problem: problemOf(mine) };
  const left = new Set(mine.data.filter((m) => m.withdrawn_at).map((m) => m.relationship_id));
  const labels = await supabase.from('contact_labels').select('contact_id, label').eq('owner_id', me);
  if (labels.error) return { ok: false, problem: problemOf(labels) };
  const named = new Map(labels.data.map((l) => [l.contact_id, l.label]));
  const prefs = await supabase
    .from('relationship_preferences')
    .select('relationship_id, notifications_muted')
    .eq('user_id', me);
  if (prefs.error) return { ok: false, problem: problemOf(prefs) };
  const muted = new Set(prefs.data.filter((p) => p.notifications_muted).map((p) => p.relationship_id));
  // row-level security shows only the blocks you made
  const blocks = await supabase.from('blocks').select('blocked_id').eq('blocker_id', me);
  if (blocks.error) return { ok: false, problem: problemOf(blocks) };
  const blocked = new Set(blocks.data.map((b) => b.blocked_id));

  const connections: Connection[] = [];
  for (const m of members.data) {
    const pair = m.relationships;
    const person = m.profiles;
    if (!pair || !person) continue;
    const status = pair.status === 'paused' || pair.status === 'ended' ? pair.status : 'active';
    connections.push({
      relationshipId: m.relationship_id,
      personId: m.user_id,
      label: named.get(m.user_id) ?? person.display_name,
      role: m.role === 'parent' ? 'parent' : 'child',
      status,
      since: pair.created_at,
      statusSince: status === 'active' ? pair.activated_at : (pair.status_changed_at ?? pair.activated_at),
      endedMode:
        pair.ended_mode === 'kept_history' || pair.ended_mode === 'withdrawn' ? pair.ended_mode : null,
      timeZone: person.timezone,
      pausedByYou: status === 'paused' && pair.status_changed_by === me,
      request: !pair.reconnect_requested_by ? null : pair.reconnect_requested_by === me ? 'yours' : 'theirs',
      muted: muted.has(m.relationship_id),
      youLeft: left.has(m.relationship_id),
      blocked: blocked.has(m.user_id),
      bird: { color: person.bird_color, seed: person.bird_seed, extra: toExtra(person.bird_extra) },
    });
  }
  // active pairs first, then paused, then ended; the newest first within each
  connections.sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.since.localeCompare(a.since));
  return { ok: true, connections };
}

/** Who they are to you. */
export function roleWords(role: Connection['role']): string {
  return role === 'parent' ? 'Your parent' : 'Your son or daughter';
}

/** The time where they are, like "9:41 pm", or null if it is the same as yours or cannot be told. */
export function theirTime(
  theirZone: string,
  yourZone: string,
  now = new Date(),
  locale?: string,
): string | null {
  if (!theirZone || theirZone === yourZone) return null;
  try {
    const at = (timeZone: string) =>
      now.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone });
    const theirs = at(theirZone);
    // a different name for the same clock, like Toronto and New York
    return theirs === at(yourZone) ? null : theirs;
  } catch {
    return null;
  }
}

/** The line under their name. */
export function connectionLine(c: Connection, yourZone: string, now = new Date(), locale?: string): string {
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  if (c.status !== 'active' && c.request === 'theirs') {
    const what = c.status === 'paused' ? 'resume' : c.endedMode === 'withdrawn' ? 'come back' : 'reopen';
    return `Wants to ${what} · tap to answer`;
  }
  if (c.status !== 'active' && c.request === 'yours') {
    return `${c.status === 'paused' ? 'Paused' : 'Ended'} · waiting for them to say yes`;
  }
  if (c.status === 'paused') return `Paused since ${day(c.statusSince)}`;
  if (c.status === 'ended') {
    if (c.endedMode === 'kept_history') return 'Ended · you can both still read your history';
    return c.youLeft
      ? 'You left · you can still read your own posts'
      : 'Ended · you can still read your history';
  }
  const time = theirTime(c.timeZone, yourZone, now, locale);
  return time
    ? `${roleWords(c.role)} · it is ${time} for them`
    : `${roleWords(c.role)} · ${sinceLine(c.since, now, locale).replace(/^Connected/, 'connected')}`;
}

/** What the sleeping and faded birds mean, when there are any. */
export function birdsLegend(connections: Connection[]): string | null {
  const paused = connections.some((c) => c.status === 'paused');
  const ended = connections.some((c) => c.status === 'ended');
  if (paused && ended) return 'A sleeping bird is paused, a faded one has ended.';
  if (paused) return 'A sleeping bird is paused.';
  if (ended) return 'A faded bird has ended.';
  return null;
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

/** The line under their name at the top of their sheet: "Your parent · since 14 October", or how the pair stands. */
export function sheetLine(c: Connection, yourZone: string, now = new Date(), locale?: string): string {
  // a request has its own line in the sheet
  if (c.status !== 'active') return connectionLine({ ...c, request: null }, yourZone, now, locale);
  const day = new Date(c.since);
  const when = day.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `${roleWords(c.role)} · since ${when}`;
}
