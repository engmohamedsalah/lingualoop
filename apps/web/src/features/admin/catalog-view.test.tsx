// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RelationshipList } from "./catalog-view";

afterEach(cleanup);

describe("RelationshipList", () => {
  it("makes the teacher-to-class-to-student relationship explicit", () => {
    render(<RelationshipList items={[{
      membershipId: "membership-1",
      schoolId: "school-1",
      schoolName: "Morning Academy",
      classId: "class-1",
      className: "Morning Cohort",
      teacherId: "teacher-1",
      teacherName: "Nancy Okafor",
      studentId: "student-1",
      studentName: "Ahmed K.",
      status: "active",
    }]} />);
    expect(screen.getByText("Teacher → Class → Student")).toBeVisible();
    expect(screen.getByText("Nancy Okafor")).toBeVisible();
    expect(screen.getByText("Morning Cohort")).toBeVisible();
    expect(screen.getByText("Ahmed K.")).toBeVisible();
  });
});
