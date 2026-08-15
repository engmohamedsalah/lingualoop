import { requireRole } from "@/lib/auth";
import { SessionCapture } from "@/features/student/capture";

export default async function CapturePage() {
  await requireRole("learner");
  return <SessionCapture />;
}
