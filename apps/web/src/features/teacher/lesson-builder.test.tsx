// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  aiSuggestAction: vi.fn(),
  createLessonAction: vi.fn(),
  updateLessonAction: vi.fn(),
}));

vi.mock("./actions", () => mocks);

import { LessonBuilder, type LessonBuilderInitial } from "./lesson-builder";

const initial: LessonBuilderInitial = {
  id: "lesson-1",
  title: "Greetings",
  description: "Everyday greetings",
  objective: "Use a greeting",
  cefrLevel: "A1",
  skills: ["Reading"],
  status: "published",
  resources: [],
  items: [
    {
      id: "item-1",
      aspect: "Vocabulary",
      fields: { f1: "hello", f2: "a greeting" },
      cefrLevel: "A1",
      skill: "Reading",
    },
  ],
};

describe("LessonBuilder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateLessonAction.mockResolvedValue({ ok: true, id: "lesson-1", published: false });
  });

  afterEach(cleanup);

  it("supports stable edit, duplicate, and keyboard-accessible ordering controls", () => {
    render(<LessonBuilder initial={initial} />);

    fireEvent.click(screen.getByRole("button", { name: "Edit item 1" }));
    expect(screen.getByRole("button", { name: "Update item" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Duplicate item 1" }));
    expect(screen.getByRole("button", { name: "Remove item 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move item 2 up" })).toBeEnabled();
  });

  it("clears pending state and retains the draft after a rejected save", async () => {
    mocks.updateLessonAction.mockRejectedValueOnce(new Error("network"));
    render(<LessonBuilder initial={initial} />);

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/could not save the lesson/i)).toBeVisible();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled());
    expect(screen.getByLabelText("Lesson title")).toHaveValue("Greetings");
  });

  it("labels editor controls and previews without saving", () => {
    render(<LessonBuilder initial={initial} />);

    expect(screen.getByRole("combobox", { name: "CEFR level" })).toHaveValue("A1");
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("heading", { name: "Preview: Greetings" })).toBeVisible();
    expect(mocks.updateLessonAction).not.toHaveBeenCalled();
  });

  it("persists the reordered item sequence", async () => {
    render(<LessonBuilder initial={{
      ...initial,
      items: [
        initial.items[0]!,
        { ...initial.items[0]!, id: "item-2", fields: { f1: "goodbye", f2: "a farewell" } },
      ],
    }} />);

    fireEvent.click(screen.getByRole("button", { name: "Move item 2 up" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(mocks.updateLessonAction).toHaveBeenCalledOnce());
    const form = mocks.updateLessonAction.mock.calls[0]?.[0] as FormData;
    const items = JSON.parse(String(form.get("items"))) as Array<{ fields: { f1: string } }>;
    expect(items.map((item) => item.fields.f1)).toEqual(["goodbye", "hello"]);
    expect(form.get("publish")).toBe("false");
  });

  it("requires review before applying an AI suggestion and supports undo", async () => {
    mocks.aiSuggestAction.mockResolvedValue({
      title: "Suggested lesson",
      objective: "Practice suggestions",
      items: [{ aspect: "Vocabulary", fields: { f1: "idea", f2: "a suggestion" }, cefrLevel: "A1", skill: "Reading" }],
    });
    render(<LessonBuilder initial={initial} />);

    fireEvent.change(screen.getByLabelText("AI lesson topic"), { target: { value: "suggestions" } });
    fireEvent.click(screen.getByRole("button", { name: "Suggest content" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace content" }));
    expect(await screen.findByRole("heading", { name: "Review AI suggestion" })).toBeVisible();
    expect(screen.getByLabelText("Lesson title")).toHaveValue("Greetings");

    fireEvent.click(screen.getByRole("button", { name: "Apply suggestion" }));
    expect(screen.getByLabelText("Lesson title")).toHaveValue("Suggested lesson");
    fireEvent.click(screen.getByRole("button", { name: "Undo suggestion" }));
    expect(screen.getByLabelText("Lesson title")).toHaveValue("Greetings");
  });
});
