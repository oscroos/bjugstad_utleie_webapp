import { prisma } from "@/lib/prisma";

// What each user has been doing lately, for the Brukere tab: when they were last
// active and how active they have been week by week. "Activity" is every login
// plus every entry the user has in the activity log (edits to projects, access
// changes, folders and so on).

/** The chart covers this many weeks back from today. */
export const ACTIVITY_WEEKS = 12;

export type UserActivity = {
  /** Time of the latest login or logged action, ever. Null if there is none. */
  lastAt: string | null;
  /** Events per week, oldest first; the last entry is the most recent seven days. */
  weeks: number[];
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Counts events in rolling seven-day windows that end at `now`. The windows are
 * not calendar weeks, so the result does not depend on time zone or weekday.
 */
export function bucketByWeek(times: number[], now: number, weeks: number = ACTIVITY_WEEKS): number[] {
  const buckets = new Array<number>(weeks).fill(0);
  for (const time of times) {
    const age = now - time;
    if (age < 0) continue;
    const index = weeks - 1 - Math.floor(age / WEEK_MS);
    if (index >= 0) buckets[index] += 1;
  }
  return buckets;
}

/**
 * Activity per user id. Users with nothing recorded are simply missing from the
 * result. A failure gives an empty result, so the user list still loads.
 */
export async function loadUserActivity(now: Date = new Date()): Promise<Record<string, UserActivity>> {
  const since = new Date(now.getTime() - ACTIVITY_WEEKS * WEEK_MS);

  try {
    const [recentLogins, recentActions, lastLogins, lastActions] = await Promise.all([
      prisma.userLoginEvent.findMany({
        where: { loggedAt: { gte: since } },
        select: { userId: true, loggedAt: true },
      }),
      prisma.auditLog.findMany({
        where: { createdAt: { gte: since }, userId: { not: null } },
        select: { userId: true, createdAt: true },
      }),
      prisma.userLoginEvent.groupBy({ by: ["userId"], _max: { loggedAt: true } }),
      prisma.auditLog.groupBy({ by: ["userId"], where: { userId: { not: null } }, _max: { createdAt: true } }),
    ]);

    const recent = new Map<string, number[]>();
    const latest = new Map<string, number>();
    const add = (userId: string | null, at: Date | null, countsInChart: boolean) => {
      if (!userId || !at) return;
      const time = at.getTime();
      if (time > (latest.get(userId) ?? 0)) latest.set(userId, time);
      if (!countsInChart) return;
      const times = recent.get(userId);
      if (times) times.push(time);
      else recent.set(userId, [time]);
    };

    for (const event of recentLogins) add(event.userId, event.loggedAt, true);
    for (const entry of recentActions) add(entry.userId, entry.createdAt, true);
    // The latest event of all time, also when it is older than the chart goes back.
    for (const entry of lastLogins) add(entry.userId, entry._max.loggedAt, false);
    for (const entry of lastActions) add(entry.userId, entry._max.createdAt, false);

    const result: Record<string, UserActivity> = {};
    for (const [userId, time] of latest) {
      result[userId] = {
        lastAt: new Date(time).toISOString(),
        weeks: bucketByWeek(recent.get(userId) ?? [], now.getTime()),
      };
    }
    return result;
  } catch (error) {
    console.error("Failed to load user activity", error);
    return {};
  }
}
