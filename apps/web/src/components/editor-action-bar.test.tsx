// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorActionBar } from "./editor-action-bar";

afterEach(cleanup);

describe("EditorActionBar", () => {
  it("keeps preview, draft, and publish as separate named actions", () => {
    const preview = vi.fn();
    const saveDraft = vi.fn();
    const publish = vi.fn();
    render(
      <EditorActionBar
        pending={false}
        disabled={false}
        onPreview={preview}
        onSaveDraft={saveDraft}
        onPublish={publish}
        publishLabel="Publish lesson"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    fireEvent.click(screen.getByRole("button", { name: "Publish lesson" }));

    expect(preview).toHaveBeenCalledOnce();
    expect(saveDraft).toHaveBeenCalledOnce();
    expect(publish).toHaveBeenCalledOnce();
  });
});
