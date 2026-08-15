import Link from "next/link";
import { Button, GlassCard } from "@lingualoop/ui";

export interface LearnerActiveClass {
  name: string;
  schoolName: string;
  teacherName: string;
  termLabel: string | null;
}

export interface LearnerClassRequest {
  id: string;
  className: string;
  schoolName: string;
  teacherName: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
}

interface LearnerClassSummaryProps {
  activeClass: LearnerActiveClass | null;
  request: LearnerClassRequest | null;
  cancelAction: (formData: FormData) => void | Promise<void>;
}

const primaryLink =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop";
const secondaryLink =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-primary hover:bg-surface-container-high";

export function LearnerClassSummary({ activeClass, request, cancelAction }: LearnerClassSummaryProps) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header>
        <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">My class</p>
        <h1 className="mt-2 text-headline-md">Your learning class</h1>
        <p className="mt-2 max-w-2xl text-body-sm text-on-surface-variant">
          See who teaches you, open your lessons, or request access to another class.
        </p>
      </header>

      {activeClass ? <ActiveClassCard activeClass={activeClass} /> : <NoClassCard />}
      {request ? <RequestCard activeClass={activeClass} request={request} cancelAction={cancelAction} /> : null}
    </div>
  );
}

function ActiveClassCard({ activeClass }: { activeClass: LearnerActiveClass }) {
  return (
    <GlassCard className="overflow-hidden">
      <div className="border-b border-outline-variant/30 bg-primary-container/10 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Current class</p>
            <h2 className="mt-2 text-headline-sm">{activeClass.name}</h2>
          </div>
          <span className="rounded-full bg-tertiary/15 px-3 py-1 text-label-caps font-semibold text-tertiary">Active</span>
        </div>
      </div>
      <div className="p-6">
        <dl className="grid gap-5 text-body-sm sm:grid-cols-2 lg:grid-cols-4">
          <ClassDetail label="School" value={activeClass.schoolName} />
          <ClassDetail label="Teacher" value={activeClass.teacherName} />
          <ClassDetail label="Term" value={activeClass.termLabel ?? "Current term"} />
          <ClassDetail label="Your role" value="Learner" />
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/app/messages" className={primaryLink}>Message teacher</Link>
          <Link href="/app/lessons" className={secondaryLink}>View lessons</Link>
          <Link href="/join" className={secondaryLink}>Join or request another class</Link>
        </div>
      </div>
    </GlassCard>
  );
}

function ClassDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="mt-1 font-semibold text-on-surface">{value}</dd>
    </div>
  );
}

function NoClassCard() {
  return (
    <GlassCard className="p-8 text-center">
      <h2 className="text-title-sm">You are not in a class yet</h2>
      <p className="mx-auto mt-2 max-w-lg text-body-sm text-on-surface-variant">
        Enter a class code from your teacher. You can review the class details before sending a request.
      </p>
      <Link href="/join" className={`${primaryLink} mt-5`}>Join or request a class</Link>
    </GlassCard>
  );
}

function RequestCard({
  activeClass,
  request,
  cancelAction,
}: {
  activeClass: LearnerActiveClass | null;
  request: LearnerClassRequest;
  cancelAction: LearnerClassSummaryProps["cancelAction"];
}) {
  const copy = requestCopy(request.status, activeClass?.name ?? null);
  return (
    <GlassCard className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-label-caps font-semibold uppercase tracking-wider text-tertiary">Class request</p>
          <h2 className="mt-1 text-title-sm">{request.className}</h2>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {request.schoolName} · {request.teacherName}
          </p>
        </div>
        <span className="rounded-full bg-surface-container px-3 py-1 text-label-caps font-semibold capitalize text-on-surface">
          {request.status}
        </span>
      </div>
      <p className="mt-4 text-body-sm text-on-surface-variant">{copy}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {request.status === "pending" ? (
          <form action={cancelAction}>
            <input type="hidden" name="requestId" value={request.id} />
            <Button type="submit" variant="soft">Cancel request</Button>
          </form>
        ) : null}
        {request.status === "approved" ? (
          <Link href="/choose-class" className={primaryLink}>Choose this class</Link>
        ) : null}
        {request.status === "rejected" ? (
          <Link href="/join" className={secondaryLink}>Try another class code</Link>
        ) : null}
        {request.status === "cancelled" ? (
          <Link href="/join" className={secondaryLink}>Request a class</Link>
        ) : null}
      </div>
    </GlassCard>
  );
}

function requestCopy(status: LearnerClassRequest["status"], activeClassName: string | null): string {
  if (status === "pending") {
    return activeClassName
      ? `${activeClassName} stays active while the teacher reviews this request.`
      : "The teacher needs to approve your request before this class becomes available.";
  }
  if (status === "approved") return "Your request was approved. Choose this class when you are ready to switch.";
  if (status === "rejected") return "This request was not approved. Check the code with your teacher or try another class.";
  return "You cancelled this request. You can request the class again with a valid code.";
}
