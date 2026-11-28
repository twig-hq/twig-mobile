import { supabase } from '@/lib/supabase';

import { DAY_MS, inviterRole, KEEP_EXPIRED_DAYS, theirRole, type Invite, type Their } from './invites';

// Talking to Twig about invites. The database does the real work:
// create_invite makes the code, revoke_invite cancels it, and row-level
// security lets each person read only the invites they made.

export type InviteProblem = 'tooMany' | 'offline' | 'other';

export const inviteMessages: Record<InviteProblem, string> = {
  tooMany: 'You have 10 invites waiting. Cancel one to make another.',
  offline: "Can't reach Twig. Check your connection and try again.",
  other: "That didn't work. Try again in a moment.",
};

export type Failed = { ok: false; problem: InviteProblem };

/** What went wrong. Status 0 means the request never reached Twig. */
export function problemOf(result: { status: number; error: { code?: string } | null }): InviteProblem {
  if (result.status === 0) return 'offline';
  // create_invite allows 10 open invites per person
  if (result.error?.code === '54000') return 'tooMany';
  return 'other';
}

/** A new invite, and its code: the only time the code is known. */
export type Made = { invite: Invite; code: string };

export async function createInvite(their: Their, label: string): Promise<{ ok: true; made: Made } | Failed> {
  const result = await supabase.rpc('create_invite', {
    p_inviter_role: inviterRole(their),
    p_invitee_label: label,
  });
  const row = result.data?.[0];
  if (result.error || !row) return { ok: false, problem: problemOf(result) };
  return {
    ok: true,
    made: {
      invite: {
        id: row.invite_id,
        label,
        their,
        expiresAt: row.expires_at,
        createdAt: new Date().toISOString(),
      },
      code: row.code,
    },
  };
}

/** Someone who joined with one of your invites. */
export type Joined = {
  inviteId: string;
  /** What you call them. */
  label: string;
  personId: string;
  relationshipId: string;
  acceptedAt: string;
};

/** How long after someone joins the app still tells you about it. */
export const JOINED_DAYS = 7;

/**
 * Your invites that nobody has used or cancelled, including ones that ran out
 * in the last 30 days, and the ones used in the last week.
 */
export async function listInvites(
  now = Date.now(),
): Promise<{ ok: true; invites: Invite[]; joined: Joined[] } | Failed> {
  const result = await supabase
    .from('relationship_invites')
    .select(
      'id, invitee_label, inviter_role, expires_at, created_at, accepted_at, accepted_by, relationship_id',
    )
    .is('revoked_at', null)
    .or(`accepted_at.is.null,accepted_at.gt.${new Date(now - JOINED_DAYS * DAY_MS).toISOString()}`)
    .gt('expires_at', new Date(now - KEEP_EXPIRED_DAYS * DAY_MS).toISOString())
    .order('created_at', { ascending: false });
  if (result.error) return { ok: false, problem: problemOf(result) };
  const invites: Invite[] = [];
  const joined: Joined[] = [];
  for (const row of result.data) {
    if (row.accepted_at) {
      if (row.accepted_by && row.relationship_id) {
        joined.push({
          inviteId: row.id,
          label: row.invitee_label,
          personId: row.accepted_by,
          relationshipId: row.relationship_id,
          acceptedAt: row.accepted_at,
        });
      }
      continue;
    }
    invites.push({
      id: row.id,
      label: row.invitee_label,
      their: theirRole(row.inviter_role),
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    });
  }
  return { ok: true, invites, joined };
}

/** Stops the code from working. An invite that is already used or cancelled counts as done. */
export async function cancelInvite(id: string): Promise<{ ok: true } | Failed> {
  const result = await supabase.rpc('revoke_invite', { p_invite_id: id });
  // P0002: not found, already used or already cancelled
  if (result.error && result.error.code !== 'P0002') return { ok: false, problem: problemOf(result) };
  return { ok: true };
}
