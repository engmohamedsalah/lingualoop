import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import type { StudentDetailView } from "@lingualoop/types";
import { StudentControls } from "./student-controls";

export function StudentDetail({ student }: { student: StudentDetailView }) {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/teach/students" className="self-start font-semibold text-primary hover:underline">← Back to students</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Student detail</p>
          <h1 className="mt-2 text-headline-md">{student.name}</h1>
          <p className="mt-1 text-body-sm text-on-surface-variant">{student.email}</p>
        </div>
        <span className="rounded-full bg-primary-container/20 px-3 py-1.5 text-body-sm font-semibold capitalize text-primary">
          {student.membershipStatus}
        </span>
      </header>

      <GlassCard className="grid gap-4 p-6 sm:grid-cols-3">
        <Definition label="Class access" value={student.membershipStatus} />
        <Definition label="Joined" value={student.joinedAt ? displayDate(student.joinedAt) : "Legacy member"} />
        <Definition label="Progress sharing" value={student.progressVisible ? "Shared with teachers" : "Hidden by learner"} />
      </GlassCard>

      {student.evidence ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <GlassCard className="p-6">
            <h2 className="text-title-sm">Level evidence</h2>
            {student.evidence.overrides.length === 0 && student.evidence.snapshots.length === 0 ? (
              <Empty text="No level evidence has been recorded yet." />
            ) : (
              <ul className="mt-4 flex flex-col gap-2 text-body-sm">
                {student.evidence.overrides.map((item) => (
                  <li key={`${item.skill}-${item.level}`} className="rounded-xl bg-primary-container/10 px-4 py-3">
                    <strong>{item.skill}: {item.level}</strong> · {item.source === "teacher" ? "teacher-set" : item.source}
                  </li>
                ))}
                {student.evidence.snapshots.slice(0, 6).map((item) => (
                  <li key={`${item.skill}-${item.capturedAt}`} className="flex justify-between gap-3 px-2 py-1.5">
                    <span>{item.skill}: {item.level}</span><span className="text-on-surface-variant">{displayDate(item.capturedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard className="p-6">
            <h2 className="text-title-sm">Recent assessments</h2>
            {student.evidence.attempts.length === 0 ? <Empty text="No assessment attempts yet." /> : (
              <ul className="mt-4 divide-y divide-outline-variant/20">
                {student.evidence.attempts.map((attempt) => (
                  <li key={attempt.id} className="flex items-center justify-between gap-3 py-3 text-body-sm">
                    <div><p className="font-semibold">{attempt.title}</p><p className="capitalize text-on-surface-variant">{attempt.status}</p></div>
                    <strong>{attempt.maxScore > 0 ? `${attempt.score}/${attempt.maxScore}` : "Pending"}</strong>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard className="p-6">
            <h2 className="text-title-sm">Lesson assignments</h2>
            {student.evidence.assignments.length === 0 ? <Empty text="No individual lesson assignments yet." /> : (
              <ul className="mt-4 divide-y divide-outline-variant/20">
                {student.evidence.assignments.map((assignment) => (
                  <li key={assignment.id} className="py-3 text-body-sm">
                    <p className="font-semibold">{assignment.title}</p>
                    <p className="capitalize text-on-surface-variant">{assignment.status}{assignment.dueDate ? ` · due ${displayDate(assignment.dueDate)}` : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>

          <GlassCard className="p-6">
            <h2 className="text-title-sm">Learning activity</h2>
            {student.evidence.learningItems.length === 0 ? <Empty text="No captured learning items yet." /> : (
              <ul className="mt-4 divide-y divide-outline-variant/20">
                {student.evidence.learningItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3 text-body-sm">
                    <div><p className="font-semibold">{item.label}</p><p className="text-on-surface-variant">{item.aspect}</p></div>
                    <span className="capitalize">{item.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      ) : (
        <GlassCard className="border-l-4 border-l-secondary p-6">
          <h2 className="text-title-sm">Educational progress is private</h2>
          <p className="mt-2 text-body-sm text-on-surface-variant">
            This learner has chosen not to share educational progress with teachers. Scores, levels, assignments, and learning activity are omitted server-side.
          </p>
        </GlassCard>
      )}

      <StudentControls
        learnerId={student.learnerId}
        initialStatus={student.membershipStatus}
        progressVisible={student.progressVisible}
        overrides={student.evidence?.overrides ?? []}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard className="p-6">
          <h2 className="text-title-sm">Private note history</h2>
          {student.notes.length === 0 ? <Empty text="No private notes yet." /> : (
            <ul className="mt-4 divide-y divide-outline-variant/20">
              {student.notes.map((note) => (
                <li key={note.id} className="py-3">
                  <p className="text-body-sm">{note.body}</p>
                  <p className="mt-1 text-[12px] text-on-surface-variant">{note.authorName} · {displayDate(note.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
        <GlassCard className="p-6">
          <h2 className="text-title-sm">Class access history</h2>
          {student.history.length === 0 ? <Empty text="No access changes have been recorded." /> : (
            <ul className="mt-4 divide-y divide-outline-variant/20">
              {student.history.map((event) => (
                <li key={event.id} className="py-3 text-body-sm">
                  <p className="font-semibold capitalize">{event.kind.replaceAll("_", " ")}</p>
                  {event.reason ? <p className="mt-1">{event.reason}</p> : null}
                  <p className="mt-1 text-[12px] text-on-surface-variant">{event.actorName} · {displayDate(event.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function Definition({ label, value }: { label: string; value: string }) {
  return <div><p className="text-label-caps text-on-surface-variant">{label}</p><p className="mt-1 font-semibold capitalize">{value}</p></div>;
}

function Empty({ text }: { text: string }) {
  return <p className="mt-4 text-body-sm text-on-surface-variant">{text}</p>;
}

function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}
