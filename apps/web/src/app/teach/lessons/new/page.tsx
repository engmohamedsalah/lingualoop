import { requireRole } from "@/lib/auth";
import { LessonBuilder } from "@/features/teacher/lesson-builder";

export default async function LessonBuilderPage() {
  await requireRole("teacher", "admin");
  return <LessonBuilder />;
}
