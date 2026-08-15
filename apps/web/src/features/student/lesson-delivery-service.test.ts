import { describe, expect, it, vi } from "vitest";
import { completeLessonDelivery } from "./lesson-delivery-service";

describe("completeLessonDelivery", () => {
  it("marks only the learner's active delivery complete and is idempotent", async () => {
    const repository = { completeOwned: vi.fn().mockResolvedValue("completed" as const) };
    await expect(completeLessonDelivery(repository, {
      learnerId: "learner-1",
      deliveryId: "delivery-1",
      now: new Date("2026-08-14T12:00:00.000Z"),
    })).resolves.toEqual({ ok: true, replayed: true });
    expect(repository.completeOwned).toHaveBeenCalledWith(expect.objectContaining({ learnerId: "learner-1" }));
  });

  it("does not reveal a foreign or cancelled delivery", async () => {
    const repository = { completeOwned: vi.fn().mockResolvedValue("not_found" as const) };
    await expect(completeLessonDelivery(repository, {
      learnerId: "learner-1",
      deliveryId: "foreign",
      now: new Date(),
    })).resolves.toEqual({ ok: false, code: "not_found" });
  });
});
