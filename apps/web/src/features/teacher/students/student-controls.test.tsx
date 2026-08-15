// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  addNote: vi.fn(),
  setLevel: vi.fn(),
  resetLevel: vi.fn(),
  changeStatus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("./actions", () => ({
  addTeacherNoteAction: mocks.addNote,
  setLearnerLevelAction: mocks.setLevel,
  resetLearnerLevelAction: mocks.resetLevel,
  changeMembershipStatusAction: mocks.changeStatus,
}));

import { StudentControls } from "./student-controls";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.addNote.mockResolvedValue({ ok: true, message: "Private note added." });
  mocks.setLevel.mockResolvedValue({ ok: true, message: "Reading level set to B2." });
  mocks.changeStatus.mockResolvedValue({ ok: true, message: "Class access changed to removed." });
});

afterEach(cleanup);

describe("StudentControls", () => {
  it("adds a private note and reports success", async () => {
    render(<StudentControls learnerId="learner-1" initialStatus="active" progressVisible overrides={[]} />);
    fireEvent.change(screen.getByLabelText("Private teacher note"), { target: { value: "Practice pronunciation" } });
    fireEvent.click(screen.getByRole("button", { name: "Add private note" }));

    await waitFor(() => expect(mocks.addNote).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status")).toHaveTextContent("Private note added");
  });

  it("shows a committed level immediately without waiting for a route refresh", async () => {
    render(<StudentControls learnerId="learner-1" initialStatus="active" progressVisible overrides={[]} />);
    fireEvent.change(screen.getByLabelText("CEFR level"), { target: { value: "B2" } });
    fireEvent.click(screen.getByRole("button", { name: "Set level" }));

    expect(await screen.findByRole("listitem")).toHaveTextContent(
      "Reading · B2 · teacher-set",
    );
    expect(screen.getByRole("button", { name: "Set level" })).toBeEnabled();
  });

  it("requires a removal reason and confirms the destructive change", async () => {
    render(<StudentControls learnerId="learner-1" initialStatus="active" progressVisible overrides={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove access" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/reason/i);

    fireEvent.change(screen.getByLabelText("Reason for access change"), { target: { value: "Moved to another class" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove access" }));
    const dialog = screen.getByRole("dialog", { name: "Remove class access?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove access" }));

    await waitFor(() => expect(mocks.changeStatus).toHaveBeenCalledTimes(1));
    const formData = mocks.changeStatus.mock.calls[0]?.[0] as FormData;
    expect(formData.get("reason")).toBe("Moved to another class");
  });

  it("does not expose level controls when progress is hidden", () => {
    render(<StudentControls learnerId="learner-1" initialStatus="active" progressVisible={false} overrides={[]} />);
    expect(screen.queryByRole("heading", { name: "Teacher-set level" })).not.toBeInTheDocument();
    expect(screen.getByText(/learner controls educational progress visibility/i)).toBeVisible();
  });
});
