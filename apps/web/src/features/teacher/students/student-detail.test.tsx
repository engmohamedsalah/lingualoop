// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StudentDetailView } from "@lingualoop/types";

vi.mock("./student-controls", () => ({ StudentControls: () => <div>Student controls</div> }));

import { StudentDetail } from "./student-detail";

afterEach(cleanup);

const student: StudentDetailView = {
  membershipId: "membership-1",
  learnerId: "learner-1",
  name: "Ahmed K.",
  email: "ahmed@example.com",
  membershipStatus: "active",
  joinedAt: "2026-08-01T00:00:00.000Z",
  progressVisible: false,
  evidence: null,
  notes: [{ id: "note-1", body: "Practice pronunciation", authorName: "Nancy", createdAt: "2026-08-12T00:00:00.000Z" }],
  history: [{ id: "event-1", kind: "membership_suspended", reason: "Travel", actorName: "Nancy", createdAt: "2026-08-11T00:00:00.000Z" }],
};

describe("StudentDetail", () => {
  it("explains hidden progress without rendering educational evidence", () => {
    render(<StudentDetail student={student} />);
    expect(screen.getByRole("heading", { name: "Ahmed K." })).toBeVisible();
    expect(screen.getByText(/chosen not to share educational progress/i)).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Recent assessments" })).not.toBeInTheDocument();
    expect(screen.getByText("Practice pronunciation")).toBeVisible();
    expect(screen.getByText(/Membership suspended/i)).toBeVisible();
  });
});
