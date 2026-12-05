import { describe, expect, it } from "vitest";
import { ENDING_SOON_DAYS, formatDayCount, getAgreementTiming } from "@/lib/agreement-status";

const now = new Date("2026-12-05T12:00:00Z");
const daysFromNow = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

describe("where a rental agreement is in its life", () => {
  it("is active while it runs, with the share of the period that has passed", () => {
    const timing = getAgreementTiming(daysFromNow(-100), daysFromNow(100), now);

    expect(timing.status).toBe("ACTIVE");
    expect(timing.daysLeft).toBe(100);
    expect(timing.progress).toBeCloseTo(0.5);
  });

  it("is active without an end date, with nothing to count down", () => {
    expect(getAgreementTiming(daysFromNow(-10), null, now)).toEqual({
      status: "ACTIVE",
      daysLeft: null,
      daysUntilStart: null,
      daysSinceEnd: null,
      progress: null,
    });
  });

  it("is ending soon inside the last 30 days, and not a day earlier", () => {
    expect(getAgreementTiming(daysFromNow(-200), daysFromNow(ENDING_SOON_DAYS), now).status).toBe("ENDING");
    expect(getAgreementTiming(daysFromNow(-200), daysFromNow(ENDING_SOON_DAYS + 1), now).status).toBe("ACTIVE");
    expect(getAgreementTiming(daysFromNow(-200), daysFromNow(0.2), now)).toMatchObject({ status: "ENDING", daysLeft: 1 });
  });

  it("has not started when the start date is ahead", () => {
    expect(getAgreementTiming(daysFromNow(12), daysFromNow(300), now)).toMatchObject({
      status: "UPCOMING",
      daysUntilStart: 12,
      progress: 0,
    });
  });

  it("is ended once the end date has passed", () => {
    expect(getAgreementTiming(daysFromNow(-200), daysFromNow(-30), now)).toMatchObject({
      status: "ENDED",
      daysSinceEnd: 30,
      daysLeft: null,
      progress: 1,
    });
  });

  it("treats missing or unreadable dates as not set", () => {
    expect(getAgreementTiming(null, undefined, now).status).toBe("ACTIVE");
    expect(getAgreementTiming("ikke en dato", "heller ikke", now)).toMatchObject({ status: "ACTIVE", daysLeft: null });
  });

  it("writes lengths of time briefly", () => {
    expect(formatDayCount(0)).toBe("0 d");
    expect(formatDayCount(59)).toBe("59 d");
    expect(formatDayCount(152)).toBe("5 mnd");
    expect(formatDayCount(1100)).toBe("3 år");
  });
});
