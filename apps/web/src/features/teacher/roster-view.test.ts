import { describe, expect, it } from "vitest";
import { toRosterView } from "./roster-view";

describe("toRosterView", () => {
  it("hides progress when teacher visibility is disabled", () => {
    const view = toRosterView({
      id: "u1",
      name: "Learner",
      email: "learner@example.com",
      teacherVisibility: false,
      cefrOverrides: [{ skill: "Reading", level: "B2" }],
    });

    expect(view.progressVisible).toBe(false);
    expect(view.cefrOverrides).toEqual([]);
  });

  it("includes progress when teacher visibility is enabled", () => {
    const view = toRosterView({
      id: "u1",
      name: "Learner",
      email: "learner@example.com",
      teacherVisibility: true,
      cefrOverrides: [{ skill: "Reading", level: "B2" }],
    });

    expect(view.progressVisible).toBe(true);
    expect(view.cefrOverrides).toEqual([{ skill: "Reading", level: "B2" }]);
  });
});
