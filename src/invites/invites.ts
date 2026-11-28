// Invites: one person invites a parent, or a son or daughter, to join them on
// Twig. The database makes an 8-character code that works once, for 7 days,
// and stores only its HMAC (create_invite in supabase/migrations/0001_init.sql),
// so the code itself exists only on the inviter's phone.

/** Who the other person is to you. They get the opposite role in the pair. */
export type Their = 'parent' | 'child';

/** An invite you made that nobody has used or cancelled. */
export type Invite = {
  id: string;
  /** What you call them, like "Mom". */
  label: string;
  /** Who they are to you. */
  their: Their;
  expiresAt: string;
  createdAt: string;
};

export const LABEL_MAX = 40;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** Invites that ran out stay in the list this long, so you can make a new code. */
export const KEEP_EXPIRED_DAYS = 30;

/** Your role in the pair is the opposite of theirs. */
export function inviterRole(their: Their): Their {
  return their === 'parent' ? 'child' : 'parent';
}

/** Who they are to you, from the role you took when you made the invite. */
export function theirRole(inviterRole: string): Their {
  return inviterRole === 'parent' ? 'child' : 'parent';
}

/** Who you are most likely inviting: a parent invites a son or daughter, and the other way round. */
export function likelyTheir(yourRole: Their | null): Their | null {
  return yourRole ? inviterRole(yourRole) : null;
}

/** A name for someone: 1 to 40 characters once the spaces at the ends are gone. */
export function cleanLabel(typed: string): string {
  return typed.trim().slice(0, LABEL_MAX);
}

/** "K7QM2XRT" as "K7QM 2XRT", the way people read it out. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)} ${code.slice(4)}`;
}

/** One character at a time, so screen readers spell it out. */
export function spokenCode(code: string): string {
  return code.split('').join(' ');
}

export function isExpired(invite: Pick<Invite, 'expiresAt'>, now = Date.now()): boolean {
  return Date.parse(invite.expiresAt) <= now;
}

/** Whole days left to join, counting part of a day as a day. 0 once it has run out. */
export function daysLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / DAY_MS));
}

/** The line under their name in the list, short enough to sit beside Resend and Cancel. */
export function statusLine(invite: Pick<Invite, 'expiresAt'>, now = Date.now()): string {
  const days = daysLeft(invite.expiresAt, now);
  if (days === 0) return 'Code ran out';
  if (days === 1) return 'Last day';
  return `${days} days left`;
}

/** How long they have, as a sentence. */
export function timeToJoin(invite: Pick<Invite, 'expiresAt'>, now = Date.now()): string {
  const days = daysLeft(invite.expiresAt, now);
  if (days >= 7) return 'The code works for 7 days.';
  if (days === 1) return 'Today is the last day to join.';
  if (days === 0) return 'The code has run out.';
  return `${days} days left to join.`;
}

/** "Works once · expires Sunday, 30 November", in the phone's language. */
export function expiryLine(expiresAt: string, locale?: string): string {
  const day = new Date(expiresAt).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return `Works once · expires ${day}`;
}

/**
 * The text message they get. The code is what counts: a link opened before
 * the app is installed is lost during the App Store install. A link joins it
 * once the website can open the app.
 */
export function inviteMessage(label: string, code: string): string {
  return `Hi ${label}! I would love for us to use Twig together. Get the app and enter this code: ${formatCode(code)}`;
}

/** Open invites first by when they run out, then the ones that ran out, newest first. */
export function sortInvites(list: Invite[], now = Date.now()): Invite[] {
  const open = list.filter((i) => !isExpired(i, now)).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const ran = list.filter((i) => isExpired(i, now)).sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));
  return [...open, ...ran];
}
