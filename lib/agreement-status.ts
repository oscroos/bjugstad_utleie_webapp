// Where a rental agreement is in its life, worked out from its dates. Used by
// the Avtaler table for status pills, the "remaining" bar and the key figures.

export type AgreementStatus = "ACTIVE" | "ENDING" | "UPCOMING" | "ENDED";

/** An active agreement counts as "ending soon" this many days before its end date. */
export const ENDING_SOON_DAYS = 30;

export type AgreementTiming = {
  status: AgreementStatus;
  /** Whole days until the end date. Null without an end date, and for ended agreements. */
  daysLeft: number | null;
  /** Whole days until the start date, for agreements that have not started. */
  daysUntilStart: number | null;
  /** Whole days since the end date, for ended agreements. */
  daysSinceEnd: number | null;
  /** Share of the period that has passed, 0 to 1. Null when the agreement has no end date. */
  progress: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function getAgreementTiming(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined,
  now: Date = new Date(),
): AgreementTiming {
  const start = toTime(startDate);
  const end = toTime(endDate);
  const today = now.getTime();

  if (end !== null && end < today) {
    return {
      status: "ENDED",
      daysLeft: null,
      daysUntilStart: null,
      daysSinceEnd: Math.floor((today - end) / DAY_MS),
      progress: 1,
    };
  }

  if (start !== null && start > today) {
    return {
      status: "UPCOMING",
      daysLeft: end === null ? null : Math.ceil((end - today) / DAY_MS),
      daysUntilStart: Math.ceil((start - today) / DAY_MS),
      daysSinceEnd: null,
      progress: end === null ? null : 0,
    };
  }

  const daysLeft = end === null ? null : Math.ceil((end - today) / DAY_MS);
  return {
    status: daysLeft !== null && daysLeft <= ENDING_SOON_DAYS ? "ENDING" : "ACTIVE",
    daysLeft,
    daysUntilStart: null,
    daysSinceEnd: null,
    progress:
      start !== null && end !== null && end > start ? Math.min(1, Math.max(0, (today - start) / (end - start))) : null,
  };
}

/** Whole days the agreement has run: from its start until now, or until its end if it has ended. */
export function getAgreementDurationDays(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined,
  now: Date = new Date(),
): number | null {
  const start = toTime(startDate);
  const end = toTime(endDate);
  const today = now.getTime();
  const until = end !== null && end < today ? end : today;
  return start !== null && start <= until ? Math.floor((until - start) / DAY_MS) : null;
}

/** "12 d", "5 mnd", "2 år": a short length of time for tight table cells. */
export function formatDayCount(days: number): string {
  if (days < 60) return `${days} d`;
  if (days < 730) return `${Math.round(days / 30.44)} mnd`;
  return `${Math.round(days / 365.25)} år`;
}

function toTime(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(time) ? null : time;
}
