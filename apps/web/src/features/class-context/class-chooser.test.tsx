// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ClassMembershipSummary } from "@lingualoop/types";
import { ClassChooser } from "./class-chooser";

afterEach(cleanup);

const memberships: ClassMembershipSummary[] = [
  {
    membershipId: "m1",
    organizationId: "school-1",
    organizationName: "Morning Academy",
    classGroupId: "class-1",
    className: "Morning Cohort",
    role: "learner",
    status: "active",
  },
  {
    membershipId: "m2",
    organizationId: "school-1",
    organizationName: "Morning Academy",
    classGroupId: "class-2",
    className: "Teacher Lab",
    role: "teacher",
    status: "active",
  },
  {
    membershipId: "m3",
    organizationId: "school-2",
    organizationName: "Evening School",
    classGroupId: "class-3",
    className: "Evening Teachers",
    role: "teacher",
    status: "active",
  },
];

describe("ClassChooser", () => {
  it("groups memberships by school and describes the class action in plain language", () => {
    render(<ClassChooser userName="Amina" memberships={memberships} />);

    expect(screen.getByRole("heading", { name: "Choose a class" })).toBeVisible();
    expect(screen.getAllByRole("heading", { name: "Morning Academy" })).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Evening School" })).toBeVisible();
    expect(within(screen.getByText("Morning Cohort").closest("article")!).getByRole("button", { name: "Continue learning" })).toBeVisible();
    expect(within(screen.getByText("Teacher Lab").closest("article")!).getByRole("button", { name: "Manage class" })).toBeVisible();
    expect(within(screen.getByText("Evening Teachers").closest("article")!).getByRole("button", { name: "Manage class" })).toBeVisible();
  });

  it("shows a safe class-access error", () => {
    render(<ClassChooser userName="Amina" memberships={memberships} error />);
    expect(screen.getByRole("alert")).toHaveTextContent("That class is no longer available");
  });

  it("offers System administration separately from class memberships", () => {
    render(
      <ClassChooser
        userName="Platform Admin"
        platformRole="system_admin"
        memberships={memberships.slice(0, 1)}
      />,
    );

    expect(screen.getByRole("link", { name: "Open System administration" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });
});
