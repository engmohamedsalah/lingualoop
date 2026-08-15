// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ClassMemberships } from "./class-memberships";

afterEach(cleanup);

describe("ClassMemberships", () => {
  it("lists every class and role and identifies the current one", () => {
    render(
      <ClassMemberships
        activeMembershipId="membership-1"
        memberships={[
          { id: "membership-1", className: "Morning Cohort", schoolName: "Nile School", role: "learner" },
          { id: "membership-2", className: "Evening Cohort", schoolName: "Delta School", role: "teacher" },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { name: "My classes and roles" })).toBeVisible();
    expect(screen.getByText("Morning Cohort")).toBeVisible();
    expect(screen.getByText("Delta School")).toBeVisible();
    expect(screen.getByText("Learner")).toBeVisible();
    expect(screen.getByText("Teacher")).toBeVisible();
    expect(screen.getByText("Current class")).toBeVisible();
    expect(screen.getByRole("link", { name: "Change class or role" })).toHaveAttribute("href", "/choose-class");
  });

  it("explains how to join when no memberships exist", () => {
    render(<ClassMemberships activeMembershipId={null} memberships={[]} />);

    expect(screen.getByText(/You do not have class access yet/i)).toBeVisible();
    expect(screen.getByRole("link", { name: "Join a class" })).toHaveAttribute("href", "/join");
  });
});
