// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LearnerClassSummary } from "./learner-class-summary";

afterEach(cleanup);

const activeClass = {
  name: "Morning Cohort",
  schoolName: "Nile Language School",
  teacherName: "Ms. Salma",
  termLabel: "Autumn 2026",
};

describe("LearnerClassSummary", () => {
  it("makes the active class and its next actions obvious", () => {
    render(<LearnerClassSummary activeClass={activeClass} request={null} cancelAction={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Morning Cohort" })).toBeVisible();
    expect(screen.getByText("Nile Language School")).toBeVisible();
    expect(screen.getByText("Ms. Salma")).toBeVisible();
    expect(screen.getByText("Autumn 2026")).toBeVisible();
    expect(screen.getByText("Learner")).toBeVisible();
    expect(screen.getByText("Active")).toBeVisible();
    expect(screen.getByRole("link", { name: "Message teacher" })).toHaveAttribute("href", "/app/messages");
    expect(screen.getByRole("link", { name: "View lessons" })).toHaveAttribute("href", "/app/lessons");
    expect(screen.getByRole("link", { name: "Join or request another class" })).toHaveAttribute("href", "/join");
  });

  it("explains that a pending request does not replace the active class", () => {
    render(
      <LearnerClassSummary
        activeClass={activeClass}
        request={{
          id: "request-1",
          className: "Evening Cohort",
          schoolName: "Nile Language School",
          teacherName: "Mr. Omar",
          status: "pending",
        }}
        cancelAction={vi.fn()}
      />,
    );

    expect(screen.getByText(/Morning Cohort stays active while the teacher reviews/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel request" })).toBeEnabled();
  });

  it.each([
    ["rejected", /was not approved/i, "Try another class code"],
    ["cancelled", /You cancelled this request/i, "Request a class"],
    ["approved", /Your request was approved/i, "Choose this class"],
  ] as const)("presents a recoverable %s request", (status, explanation, actionName) => {
    render(
      <LearnerClassSummary
        activeClass={null}
        request={{
          id: "request-1",
          className: "Evening Cohort",
          schoolName: "Nile Language School",
          teacherName: "Mr. Omar",
          status,
        }}
        cancelAction={vi.fn()}
      />,
    );

    expect(screen.getByText(explanation)).toBeVisible();
    expect(screen.getByRole("link", { name: actionName })).toBeVisible();
  });

  it("gives a learner without a class a clear starting action", () => {
    render(<LearnerClassSummary activeClass={null} request={null} cancelAction={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "You are not in a class yet" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Join or request a class" })).toHaveAttribute("href", "/join");
  });
});
