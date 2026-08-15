// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LessonPreview } from "./lesson-preview";
import { TestPreview } from "./test-preview";

afterEach(cleanup);

describe("content previews", () => {
  it("shows the learner-facing lesson sequence and resources", () => {
    render(
      <LessonPreview
        title="Greetings"
        description="Everyday greetings"
        objective="Use a greeting"
        cefrLevel="A1"
        items={[
          { id: "item-1", aspect: "Vocabulary", label: "Hello", detail: "A greeting", skill: "Reading" },
          { id: "item-2", aspect: "Speaking", label: "Introduce yourself", detail: null, skill: "Speaking" },
        ]}
        resources={[{ id: "resource-1", title: "Greeting guide", url: "https://example.com/guide" }]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Greetings" })).toBeVisible();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Hello");
    expect(screen.getByRole("link", { name: "Greeting guide" })).toHaveAttribute("href", "https://example.com/guide");
  });

  it("renders a test preview from an answer-free question contract", () => {
    render(
      <TestPreview
        title="Greeting quiz"
        instructions="Choose carefully"
        cefrLevel="A1"
        timeLimitMin={10}
        shuffle={false}
        questions={[{
          id: "question-1",
          type: "mcq",
          prompt: "Choose hello",
          passage: "",
          options: ["Hello", "Goodbye"],
          points: 1,
        }]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Greeting quiz" })).toBeVisible();
    expect(screen.getByText("Choose hello")).toBeVisible();
    expect(screen.getByText("Hello")).toBeVisible();
    expect(screen.queryByText(/correct answer/i)).not.toBeInTheDocument();
  });
});
