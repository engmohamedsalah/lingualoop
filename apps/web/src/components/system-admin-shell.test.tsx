// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SystemAdminSessionUser } from "@lingualoop/types";

const mocks = vi.hoisted(() => ({ logout: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@/features/auth/actions", () => ({ logoutAction: mocks.logout }));

import { SystemAdminShell } from "./system-admin-shell";

const user: SystemAdminSessionUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "System Admin",
  platformRole: "system_admin",
  role: null,
  orgId: null,
  classGroupId: null,
  membershipId: null,
  canTeach: false,
  canLearn: false,
  membershipCount: 0,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SystemAdminShell", () => {
  it("shows system-wide navigation without pretending there is a current class", () => {
    render(<SystemAdminShell user={user} unreadNotificationCount={2}><p>Content</p></SystemAdminShell>);
    expect(screen.getAllByText("System Admin").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "Schools" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "People" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Teacher portal")).not.toBeInTheDocument();
    expect(screen.queryByText("Current class")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /notifications, 2 unread/i })).toHaveAttribute("href", "/notifications");
    expect(screen.getByRole("button", { name: "Open account menu" })).toBeVisible();
  });

  it("provides account access and logout", async () => {
    mocks.logout.mockResolvedValue(undefined);
    render(<SystemAdminShell user={user} unreadNotificationCount={0}><p>Content</p></SystemAdminShell>);
    fireEvent.click(screen.getByRole("button", { name: "Open account menu" }));
    expect(screen.getByRole("menuitem", { name: "Account" })).toHaveAttribute("href", "/account");
    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
    expect(mocks.replace).toHaveBeenCalledWith("/login");
  });
});
