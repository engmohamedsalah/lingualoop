// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NextActionCard } from "./next-action-card";

afterEach(cleanup);

describe("NextActionCard", () => {
  it("presents one primary next action", () => {
    render(<NextActionCard eyebrow="Next up" title="Continue Greetings" description="Pick up where you stopped." href="/app/lessons/lesson-1" actionLabel="Continue learning" />);
    expect(screen.getByRole("heading", { name: "Continue Greetings" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Continue learning" })).toHaveAttribute("href", "/app/lessons/lesson-1");
  });
});
