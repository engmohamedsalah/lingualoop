// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScopedSessionUser } from "@lingualoop/types";

const mocks = vi.hoisted(() => ({ logout: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/teach",
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@/features/auth/actions", () => ({ logoutAction: mocks.logout }));

import { Shell } from "./shell";

const user: ScopedSessionUser = {
  id: "teacher-1",
  email: "teacher@example.com",
  name: "Nancy Teacher",
  platformRole: null,
  role: "teacher",
  orgId: "org-1",
  classGroupId: "class-1",
  membershipId: "membership-1",
  canTeach: true,
  canLearn: false,
  membershipCount: 1,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Shell", () => {
  it("shows active class context, notifications, account access, and logout", async () => {
    mocks.logout.mockResolvedValue(undefined);
    render(
      <Shell
        user={user}
        classContext={{ schoolName: "Morning Academy", className: "Morning Cohort" }}
        unreadNotificationCount={3}
      >
        <p>Dashboard content</p>
      </Shell>,
    );

    expect(screen.getAllByText("Morning Cohort")).not.toHaveLength(0);
    const classLink = screen.getByText("Current class").closest("a");
    expect(classLink).toHaveAttribute("href", "/choose-class");
    expect(classLink).toHaveTextContent("Morning Academy");
    expect(screen.getByRole("link", { name: /notifications, 3 unread/i })).toHaveAttribute("href", "/notifications");

    const desktopPrimary = screen.getByRole("navigation", { name: "Primary" });
    expect(within(desktopPrimary).getAllByRole("link").map((link) => link.textContent?.trim())).toEqual([
      "Home",
      "Class",
      "Content",
      "Assignments",
      "Insights",
      "Messages",
    ]);

    fireEvent.click(screen.getByRole("button", { name: /open account menu/i }));
    expect(screen.getByRole("menuitem", { name: "Account" })).toHaveAttribute(
      "href",
      "/account",
    );
    expect(screen.getByRole("menuitem", { name: "Change class or role" })).toHaveAttribute("href", "/choose-class");
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    await waitFor(() => expect(mocks.logout).toHaveBeenCalledTimes(1));
    expect(mocks.replace).toHaveBeenCalledWith("/login");
  });

  it("traps focus in mobile navigation and restores it when closed", () => {
    render(
      <Shell
        user={user}
        classContext={{ schoolName: "Morning Academy", className: "Morning Cohort" }}
        unreadNotificationCount={0}
      >
        <p>Dashboard content</p>
      </Shell>,
    );

    const trigger = screen.getByRole("button", { name: "Open menu" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(document.body).toHaveStyle({ overflow: "hidden" });
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const close = within(dialog).getByRole("button", { name: "Close menu" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(within(dialog).getByRole("link", { name: "Messages" })).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
    const mobilePrimary = screen.getByRole("navigation", { name: "Mobile primary" });
    expect(within(mobilePrimary).getAllByRole("link")).toHaveLength(4);
    expect(within(mobilePrimary).getByRole("button", { name: "More navigation" })).toBeVisible();
  });
});
