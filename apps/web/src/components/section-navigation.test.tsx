// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionNavigation, type SectionNavigationItem } from "./section-navigation";

const items: SectionNavigationItem[] = [
  { href: "/teach/lessons", label: "Lessons" },
  { href: "/teach/tests", label: "Tests" },
  { href: "/teach/items", label: "Items" },
];

describe("SectionNavigation", () => {
  it("labels the local section and marks a nested route active", () => {
    render(<SectionNavigation label="Content" pathname="/teach/tests/test-1/edit" items={items} />);

    expect(screen.getByRole("navigation", { name: "Content" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Tests" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Lessons" })).not.toHaveAttribute("aria-current");
  });
});
