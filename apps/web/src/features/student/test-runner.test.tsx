// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LearnerQuestionDto } from "@lingualoop/types";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  startTestAttemptAction: vi.fn(),
  submitTestAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/features/student/actions", () => ({
  startTestAttemptAction: mocks.startTestAttemptAction,
  submitTestAction: mocks.submitTestAction,
}));

import { TestRunner } from "./test-runner";

const questions: LearnerQuestionDto[] = [
  {
    id: "question-1",
    type: "mcq",
    prompt: "Choose a payment method",
    passage: "",
    skill: "Reading",
    cefrLevel: "B1",
    points: 2,
    options: ["cash", "card"],
  },
];

const testDetails = {
  id: "test-1",
  title: "Payments",
  instructions: "Choose carefully.",
  timeLimitMin: 1,
};

function readyAttempt(expiresAt: string | null) {
  return {
    ok: true as const,
    attemptId: "attempt-1",
    attemptNumber: 1,
    expiresAt,
    attemptsRemaining: 0,
  };
}

describe("TestRunner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-14T12:00:00.000Z"));
    vi.clearAllMocks();
    mocks.submitTestAction.mockResolvedValue({
      ok: true,
      status: "completed",
      score: 2,
      maxScore: 2,
      manualCount: 0,
      perSkill: { Reading: { correct: 2, total: 2 } },
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keeps questions disabled until starting an attempt succeeds", async () => {
    let resolveStart: (value: ReturnType<typeof readyAttempt>) => void = () => undefined;
    mocks.startTestAttemptAction.mockReturnValue(
      new Promise((resolve) => {
        resolveStart = resolve;
      }),
    );

    render(<TestRunner test={testDetails} questions={questions} />);

    expect(screen.getByRole("radio", { name: /card/i })).toBeDisabled();
    await act(async () => resolveStart(readyAttempt("2026-08-14T12:01:00.000Z")));
    expect(screen.getByRole("radio", { name: /card/i })).toBeEnabled();
  });

  it("shows a stable error and retries if starting the attempt rejects", async () => {
    mocks.startTestAttemptAction
      .mockRejectedValueOnce(new Error("network failure"))
      .mockResolvedValueOnce(readyAttempt("2026-08-14T12:01:00.000Z"));

    render(<TestRunner test={testDetails} questions={questions} />);
    await act(async () => undefined);

    expect(screen.getByRole("alert")).toHaveTextContent("couldn't start");
    expect(screen.getByRole("radio", { name: /card/i })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await act(async () => undefined);
    expect(mocks.startTestAttemptAction).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("radio", { name: /card/i })).toBeEnabled();
  });

  it("renders a countdown from the server-owned expiry", async () => {
    mocks.startTestAttemptAction.mockResolvedValue(readyAttempt("2026-08-14T12:01:00.000Z"));

    render(<TestRunner test={testDetails} questions={questions} />);
    await act(async () => undefined);
    expect(screen.getByText("01:00")).toBeVisible();

    await act(async () => vi.advanceTimersByTime(1_000));
    expect(screen.getByText("00:59")).toBeVisible();
  });

  it("submits the server attempt ID", async () => {
    mocks.startTestAttemptAction.mockResolvedValue(readyAttempt("2026-08-14T12:01:00.000Z"));
    render(<TestRunner test={testDetails} questions={questions} />);
    await act(async () => undefined);

    fireEvent.click(screen.getByRole("radio", { name: /card/i }));
    fireEvent.click(screen.getByRole("button", { name: /Submit test/i }));
    const dialog = screen.getByRole("dialog", { name: "Submit test?" });
    expect(dialog).toHaveTextContent("You answered 1 of 1 questions");
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit test" }));
    await act(async () => undefined);

    const formData = mocks.submitTestAction.mock.calls[0]?.[0] as FormData;
    expect(formData.get("attemptId")).toBe("attempt-1");
    expect(formData.get("testId")).toBeNull();
  });

  it("unlocks submission for retry if the submit action rejects", async () => {
    mocks.startTestAttemptAction.mockResolvedValue(readyAttempt("2026-08-14T12:01:00.000Z"));
    mocks.submitTestAction
      .mockRejectedValueOnce(new Error("network failure"))
      .mockResolvedValueOnce({ ok: true, status: "expired", manualCount: 0 });
    render(<TestRunner test={testDetails} questions={questions} />);
    await act(async () => undefined);

    const submitButton = screen.getByRole("button", { name: /Submit test/i });
    fireEvent.click(submitButton);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Submit test" }));
    await act(async () => undefined);

    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't submit/i);
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Submit test" }));
    await act(async () => undefined);
    expect(mocks.submitTestAction).toHaveBeenCalledTimes(2);
  });

  it("submits the latest answers once when the countdown reaches zero", async () => {
    mocks.startTestAttemptAction.mockResolvedValue(readyAttempt("2026-08-14T12:00:02.000Z"));
    mocks.submitTestAction.mockResolvedValue({ ok: true, status: "expired", manualCount: 0 });
    render(<TestRunner test={testDetails} questions={questions} />);
    await act(async () => undefined);

    fireEvent.click(screen.getByRole("radio", { name: /card/i }));
    await act(async () => vi.advanceTimersByTime(2_000));
    await act(async () => undefined);

    expect(mocks.submitTestAction).toHaveBeenCalledTimes(1);
    const formData = mocks.submitTestAction.mock.calls[0]?.[0] as FormData;
    expect(JSON.parse(String(formData.get("answers")))).toEqual([
      { questionId: "question-1", answer: "1" },
    ]);
  });
});
