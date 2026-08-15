"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard, Input, Label } from "@lingualoop/ui";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import {
  addOrInviteLearnerAction,
  createClassAction,
  resolveJoinRequestAction,
  revokeInviteAction,
  rotateClassCodeAction,
  type TeacherClassActionResult,
} from "./actions";

interface JoinRequestRow {
  id: string;
  learnerName: string;
  learnerEmail: string;
  message: string;
  requestedAt: string;
}

interface InviteRow {
  id: string;
  email: string | null;
  createdAt: string;
  expiresAt: string;
  status: "active" | "accepted" | "expired" | "revoked";
}

function InlineResult({ result }: { result: TeacherClassActionResult | null }) {
  if (!result) return null;
  return (
    <p role={result.ok ? "status" : "alert"} className={`text-body-sm ${result.ok ? "text-primary" : "text-error"}`}>
      {result.ok ? result.message : result.error}
    </p>
  );
}

function CopySecret({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
  }

  return (
    <div className="rounded-xl border border-primary/20 bg-primary-container/10 p-4">
      <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{label}</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <Input readOnly value={value} aria-label={label} className="font-mono text-body-sm" />
        <Button type="button" variant="soft" onClick={copy}>{copied ? "Copied" : "Copy"}</Button>
      </div>
      <p className="mt-2 text-body-sm text-on-surface-variant">Save it now. This value is not shown again.</p>
    </div>
  );
}

export function CreateClassForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<TeacherClassActionResult | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    startTransition(async () => {
      const response = await createClassAction(new FormData(form));
      setResult(response);
      if (response.ok && response.href) router.push(response.href);
    });
  }

  return (
    <GlassCard className="p-6">
      <h2 className="text-title-sm">Create a class</h2>
      <p className="mt-1 text-body-sm text-on-surface-variant">
        A class brings one teaching team and its learners together.
      </p>
      <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-3">
        <div>
          <Label htmlFor="new-class-name">Class name</Label>
          <Input id="new-class-name" name="name" placeholder="Evening Cohort" required minLength={2} />
        </div>
        <div>
          <Label htmlFor="new-class-term">Term (optional)</Label>
          <Input id="new-class-term" name="termLabel" placeholder="Autumn 2026" />
        </div>
        <div>
          <Label htmlFor="new-class-code">Initial join code</Label>
          <Input id="new-class-code" name="code" placeholder="EVENING24" required minLength={6} autoComplete="off" />
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-3">
          <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create class"}</Button>
          <InlineResult result={result} />
        </div>
      </form>
    </GlassCard>
  );
}

export function ClassManagement({
  classGroupId,
  requests,
  invites,
  currentCodeHint,
}: {
  classGroupId: string;
  requests: JoinRequestRow[];
  invites: InviteRow[];
  currentCodeHint: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<TeacherClassActionResult | null>(null);
  const [copyValue, setCopyValue] = useState<string | null>(null);
  const [visibleInvites, setVisibleInvites] = useState(invites);
  const [rotationData, setRotationData] = useState<FormData | null>(null);
  const addFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setVisibleInvites(invites);
  }, [invites]);

  function run(action: (formData: FormData) => Promise<TeacherClassActionResult>, formData: FormData) {
    setCopyValue(null);
    startTransition(async () => {
      try {
        const response = await action(formData);
        setResult(response);
        if (response.ok && response.copyValue) setCopyValue(response.copyValue);
        if (response.ok && response.createdInvite) {
          const createdInvite = response.createdInvite;
          setVisibleInvites((current) => [
            {
              id: createdInvite.id,
              email: createdInvite.email,
              createdAt: "Just now",
              expiresAt: new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(createdInvite.expiresAt)),
              status: "active",
            },
            ...current.filter((invite) => invite.email !== createdInvite.email || invite.status !== "active"),
          ]);
        }
        if (response.ok && response.revokedInviteId) {
          setVisibleInvites((current) => current.map((invite) =>
            invite.id === response.revokedInviteId ? { ...invite, status: "revoked" } : invite,
          ));
        }
        if (response.ok) router.refresh();
      } catch {
        setResult({ ok: false, error: "The class change could not be completed. Check your connection and try again." });
      }
    });
  }

  function resolve(requestId: string, decision: "approve" | "reject") {
    const data = new FormData();
    data.set("requestId", requestId);
    data.set("decision", decision);
    run(resolveJoinRequestAction, data);
  }

  function resendInvite(email: string) {
    const data = new FormData();
    data.set("classGroupId", classGroupId);
    data.set("email", email);
    run(addOrInviteLearnerAction, data);
  }

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Class management" className="flex flex-wrap gap-2 rounded-2xl bg-surface-container-low p-2 text-body-sm font-semibold">
        <a href="#requests" className="min-h-11 rounded-xl px-4 py-2.5 text-primary hover:bg-white/70">Requests</a>
        <a href="#invitations" className="min-h-11 rounded-xl px-4 py-2.5 text-primary hover:bg-white/70">Invitations</a>
        <a href="#settings" className="min-h-11 rounded-xl px-4 py-2.5 text-primary hover:bg-white/70">Settings</a>
        <Link href="/teach/students" className="min-h-11 rounded-xl px-4 py-2.5 text-primary hover:bg-white/70">Open student roster</Link>
      </nav>
      <div className="min-h-6"><InlineResult result={result} /></div>
      {copyValue ? <CopySecret value={copyValue} label={copyValue.startsWith("http") ? "Class access link" : "New class code"} /> : null}

      <section id="requests" className="scroll-mt-32">
      <GlassCard className="overflow-hidden">
        <div className="border-b border-outline-variant/30 p-5">
          <h2 className="text-title-sm">Join requests</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">Students who use the class code wait here. Approving gives them access to this class only.</p>
        </div>
        {requests.length === 0 ? (
          <p className="p-6 text-body-sm text-on-surface-variant">No requests need review.</p>
        ) : (
          <ul className="divide-y divide-outline-variant/20">
            {requests.map((request) => (
              <li key={request.id} className="flex flex-col gap-3 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="font-semibold">{request.learnerName}</p>
                  <p className="text-body-sm text-on-surface-variant">{request.learnerEmail} · {request.requestedAt}</p>
                  {request.message ? <p className="mt-2 text-body-sm">“{request.message}”</p> : null}
                </div>
                <div className="flex gap-2">
                  <Button type="button" disabled={pending} onClick={() => resolve(request.id, "approve")}>
                    Approve {request.learnerName}
                  </Button>
                  <Button type="button" variant="soft" disabled={pending} onClick={() => resolve(request.id, "reject")}>
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
      </section>

      <section id="students-access" className="scroll-mt-32">
      <GlassCard className="p-6">
        <h2 className="text-title-sm">Add student</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">
          Enter an email to prepare access for this class. Share the one-time link shown after submission; it expires after seven days.
        </p>
        <form
          ref={addFormRef}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            run(addOrInviteLearnerAction, new FormData(event.currentTarget));
          }}
        >
          <input type="hidden" name="classGroupId" value={classGroupId} />
          <Input name="email" type="email" placeholder="student@example.com" aria-label="Student email" required />
          <Button type="submit" disabled={pending}>{pending ? "Preparing…" : "Add student"}</Button>
        </form>
      </GlassCard>
      </section>

      <section id="invitations" className="scroll-mt-32">
      <GlassCard className="overflow-hidden">
        <div className="border-b border-outline-variant/30 p-5">
          <h2 className="text-title-sm">Invitations</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">Targeted links expire after seven days and can be revoked at any time.</p>
        </div>
        {visibleInvites.length === 0 ? (
          <p className="p-6 text-body-sm text-on-surface-variant">No invitations have been created.</p>
        ) : (
          <ul className="divide-y divide-outline-variant/20">
            {visibleInvites.map((invite) => (
              <li key={invite.id} aria-label={`Invitation for ${invite.email ?? "any student"}`} className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div><p className="font-semibold">{invite.email ?? "Open invitation"}</p><p className="text-body-sm text-on-surface-variant">{invite.status} · expires {invite.expiresAt}</p></div>
                {invite.status === "active" ? (
                  <div className="flex flex-wrap gap-2">
                    {invite.email ? (
                      <Button type="button" variant="soft" disabled={pending} onClick={() => resendInvite(invite.email!)}>
                        Resend invitation
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        const data = new FormData();
                        data.set("inviteId", invite.id);
                        run(revokeInviteAction, data);
                      }}
                    >
                      Revoke invitation
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
      </section>

      <section id="settings" className="scroll-mt-32">
      <GlassCard className="p-6">
        <h2 className="text-title-sm">Class settings</h2>
        <h3 className="mt-5 font-semibold">Class code</h3>
        <p className="mt-1 text-body-sm text-on-surface-variant">
          Current code hint: <span className="font-semibold text-on-surface">{currentCodeHint ?? "No active code"}</span>. Changing it immediately stops the previous code from working. The complete new code is shown once so you can copy it.
        </p>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setRotationData(new FormData(event.currentTarget));
          }}
        >
          <input type="hidden" name="classGroupId" value={classGroupId} />
          <Input name="code" placeholder="NEWCODE24" aria-label="New class code" required minLength={6} autoComplete="off" />
          <Button type="submit" disabled={pending}>Change class code</Button>
        </form>
      </GlassCard>
      </section>

      <ConfirmationDialog
        open={Boolean(rotationData)}
        title="Change class code?"
        description="The previous code will stop working immediately. Students who already joined keep their access."
        confirmLabel="Change code"
        pending={pending}
        onCancel={() => setRotationData(null)}
        onConfirm={() => {
          const data = rotationData;
          setRotationData(null);
          if (data) run(rotateClassCodeAction, data);
        }}
      />
    </div>
  );
}
