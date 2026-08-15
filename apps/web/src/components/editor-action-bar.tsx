import { Button } from "@lingualoop/ui";

export function EditorActionBar({
  pending,
  disabled,
  onPreview,
  onSaveDraft,
  onPublish,
  publishLabel,
}: {
  pending: boolean;
  disabled: boolean;
  onPreview: () => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  publishLabel: string;
}) {
  return (
    <div className="sticky bottom-20 z-20 -mx-2 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-outline-variant/30 bg-white/90 p-3 shadow-glass backdrop-blur-md md:bottom-4">
      <Button type="button" variant="ghost" onClick={onPreview} disabled={pending}>Preview</Button>
      <Button type="button" variant="soft" onClick={onSaveDraft} disabled={pending || disabled}>
        {pending ? "Saving…" : "Save draft"}
      </Button>
      <Button type="button" onClick={onPublish} disabled={pending || disabled}>
        {pending ? "Publishing…" : publishLabel}
      </Button>
    </div>
  );
}
