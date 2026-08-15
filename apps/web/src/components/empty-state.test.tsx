// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

afterEach(cleanup);

describe("EmptyState", () => {
  it("explains the empty state and offers a recovery action", () => {
    render(<EmptyState title="No lessons yet" description="Create the first lesson for this class." href="/teach/lessons/new" actionLabel="Create lesson" />);
    expect(screen.getByRole("heading", { name: "No lessons yet" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Create lesson" })).toHaveAttribute("href", "/teach/lessons/new");
  });
});
