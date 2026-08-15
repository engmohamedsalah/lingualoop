// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  add: vi.fn(),
  resolve: vi.fn(),
  revoke: vi.fn(),
  rotate: vi.fn(),
  create: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }) }));
vi.mock("./actions", () => ({
  addOrInviteLearnerAction: mocks.add,
  createClassAction: mocks.create,
  resolveJoinRequestAction: mocks.resolve,
  revokeInviteAction: mocks.revoke,
  rotateClassCodeAction: mocks.rotate,
}));

import { ClassManagement } from "./class-management";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.add.mockResolvedValue({
    ok: true,
    message: "Student access is ready. Share the class access link.",
    copyValue: "http://localhost:3000/invite/token",
  });
  mocks.resolve.mockResolvedValue({ ok: true, message: "Student approved and added to the class." });
  mocks.revoke.mockResolvedValue({ ok: true, message: "Invitation revoked.", revokedInviteId: "invite-1" });
  mocks.rotate.mockResolvedValue({ ok: true, message: "Class code changed.", copyValue: "NEWCODE24" });
});

afterEach(cleanup);

function renderManagement() {
  render(
    <ClassManagement
      classGroupId="class-1"
      currentCodeHint="...NING"
      requests={[{
        id: "request-1",
        learnerName: "Ahmed Ali",
        learnerEmail: "ahmed@example.com",
        message: "Please add me",
        requestedAt: "Aug 15, 2026",
      }]}
      invites={[{
        id: "invite-1",
        email: "new@example.com",
        createdAt: "Aug 15, 2026",
        expiresAt: "Aug 22, 2026",
        status: "active",
      }]}
    />,
  );
}

describe("ClassManagement", () => {
  it("organizes requests, invitations, and settings without duplicating the roster", () => {
    renderManagement();

    expect(screen.getByRole("navigation", { name: "Class management" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Join requests" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Invitations" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Class settings" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Students" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open student roster" })).toHaveAttribute("href", "/teach/students");
  });

  it("approves a request and prepares a neutral class access link", async () => {
    renderManagement();

    fireEvent.click(screen.getByRole("button", { name: "Approve Ahmed Ali" }));
    await waitFor(() => expect(mocks.resolve).toHaveBeenCalledOnce());
    expect((mocks.resolve.mock.calls[0]?.[0] as FormData).get("decision")).toBe("approve");
    await waitFor(() => expect(screen.getByRole("button", { name: "Add student" })).toBeEnabled());

    fireEvent.change(screen.getByLabelText("Student email"), { target: { value: "person@another-school.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Add student" }));
    await waitFor(() => expect(mocks.add).toHaveBeenCalledOnce());
    expect(screen.getByRole("status")).toHaveTextContent("Student access is ready");
    expect(screen.getByLabelText("Class access link")).toHaveValue("http://localhost:3000/invite/token");
    expect(screen.queryByText(/existing account|new learner/i)).not.toBeInTheDocument();
  });

  it("can resend and revoke an invitation", async () => {
    renderManagement();
    const row = screen.getByRole("listitem", { name: /Invitation for new@example.com/i });

    fireEvent.click(within(row).getByRole("button", { name: "Resend invitation" }));
    await waitFor(() => expect(mocks.add).toHaveBeenCalledOnce());
    expect((mocks.add.mock.calls[0]?.[0] as FormData).get("email")).toBe("new@example.com");
    await waitFor(() => expect(within(row).getByRole("button", { name: "Revoke invitation" })).toBeEnabled());

    fireEvent.click(within(row).getByRole("button", { name: "Revoke invitation" }));
    await waitFor(() => expect(mocks.revoke).toHaveBeenCalledOnce());
  });

  it("confirms before changing the class code", async () => {
    renderManagement();
    fireEvent.change(screen.getByLabelText("New class code"), { target: { value: "NEWCODE24" } });
    fireEvent.click(screen.getByRole("button", { name: "Change class code" }));

    expect(mocks.rotate).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Change class code?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Change code" }));
    await waitFor(() => expect(mocks.rotate).toHaveBeenCalledOnce());
  });

  it("shows a recoverable error when an action rejects", async () => {
    mocks.add.mockRejectedValueOnce(new Error("network"));
    renderManagement();
    fireEvent.change(screen.getByLabelText("Student email"), { target: { value: "student@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Add student" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be completed/i);
    expect(screen.getByLabelText("Student email")).toHaveValue("student@example.com");
  });
});
