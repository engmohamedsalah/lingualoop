import Link from "next/link";
import { Button, GlassCard, Input, Label, Select } from "@lingualoop/ui";
import type { RosterPage, RosterQuery, RosterRow } from "@lingualoop/types";

export function Roster({
  classGroupId,
  className,
  page,
  query,
}: {
  classGroupId: string;
  className: string;
  page: RosterPage;
  query: RosterQuery;
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">{className}</p>
          <h1 className="mt-2 text-headline-md">Students</h1>
          <p className="mt-2 max-w-2xl text-body-sm text-on-surface-variant">
            These are learners who currently belong to {className}. Search here to review progress, add private notes,
            adjust teacher-set levels, or manage class access.
          </p>
        </div>
        <Link
          href={`/teach/classes/${classGroupId}#students-access`}
          className="rounded-xl bg-primary px-4 py-2.5 text-label-caps font-semibold text-on-primary shadow-pop"
        >
          Add student or review requests
        </Link>
      </header>

      <GlassCard className="p-5">
        <form action="/teach/students" method="get" className="grid gap-4 lg:grid-cols-[minmax(16rem,1fr)_repeat(3,minmax(9rem,auto))_auto] lg:items-end">
          <div>
            <Label htmlFor="student-search">Search students</Label>
            <Input id="student-search" type="search" name="search" defaultValue={query.search} placeholder="Name or email" />
          </div>
          <div>
            <Label htmlFor="student-status">Membership status</Label>
            <Select id="student-status" name="status" defaultValue={query.status}>
              <option value="all">Current students</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="invited">Invited</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="student-visibility">Progress visibility</Label>
            <Select id="student-visibility" name="visibility" defaultValue={query.visibility}>
              <option value="all">All</option>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden by learner</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="student-sort">Sort by</Label>
            <Select id="student-sort" name="sort" defaultValue={query.sort}>
              <option value="name">Name</option>
              <option value="recent">Recently joined</option>
            </Select>
          </div>
          <input type="hidden" name="pageSize" value={query.pageSize} />
          <Button type="submit">Apply filters</Button>
        </form>
      </GlassCard>

      {page.rows.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <h2 className="text-title-sm">No students match these filters</h2>
          <p className="mt-2 text-body-sm text-on-surface-variant">Try a different name, status, or privacy filter.</p>
        </GlassCard>
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-body-sm">
              <thead className="bg-surface-container-low text-label-caps text-on-surface-variant">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Access</th>
                  <th className="px-5 py-3">Level</th>
                  <th className="px-5 py-3">Last activity</th>
                  <th className="px-5 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {page.rows.map((student) => <StudentTableRow key={student.membershipId} student={student} />)}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-outline-variant/20 md:hidden">
            {page.rows.map((student) => <StudentCard key={student.membershipId} student={student} />)}
          </ul>
        </GlassCard>
      )}

      {page.nextCursor ? (
        <Link
          href={rosterHref(query, page.nextCursor)}
          className="self-end rounded-xl bg-surface-container px-4 py-2.5 text-label-caps font-semibold text-primary hover:bg-surface-container-high"
        >
          Next page
        </Link>
      ) : null}
    </div>
  );
}

function StudentTableRow({ student }: { student: RosterRow }) {
  return (
    <tr>
      <td className="px-5 py-4">
        <Link href={`/teach/students/${student.learnerId}`} className="font-semibold text-on-surface hover:text-primary hover:underline">
          {student.name}
        </Link>
        <p className="text-[12px] text-on-surface-variant">{student.email}</p>
      </td>
      <td className="px-5 py-4"><StatusBadge status={student.membershipStatus} /></td>
      <td className="px-5 py-4">{levelText(student)}</td>
      <td className="px-5 py-4 text-on-surface-variant">{dateText(student.summary?.lastActiveAt ?? null, "No recent activity")}</td>
      <td className="px-5 py-4 text-right">
        <Link href={`/teach/students/${student.learnerId}`} className="font-semibold text-primary hover:underline">View student</Link>
      </td>
    </tr>
  );
}

function StudentCard({ student }: { student: RosterRow }) {
  return (
    <li className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/teach/students/${student.learnerId}`} className="font-semibold text-on-surface hover:text-primary hover:underline">
            {student.name}
          </Link>
          <p className="text-body-sm text-on-surface-variant">{student.email}</p>
        </div>
        <StatusBadge status={student.membershipStatus} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-body-sm">
        <div><dt className="text-on-surface-variant">Level</dt><dd className="font-semibold">{levelText(student)}</dd></div>
        <div><dt className="text-on-surface-variant">Last activity</dt><dd className="font-semibold">{dateText(student.summary?.lastActiveAt ?? null, "None")}</dd></div>
      </dl>
    </li>
  );
}

function StatusBadge({ status }: { status: RosterRow["membershipStatus"] }) {
  return <span className="rounded-full bg-primary-container/20 px-2.5 py-1 text-[11px] font-semibold capitalize text-primary">{status}</span>;
}

function levelText(student: RosterRow): string {
  if (!student.progressVisible) return "Hidden by learner";
  return student.summary?.level ?? "Not assessed";
}

function dateText(value: string | null, fallback: string): string {
  return value ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value)) : fallback;
}

function rosterHref(query: RosterQuery, cursor: string): string {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    visibility: query.visibility,
    sort: query.sort,
    pageSize: String(query.pageSize),
    cursor,
  });
  return `/teach/students?${params.toString()}`;
}
