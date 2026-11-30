import { cleanLabel } from '@/invites/invites';
import { supabase } from '@/lib/supabase';

// What you can change about one pair, from its sheet. The database checks
// each one: only members can change a pair, only an active pair can be
// paused, and none of these send the other person a notification
// (Architecture §13).

export type PairProblem = 'offline' | 'changed' | 'other';

export const pairMessages: Record<PairProblem, string> = {
  offline: "Can't reach Twig. Check your connection and try again.",
  changed: 'Something changed in the meantime. Have another look.',
  other: "That didn't work. Try again in a moment.",
};

export type PairResult = { ok: true } | { ok: false; problem: PairProblem };

type Reply = { status: number; error: { code?: string } | null };

function outcome(result: Reply): PairResult {
  if (!result.error) return { ok: true };
  if (result.status === 0) return { ok: false, problem: 'offline' };
  // the pair was paused or ended by the other person, or is gone
  if (result.error.code === '22023' || result.error.code === 'P0002')
    return { ok: false, problem: 'changed' };
  return { ok: false, problem: 'other' };
}

export type PairActions = {
  rename: (personId: string, label: string) => Promise<PairResult>;
  setMuted: (relationshipId: string, muted: boolean) => Promise<PairResult>;
  setTimeZone: (relationshipId: string, zone: string) => Promise<PairResult>;
  pause: (relationshipId: string) => Promise<PairResult>;
  end: (relationshipId: string, choice: { leave: boolean; block: boolean }) => Promise<PairResult>;
  unblock: (personId: string) => Promise<PairResult>;
};

/** The real thing, for your own pairs. `me` is your profile id. */
export function pairActions(me: string): PairActions {
  return {
    async rename(personId, typed) {
      const label = cleanLabel(typed);
      // you may not have named them yet when you joined with their code
      const updated = await supabase
        .from('contact_labels')
        .update({ label })
        .eq('owner_id', me)
        .eq('contact_id', personId)
        .select('contact_id');
      if (updated.error || updated.data.length > 0) return outcome(updated);
      return outcome(
        await supabase.from('contact_labels').insert({ owner_id: me, contact_id: personId, label }),
      );
    },
    async setMuted(relationshipId, muted) {
      return outcome(
        await supabase
          .from('relationship_preferences')
          .update({ notifications_muted: muted })
          .eq('relationship_id', relationshipId)
          .eq('user_id', me),
      );
    },
    async setTimeZone(relationshipId, zone) {
      return outcome(
        await supabase.rpc('set_relationship_timezone', {
          p_relationship_id: relationshipId,
          p_timezone: zone,
        }),
      );
    },
    async pause(relationshipId) {
      return outcome(await supabase.rpc('pause_relationship', { p_relationship_id: relationshipId }));
    },
    async end(relationshipId, { leave, block }) {
      return outcome(
        await supabase.rpc('end_relationship', {
          p_relationship_id: relationshipId,
          p_withdraw: leave,
          p_block: block,
        }),
      );
    },
    async unblock(personId) {
      return outcome(await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', personId));
    },
  };
}

/** For the development preview and the sample pairs: everything works and nothing is saved. */
export const pretendActions: PairActions = {
  rename: async () => ({ ok: true }),
  setMuted: async () => ({ ok: true }),
  setTimeZone: async () => ({ ok: true }),
  pause: async () => ({ ok: true }),
  end: async () => ({ ok: true }),
  unblock: async () => ({ ok: true }),
};
