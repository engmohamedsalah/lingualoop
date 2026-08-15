import { describe, expect, it } from "vitest";
import type { PracticeRating, ScheduleState } from "@lingualoop/types";
import { scheduleNext } from "./scheduler";

const now = new Date("2026-08-15T00:00:00.000Z");
const initial: ScheduleState = {
  dueAt: now.toISOString(),
  intervalDays: 0,
  easeFactor: 2.5,
  repetition: 0,
  lapseCount: 0,
};

describe("scheduleNext", () => {
  it.each([
    ["again", 0, 1],
    ["hard", 1, 0],
    ["good", 3, 0],
    ["easy", 5, 0],
  ] as const)("schedules first %s rating deterministically", (rating, intervalDays, lapseCount) => {
    expect(scheduleNext(initial, rating, now)).toMatchObject({ intervalDays, lapseCount });
  });

  it("is deterministic and clamps ease across repeated lapses and easy reviews", () => {
    let low = initial;
    for (let index = 0; index < 20; index += 1) low = scheduleNext(low, "again", now);
    expect(low.easeFactor).toBe(1.3);
    let high = initial;
    for (let index = 0; index < 20; index += 1) high = scheduleNext(high, "easy", now);
    expect(high.easeFactor).toBe(3);
  });

  it.each<PracticeRating>(["again", "hard", "good", "easy"])("stores a UTC due instant for %s", (rating) => {
    expect(scheduleNext(initial, rating, now).dueAt).toMatch(/Z$/);
  });
});
