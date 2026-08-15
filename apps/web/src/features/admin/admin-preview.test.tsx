// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AdminPreview } from "./admin-preview";

afterEach(cleanup);

describe("AdminPreview", () => {
  it("shows a persistent read-only banner and no mutation controls", () => {
    render(<AdminPreview preview={{ kind: "student", membershipId: "m1", userId: "u1", userName: "Ahmed K.", schoolId: "s1", schoolName: "Morning Academy", classId: "c1", className: "Morning Cohort", metrics: [{ label: "Assigned learning", value: 7 }] }} returnHref="/admin/users/u1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Read-only preview");
    expect(screen.getByRole("link", { name: "Exit preview" })).toHaveAttribute("href", "/admin/users/u1");
    expect(screen.queryByRole("button", { name: /save|submit|assign|message/i })).not.toBeInTheDocument();
  });
});
