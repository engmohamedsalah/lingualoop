import type { PracticeRating, ScheduleState } from "@lingualoop/types";

const DAY_MS = 86_400_000;
const AGAIN_DELAY_MS = 10 * 60_000;
const MAX_INTERVAL_DAYS = 3_650;

export function scheduleNext(state: ScheduleState, rating: PracticeRating, now: Date): ScheduleState {
  let intervalDays = state.intervalDays;
  let repetition = state.repetition;
  let lapseCount = state.lapseCount;
  let easeFactor = state.easeFactor;
  let dueAt: Date;

  if (rating === "again") {
    intervalDays = 0;
    repetition = 0;
    lapseCount += 1;
    easeFactor -= 0.2;
    dueAt = new Date(now.getTime() + AGAIN_DELAY_MS);
  } else {
    repetition += 1;
    if (rating === "hard") {
      intervalDays = state.intervalDays === 0 ? 1 : Math.max(1, Math.round(state.intervalDays * 1.2));
      easeFactor -= 0.15;
    } else if (rating === "good") {
      intervalDays = state.repetition === 0 ? 3 : Math.max(1, Math.round(state.intervalDays * state.easeFactor));
    } else {
      intervalDays = state.repetition === 0 ? 5 : Math.max(1, Math.round(state.intervalDays * (state.easeFactor + 0.3)));
      easeFactor += 0.15;
    }
    intervalDays = Math.min(MAX_INTERVAL_DAYS, intervalDays);
    dueAt = new Date(now.getTime() + intervalDays * DAY_MS);
  }

  return {
    dueAt: dueAt.toISOString(),
    intervalDays,
    easeFactor: Math.min(3, Math.max(1.3, Number(easeFactor.toFixed(2)))),
    repetition,
    lapseCount,
  };
}
