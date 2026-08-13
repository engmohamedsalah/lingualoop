import { requireUser } from "@/lib/auth";
import { SessionCapture } from "@/features/student/capture";

export default async function CapturePage() {
  await requireUser();
  return <SessionCapture />;
}
