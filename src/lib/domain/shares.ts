export const SHARE_STATUSES = ["active", "expired", "revoked"] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];

export function isShareStatus(value: unknown): value is ShareStatus {
  return typeof value === "string" && (SHARE_STATUSES as readonly string[]).includes(value);
}

type ShareTimes = { expiresAt: Date; revokedAt: Date | null };

/** A share is revoked once revoked, otherwise expired after its expiry time. */
export function shareStatus(share: ShareTimes, now: Date = new Date()): ShareStatus {
  if (share.revokedAt) return "revoked";
  if (share.expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}

const TRANSITIONS: Record<ShareStatus, readonly ShareStatus[]> = {
  active: ["expired", "revoked"],
  expired: [],
  revoked: [],
};

/** Only an active share can change state; expired and revoked are final. */
export function canTransitionShare(from: ShareStatus, to: ShareStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const SHARE_DURATIONS_DAYS = [7, 14, 30, 90] as const;
