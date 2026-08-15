// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmationDialog } from "./confirmation-dialog";

afterEach(cleanup);

describe("ConfirmationDialog", () => {
  it("exposes explicit confirm and cancel actions", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open
        title="Submit test?"
        description="You answered 2 of 3 questions."
        confirmLabel="Submit test"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Submit test?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Submit test" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cancels on Escape", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmationDialog
        open
        title="Replace content?"
        description="Your current work will be replaced."
        confirmLabel="Replace content"
        onCancel={onCancel}
        onConfirm={vi.fn()}
      />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
