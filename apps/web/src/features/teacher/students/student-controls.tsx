"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, GlassCard, Input, Label, Select, Textarea } from "@lingualoop/ui";
import { CEFR_LEVELS, type MembershipStatus, type Skill } from "@lingualoop/types";
import { ConfirmationDialog } from "@/components/confirmation-dialog";
import {
  addTeacherNoteAction,
  changeMembershipStatusAction,
  resetLearnerLevelAction,
  setLearnerLevelAction,
  type StudentActionResult,
} from "./actions";

const SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];

export function StudentControls({
  learnerId,
  initialStatus,
  progressVisible,
  overrides,
}: {
  learnerId: string;
  initialStatus: MembershipStatus;
  progressVisible: boolean;
  overrides: Array<{ skill: string; level: string }>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [skill, setSkill] = useState<Skill>("Reading");
  const [level, setLevel] = useState<(typeof CEFR_LEVELS)[number]>("B1");
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [feedback, setFeedback] = useState<StudentActionResult | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<MembershipStatus | null>(null);
  const [visibleOverrides, setVisibleOverrides] = useState(overrides);

  useEffect(() => {
    setVisibleOverrides(overrides);
  }, [overrides]);

  async function complete(action: () => Promise<StudentActionResult>, onSuccess?: () => void) {
    setPending(true);
    try {
      const result = await action();
      setFeedback(result);
      if (result.ok) {
        onSuccess?.();
        router.refresh();
      }
    } catch {
      setFeedback({ ok: false, error: "The change could not be saved. Try again." });
    } finally {
      setPending(false);
    }
  }

  function submitNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("learnerId", learnerId);
    formData.set("body", note);
    complete(() => addTeacherNoteAction(formData), () => setNote(""));
  }

  function submitLevel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("learnerId", learnerId);
    formData.set("skill", skill);
    formData.set("level", level);
    complete(() => setLearnerLevelAction(formData), () => {
      setVisibleOverrides((current) => [
        { skill, level },
        ...current.filter((override) => override.skill !== skill),
      ]);
    });
  }

  function resetLevel(selectedSkill: string) {
    const formData = new FormData();
    formData.set("learnerId", learnerId);
    formData.set("skill", selectedSkill);
    complete(() => resetLearnerLevelAction(formData), () => {
      setVisibleOverrides((current) =>
        current.filter((override) => override.skill !== selectedSkill),
      );
    });
  }

  function requestStatus(nextStatus: MembershipStatus) {
    if (nextStatus === "removed" && !reason.trim()) {
      setFeedback({ ok: false, error: "Give a reason before removing class access." });
      return;
    }
    setFeedback(null);
    setConfirmStatus(nextStatus);
  }

  function confirmAccessChange() {
    if (!confirmStatus) return;
    const nextStatus = confirmStatus;
    setConfirmStatus(null);
    const formData = new FormData();
    formData.set("learnerId", learnerId);
    formData.set("status", nextStatus);
    formData.set("reason", reason);
    complete(() => changeMembershipStatusAction(formData), () => {
      setStatus(nextStatus);
      setReason("");
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {feedback ? (
        <p
          role={feedback.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 text-body-sm font-semibold ${feedback.ok ? "bg-primary-container/20 text-primary" : "bg-error-container/30 text-error"}`}
        >
          {feedback.ok ? feedback.message : feedback.error}
        </p>
      ) : null}

      <GlassCard className="p-6">
        <h2 className="text-title-sm">Private notes</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">Only teachers and administrators in this class can see these notes.</p>
        <form onSubmit={submitNote} className="mt-4 flex flex-col gap-3">
          <div>
            <Label htmlFor="teacher-note">Private teacher note</Label>
            <Textarea
              id="teacher-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2_000}
              rows={4}
              placeholder="Add context, an observation, or a follow-up action."
            />
          </div>
          <Button type="submit" disabled={pending || !note.trim()} className="self-start">Add private note</Button>
        </form>
      </GlassCard>

      {progressVisible ? (
        <GlassCard className="p-6">
          <h2 className="text-title-sm">Teacher-set level</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            An override is clearly marked as teacher-set and replaces the assessed level for that skill until reset.
          </p>
          <form onSubmit={submitLevel} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <Label htmlFor="level-skill">Skill</Label>
              <Select id="level-skill" value={skill} onChange={(event) => setSkill(event.target.value as Skill)}>
                {SKILLS.map((item) => <option key={item}>{item}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="level-value">CEFR level</Label>
              <Select id="level-value" value={level} onChange={(event) => setLevel(event.target.value as (typeof CEFR_LEVELS)[number])}>
                {CEFR_LEVELS.map((item) => <option key={item}>{item}</option>)}
              </Select>
            </div>
            <Button type="submit" disabled={pending}>Set level</Button>
          </form>
          {visibleOverrides.length > 0 ? (
            <ul className="mt-4 flex flex-col gap-2">
              {visibleOverrides.map((override) => (
                <li key={override.skill} className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3 text-body-sm">
                  <span><strong>{override.skill}</strong> · {override.level} · teacher-set</span>
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => resetLevel(override.skill)}>Reset</Button>
                </li>
              ))}
            </ul>
          ) : null}
        </GlassCard>
      ) : (
        <GlassCard className="border-l-4 border-l-secondary p-6">
          <h2 className="text-title-sm">Progress controls unavailable</h2>
          <p className="mt-2 text-body-sm text-on-surface-variant">
            The learner controls educational progress visibility. Level evidence and teacher overrides are hidden for this student.
          </p>
        </GlassCard>
      )}

      <GlassCard className="p-6">
        <h2 className="text-title-sm">Class access</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">
          Current status: <span className="font-semibold capitalize text-on-surface">{status}</span>. Suspension is reversible; removal is final for this membership.
        </p>
        {status !== "removed" ? (
          <>
            <div className="mt-4">
              <Label htmlFor="access-reason">Reason for access change</Label>
              <Input
                id="access-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="Required for removal; optional for suspension"
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {status === "active" ? (
                <Button type="button" variant="soft" disabled={pending} onClick={() => requestStatus("suspended")}>Suspend access</Button>
              ) : (
                <Button type="button" disabled={pending} onClick={() => requestStatus("active")}>Reactivate access</Button>
              )}
              <Button type="button" variant="ghost" disabled={pending} className="text-error" onClick={() => requestStatus("removed")}>Remove access</Button>
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
            This membership was removed. A new teacher invitation or approved join request is required for future access.
          </p>
        )}
      </GlassCard>

      <ConfirmationDialog
        open={Boolean(confirmStatus)}
        title={confirmStatus === "removed" ? "Remove class access?" : confirmStatus === "suspended" ? "Suspend class access?" : "Reactivate class access?"}
        description={confirmStatus === "removed"
          ? `This removes the learner from the current roster. Reason: ${reason.trim()}`
          : confirmStatus === "suspended"
            ? "The learner will immediately lose access to this class until reactivated."
            : "The learner will regain access to this class."}
        confirmLabel={confirmStatus === "removed" ? "Remove access" : confirmStatus === "suspended" ? "Suspend access" : "Reactivate access"}
        destructive={confirmStatus === "removed"}
        pending={pending}
        onCancel={() => setConfirmStatus(null)}
        onConfirm={confirmAccessChange}
      />
    </div>
  );
}
