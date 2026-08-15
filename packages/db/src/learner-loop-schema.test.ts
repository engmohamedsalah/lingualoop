import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

function model(name: string) {
  return Prisma.dmmf.datamodel.models.find((candidate) => candidate.name === name);
}

describe("learner loop schema", () => {
  it("stores onboarding, scheduling, practice evidence, media, and celebrations", () => {
    for (const name of [
      "UserPreference",
      "PlacementAttempt",
      "ReviewCard",
      "PracticeAttempt",
      "LearningEvent",
      "MediaAsset",
      "CelebrationEvent",
    ]) {
      expect(model(name), `${name} model`).toBeDefined();
    }
    const reviewFields = model("ReviewCard")?.fields.map((field) => field.name) ?? [];
    expect(reviewFields).toEqual(expect.arrayContaining([
      "learningItemId",
      "dueAt",
      "intervalDays",
      "easeFactor",
      "repetition",
      "lapseCount",
    ]));
  });
});
