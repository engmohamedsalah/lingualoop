import { prisma } from "@lingualoop/db";
import { requireUser } from "@/lib/auth";
import { cancelJoinRequestAction } from "@/features/classes/actions";
import {
  LearnerClassSummary,
  type LearnerClassRequest,
} from "@/features/classes/learner-class-summary";

export default async function LearnerClassPage({
  searchParams,
}: {
  searchParams: Promise<{ requested?: string; cancelled?: string; joined?: string; error?: string }>;
}) {
  const user = await requireUser();
  const [status, activeClass, latestRequest] = await Promise.all([
    searchParams,
    user.role === "learner" && user.classGroupId
      ? prisma.classGroup.findFirst({
          where: { id: user.classGroupId, orgId: user.orgId ?? undefined },
          select: {
            name: true,
            termLabel: true,
            org: { select: { name: true } },
            primaryInstructor: { select: { name: true } },
          },
        })
      : null,
    prisma.classJoinRequest.findFirst({
      where: {
        learnerId: user.id,
        ...(user.classGroupId ? { classGroupId: { not: user.classGroupId } } : {}),
      },
      orderBy: { requestedAt: "desc" },
      include: {
        classGroup: {
          include: {
            org: { select: { name: true } },
            primaryInstructor: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const request: LearnerClassRequest | null =
    latestRequest && isClassRequestStatus(latestRequest.status)
      ? {
          id: latestRequest.id,
          className: latestRequest.classGroup.name,
          schoolName: latestRequest.classGroup.org.name,
          teacherName: latestRequest.classGroup.primaryInstructor?.name ?? "Teaching team",
          status: latestRequest.status,
        }
      : null;

  return (
    <div className="flex flex-col gap-4">
      <ClassRequestFeedback status={status} />
      <LearnerClassSummary
        activeClass={activeClass ? {
          name: activeClass.name,
          schoolName: activeClass.org.name,
          teacherName: activeClass.primaryInstructor?.name ?? "Teaching team",
          termLabel: activeClass.termLabel,
        } : null}
        request={request}
        cancelAction={cancelJoinRequestAction}
      />
    </div>
  );
}

function isClassRequestStatus(value: string): value is LearnerClassRequest["status"] {
  return value === "pending" || value === "approved" || value === "rejected" || value === "cancelled";
}

function ClassRequestFeedback({
  status,
}: {
  status: { requested?: string; cancelled?: string; joined?: string; error?: string };
}) {
  if (status.error) {
    return <p role="alert" className="mx-auto w-full max-w-4xl rounded-xl bg-error/10 p-3 text-body-sm text-error">That request is no longer available.</p>;
  }
  const message = status.requested
    ? "Request sent. Your teacher will review it."
    : status.cancelled
      ? "Request cancelled."
      : status.joined
        ? "Class joined."
        : null;
  return message ? <p role="status" className="mx-auto w-full max-w-4xl rounded-xl bg-tertiary/10 p-3 text-body-sm">{message}</p> : null;
}
