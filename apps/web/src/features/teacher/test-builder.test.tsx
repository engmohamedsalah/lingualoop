// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTestAction: vi.fn(),
  updateTestAction: vi.fn(),
}));

vi.mock("./actions", () => ({
  createTestAction: mocks.createTestAction,
  updateTestAction: mocks.updateTestAction,
}));

import { TestBuilder, type TestBuilderInitial } from "./test-builder";

const initial: TestBuilderInitial = {
  id: "test-1",
  title: "Greetings",
  instructions: "Choose one.",
  cefrLevel: "A1",
  timeLimitMin: 10,
  shuffle: false,
  status: "published",
  questions: [
    {
      id: "question-1",
      type: "mcq",
      prompt: "Choose hello",
      passage: "",
      skill: "Reading",
      cefrLevel: "A1",
      points: 1,
      options: ["Hello", "Goodbye"],
      answer: "0",
    },
  ],
};

describe("TestBuilder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateTestAction.mockResolvedValue({ ok: true, id: "test-1", published: false });
  });

  afterEach(cleanup);

  it("duplicates and reorders questions with accessible controls", () => {
    render(<TestBuilder initial={initial} />);

    fireEvent.click(screen.getByRole("button", { name: "Duplicate question 1" }));
    expect(screen.getByRole("button", { name: "Delete question 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move question 2 up" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Move question 2 up" }));
    expect(screen.getByRole("button", { name: "Move question 1 up" })).toBeDisabled();
  });

  it("recovers after a rejected draft save", async () => {
    mocks.updateTestAction.mockRejectedValueOnce(new Error("network"));
    render(<TestBuilder initial={initial} />);

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/something went wrong/i)).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled());
    expect(screen.getByLabelText("Test title")).toHaveValue("Greetings");
  });

  it("labels selects and previews without saving", () => {
    render(<TestBuilder initial={initial} />);

    expect(screen.getByRole("combobox", { name: "Question 1 type" })).toHaveValue("mcq");
    expect(screen.getByRole("combobox", { name: "Question 1 skill" })).toHaveValue("Reading");
    expect(screen.getByRole("combobox", { name: "Question 1 CEFR level" })).toHaveValue("A1");
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("heading", { name: "Preview: Greetings" })).toBeVisible();
    expect(mocks.updateTestAction).not.toHaveBeenCalled();
  });

  it("persists reordered questions in a draft", async () => {
    render(<TestBuilder initial={{
      ...initial,
      questions: [
        initial.questions[0]!,
        { ...initial.questions[0]!, id: "question-2", prompt: "Choose goodbye", answer: "1" },
      ],
    }} />);

    fireEvent.click(screen.getByRole("button", { name: "Move question 2 up" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.updateTestAction).toHaveBeenCalledOnce());
    const form = mocks.updateTestAction.mock.calls[0]?.[0] as FormData;
    const questions = JSON.parse(String(form.get("questions"))) as Array<{ prompt: string }>;
    expect(questions.map((question) => question.prompt)).toEqual(["Choose goodbye", "Choose hello"]);
    expect(form.get("publish")).toBe("false");
  });
});
