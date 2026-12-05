import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findLogins: vi.fn(),
  groupLogins: vi.fn(),
  findActions: vi.fn(),
  groupActions: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    userLoginEvent: { findMany: mocks.findLogins, groupBy: mocks.groupLogins },
    auditLog: { findMany: mocks.findActions, groupBy: mocks.groupActions },
  },
}));

import { initialsOf } from "@/lib/formatters";
import { ACTIVITY_WEEKS, bucketByWeek, loadUserActivity } from "@/lib/user-activity";

const now = new Date("2026-12-05T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("activity per week", () => {
  it("puts events in rolling seven-day windows, newest last", () => {
    const weeks = bucketByWeek(
      [daysAgo(0), daysAgo(6.9), daysAgo(7.1), daysAgo(20), daysAgo(83.9)].map((date) => date.getTime()),
      now.getTime(),
    );

    expect(weeks).toHaveLength(ACTIVITY_WEEKS);
    expect(weeks[11]).toBe(2); // today and almost a week ago
    expect(weeks[10]).toBe(1); // just over a week ago
    expect(weeks[9]).toBe(1); // 20 days ago
    expect(weeks[0]).toBe(1); // just inside the oldest week
    expect(weeks.reduce((sum, value) => sum + value, 0)).toBe(5);
  });

  it("leaves out events older than the chart and events in the future", () => {
    const weeks = bucketByWeek([daysAgo(84.1).getTime(), daysAgo(-1).getTime()], now.getTime());
    expect(weeks.every((value) => value === 0)).toBe(true);
  });
});

describe("activity per user", () => {
  it("combines logins and logged actions, and keeps the latest event of all time", async () => {
    mocks.findLogins.mockResolvedValue([
      { userId: "u1", loggedAt: daysAgo(1) },
      { userId: "u1", loggedAt: daysAgo(10) },
    ]);
    mocks.findActions.mockResolvedValue([{ userId: "u1", createdAt: daysAgo(2) }]);
    mocks.groupLogins.mockResolvedValue([
      { userId: "u1", _max: { loggedAt: daysAgo(1) } },
      { userId: "u2", _max: { loggedAt: daysAgo(200) } },
    ]);
    mocks.groupActions.mockResolvedValue([{ userId: "u1", _max: { createdAt: daysAgo(2) } }]);

    const activity = await loadUserActivity(now);

    expect(activity.u1.lastAt).toBe(daysAgo(1).toISOString());
    expect(activity.u1.weeks[11]).toBe(2);
    expect(activity.u1.weeks[10]).toBe(1);
    // Last seen long before the chart starts: a date, and an empty chart.
    expect(activity.u2.lastAt).toBe(daysAgo(200).toISOString());
    expect(activity.u2.weeks.every((value) => value === 0)).toBe(true);
    // Never active: not in the result at all.
    expect(activity.u3).toBeUndefined();
  });

  it("gives an empty result instead of failing the page", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findLogins.mockRejectedValue(new Error("database unreachable"));
    mocks.findActions.mockResolvedValue([]);
    mocks.groupLogins.mockResolvedValue([]);
    mocks.groupActions.mockResolvedValue([]);

    expect(await loadUserActivity(now)).toEqual({});
    consoleError.mockRestore();
  });
});

describe("initials for the profile circle", () => {
  it("uses the first and the last name", () => {
    expect(initialsOf("Kari Nordmann")).toBe("KN");
    expect(initialsOf("Ola Petter Hansen")).toBe("OH");
    expect(initialsOf("åse ødegård")).toBe("ÅØ");
  });

  it("skips tags and handles short or missing names", () => {
    expect(initialsOf("[TEST] Kari Prosjektleder")).toBe("KP");
    expect(initialsOf("Madonna")).toBe("MA");
    expect(initialsOf("  ")).toBe("?");
    expect(initialsOf(null)).toBe("?");
  });
});
