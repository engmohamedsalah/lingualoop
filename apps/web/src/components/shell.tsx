import Link from "next/link";
import type { ReactNode } from "react";
import type { SessionUser } from "@lingualoop/types";

const learnerNav = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/lessons", label: "My Lessons", icon: "auto_stories" },
  { href: "/app/capture", label: "Add Session", icon: "add_circle" },
  { href: "/app/progress", label: "Progress", icon: "leaderboard" },
  { href: "/app/settings", label: "Account", icon: "settings" },
];

const teacherNav = [
  { href: "/teach", label: "Dashboard", icon: "dashboard" },
  { href: "/teach/lessons/new", label: "Lesson Builder", icon: "auto_stories" },
  { href: "/teach/tests/new", label: "Test Builder", icon: "fact_check" },
  { href: "/teach/items", label: "Item Library", icon: "inventory_2" },
  { href: "/teach/levels", label: "Levels", icon: "stairs" },
  { href: "/teach/settings", label: "Account", icon: "settings" },
];

function NavLinks({ nav, active }: { nav: typeof learnerNav; active: string }) {
  return (
    <nav className="flex flex-col gap-1">
      {nav.map((item) => {
        const isActive = active === item.href || (item.href !== "/teach" && item.href !== "/app" && active.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-label-caps font-semibold transition-colors ${
              isActive ? "bg-primary-container text-on-primary-container" : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Shell({ user, active, children }: { user: SessionUser; active: string; children: ReactNode }) {
  const isTeacher = user.role === "teacher" || user.role === "admin";
  const baseNav = isTeacher ? teacherNav : learnerNav;
  const nav = user.role === "admin" ? [...baseNav, { href: "/admin", label: "Admin", icon: "admin_panel_settings" }] : baseNav;
  const otherHref = isTeacher ? "/app" : "/teach";
  const otherLabel = isTeacher ? "Learner space" : "Teacher space";
  // Only offer a workspace switch the identity can actually enter.
  const canSwitch = isTeacher ? user.canLearn : user.canTeach;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-1 border-r border-outline-variant/30 bg-surface p-4 shadow-md md:flex">
        <div className="mb-4 flex items-center gap-3 px-2 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container/20">
            <span className="material-symbols-outlined text-primary">school</span>
          </div>
          <div>
            <h1 className="text-title-sm font-bold tracking-tight text-primary">LinguaLoop</h1>
            <p className="text-[10px] uppercase tracking-wider text-on-surface-variant/80">
              {isTeacher ? "Teacher Portal" : "Your English Journey"}
            </p>
          </div>
        </div>
        <NavLinks nav={nav} active={active} />
        <div className="mt-auto flex flex-col gap-2">
          {canSwitch && (
            <Link
              href={otherHref}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-label-caps font-semibold text-on-surface-variant hover:text-primary"
            >
              <span className="material-symbols-outlined text-[18px]">sync_alt</span> Switch workspace
            </Link>
          )}
          <div className="flex items-center gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-lowest/50 px-4 py-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tertiary-container text-label-caps font-bold text-on-primary">
              {user.name[0]?.toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-body-sm font-bold text-on-surface">{user.name}</div>
              <div className="text-[10px] uppercase tracking-wider text-on-surface-variant">{user.role}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-outline-variant/30 bg-white/70 px-6 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2 md:hidden">
            <span className="material-symbols-outlined text-primary">school</span>
            <span className="text-title-sm font-bold text-primary">LinguaLoop</span>
          </div>
          <p className="hidden text-body-sm text-on-surface-variant md:block">Welcome back, {user.name.split(" ")[0]} 👋</p>
          {canSwitch && (
            <Link
              href={otherHref}
              className="flex items-center gap-1.5 rounded-full bg-surface-container-high px-3 py-1.5 text-label-caps font-semibold text-on-surface-variant md:hidden"
            >
              <span className="material-symbols-outlined text-[16px]">sync_alt</span>
              {otherLabel}
            </Link>
          )}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
