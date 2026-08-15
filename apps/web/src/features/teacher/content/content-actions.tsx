"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import { archiveContentAction, duplicateContentAction, prepareContentRevisionAction } from "./actions";
import type { ContentKind } from "./version-service";

export function ContentActions({
  kind,
  rootId,
  hasDraft,
  archived,
}: {
  kind: ContentKind;
  rootId: string;
  hasDraft: boolean;
  archived: boolean;
}) {
  const [confirmArchive, setConfirmArchive] = useState(false);
  const archiveForm = useRef<HTMLFormElement>(null);
  const segment = kind === "lesson" ? "lessons" : "tests";

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!archived && (hasDraft ? (
          <Link href={`/teach/${segment}/${rootId}/edit`} className="rounded-xl bg-primary px-4 py-2.5 text-body-sm font-semibold text-on-primary shadow-pop">
            Edit {kind} draft
          </Link>
        ) : (
          <form action={prepareContentRevisionAction}>
            <ContentFields kind={kind} rootId={rootId} />
            <button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-body-sm font-semibold text-on-primary shadow-pop">
              Edit {kind}
            </button>
          </form>
        ))}
        {!archived && (
          <Link href={`/teach/assignments?kind=${kind}&contentId=${rootId}`} className="rounded-xl border border-outline-variant/50 px-4 py-2.5 text-body-sm font-semibold text-primary hover:bg-primary-container/10">
            Assign
          </Link>
        )}
        <form action={duplicateContentAction}>
          <ContentFields kind={kind} rootId={rootId} />
          <button type="submit" className="rounded-xl border border-outline-variant/50 px-4 py-2.5 text-body-sm font-semibold text-primary hover:bg-primary-container/10">
            Duplicate
          </button>
        </form>
        {!archived && (
          <form ref={archiveForm} action={archiveContentAction}>
            <ContentFields kind={kind} rootId={rootId} />
            <button type="button" onClick={() => setConfirmArchive(true)} className="rounded-xl border border-error/30 px-4 py-2.5 text-body-sm font-semibold text-error hover:bg-error-container/20">
              Archive
            </button>
          </form>
        )}
      </div>
      <ConfirmationDialog
        open={confirmArchive}
        title={`Archive this ${kind}?`}
        description="It will disappear from active authoring lists. Existing assigned versions and learner results remain intact."
        confirmLabel="Archive"
        destructive
        onCancel={() => setConfirmArchive(false)}
        onConfirm={() => archiveForm.current?.requestSubmit()}
      />
    </>
  );
}

function ContentFields({ kind, rootId }: { kind: ContentKind; rootId: string }) {
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="rootId" value={rootId} />
    </>
  );
}
