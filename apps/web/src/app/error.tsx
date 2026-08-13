"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-error-container/40">
        <span className="material-symbols-outlined text-error" data-weight="fill">error</span>
      </div>
      <h1 className="text-headline-md">Something went wrong</h1>
      <p className="max-w-md text-body-sm text-on-surface-variant">
        We couldn't load this page. Try again — if it keeps failing, check back in a few minutes.
      </p>
      <button
        onClick={reset}
        className="rounded-xl bg-primary px-5 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop"
      >
        Try again
      </button>
    </div>
  );
}
