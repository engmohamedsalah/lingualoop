import Link from "next/link";
import { GlassCard } from "@lingualoop/ui";
import type { AdminRelationshipRow } from "./catalog-service";

export function RelationshipList({ items }: { items: AdminRelationshipRow[] }) {
  if (items.length === 0) {
    return <GlassCard className="p-8 text-center"><h2 className="font-semibold">No relationships found</h2><p className="mt-2 text-sm text-on-surface-variant">Try a different student, teacher, class, or school search.</p></GlassCard>;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Teacher → Class → Student</p>
      {items.map((item) => (
        <GlassCard key={item.membershipId} className="p-5">
          <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Teacher</p>{item.teacherId ? <Link href={`/admin/users/${item.teacherId}`} className="font-semibold text-primary hover:underline">{item.teacherName}</Link> : <span className="font-semibold text-error">Unassigned</span>}</div>
            <span className="hidden text-on-surface-variant sm:block" aria-hidden="true">→</span>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Class</p><Link href={`/admin/classes/${item.classId}`} className="font-semibold text-primary hover:underline">{item.className}</Link><p className="text-xs text-on-surface-variant">{item.schoolName}</p></div>
            <span className="hidden text-on-surface-variant sm:block" aria-hidden="true">→</span>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Student</p><Link href={`/admin/users/${item.studentId}`} className="font-semibold text-primary hover:underline">{item.studentName}</Link><p className="text-xs capitalize text-on-surface-variant">{item.status}</p></div>
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
