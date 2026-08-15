// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ submitPracticeAction: vi.fn() }));
vi.mock("./actions", () => ({ submitPracticeAction: mocks.submitPracticeAction }));

import { PracticePlayer } from "./player";

const prompt = {
  cardId: "card-1",
  mode: "flashcard" as const,
  aspect: "Vocabulary" as const,
  skill: "Reading" as const,
  cefrLevel: "A1",
  front: "hello",
  back: "a greeting",
};

describe("PracticePlayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.submitPracticeAction.mockResolvedValue({ ok: true, message: "Scheduled in 3 days." });
  });
  afterEach(cleanup);

  it("reveals the answer and supports keyboard ratings", async () => {
    render(<PracticePlayer prompt={prompt} />);
    expect(screen.queryByText("a greeting")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(screen.getByText("a greeting")).toBeVisible();
    fireEvent.keyDown(document, { key: "3" });
    await waitFor(() => expect(mocks.submitPracticeAction).toHaveBeenCalled());
    expect(await screen.findByRole("status")).toHaveTextContent("Scheduled in 3 days");
  });

  it("recovers after a rejected submission", async () => {
    mocks.submitPracticeAction.mockRejectedValueOnce(new Error("network"));
    render(<PracticePlayer prompt={prompt} />);
    fireEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    fireEvent.click(screen.getByRole("button", { name: /Good/i }));
    expect(await screen.findByText(/could not save/i)).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: /Good/i })).toBeEnabled());
  });
});
