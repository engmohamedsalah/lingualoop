// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { RosterPage, RosterQuery } from "@lingualoop/types";
import { Roster } from "./roster";

afterEach(cleanup);

const query: RosterQuery = {
  search: "Ahmed",
  status: "active",
  visibility: "all",
  sort: "name",
  cursor: null,
  pageSize: 25,
};

const page: RosterPage = {
  rows: [
    {
      membershipId: "membership-1",
      learnerId: "learner-1",
      name: "Ahmed K.",
      email: "ahmed@example.com",
      membershipStatus: "active",
      joinedAt: "2026-08-01T00:00:00.000Z",
      progressVisible: true,
      summary: { level: "B1", lastActiveAt: "2026-08-10T00:00:00.000Z" },
    },
  ],
  nextCursor: "membership-1",
};

describe("Roster", () => {
  it("explains membership, exposes URL-addressable filters, and links to student detail", () => {
    render(<Roster classGroupId="class-1" className="Morning Cohort" page={page} query={query} />);

    expect(screen.getByText(/learners who currently belong to Morning Cohort/i)).toBeVisible();
    expect(screen.getByRole("searchbox", { name: "Search students" })).toHaveValue("Ahmed");
    expect(screen.getByRole("combobox", { name: "Membership status" })).toHaveValue("active");
    expect(screen.getAllByRole("link", { name: /Ahmed K\./i })[0]).toHaveAttribute("href", "/teach/students/learner-1");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      expect.stringContaining("cursor=membership-1"),
    );
  });

  it("renders a clear empty state", () => {
    render(<Roster classGroupId="class-1" className="Morning Cohort" page={{ rows: [], nextCursor: null }} query={{ ...query, search: "Nobody" }} />);
    expect(screen.getByText(/No students match these filters/i)).toBeVisible();
  });
});
