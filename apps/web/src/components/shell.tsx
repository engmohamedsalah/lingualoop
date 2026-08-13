"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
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
  { href: "/teach/items", label: "Item Library", icon: "inventory_2" },
  { href: "/teach/lessons", label: "Lessons", icon: "auto_stories" },
  { href: "/teach/tests", label: "Tests", icon: "fact_check" },
  { href: "/teach/levels", label: "Levels", icon: "stairs" },
  { href: "/teach/settings", label: "Account", icon: "settings" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  if (href === "/teach") return pathname === "/teach";
  return pathname === href || pathname.startsWith(href + "/");
}

function NavLinks({ nav, pathname }: { nav: typeof learnerNav; pathname: string }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Primary">
      {nav.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-label-caps font-semibold transition-colors ${
              active ? "bg-primary-container text-on-primary-container" : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]" data-weight="fill">{item.icon}</span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarContent({ user, pathname, isTeacher, canSwitch, otherHref, otherLabel, onNavigate }: {
  user: SessionUser;
  pathname: string;
  isTeacher: boolean;
  canSwitch: boolean;
  otherHref: string;
  otherLabel: string;
  onNavigate?: () => void;
}) {
  const baseNav = isTeacher ? teacherNav : learnerNav;
  const nav = user.role === "admin" ? [...baseNav, { href: "/admin", label: "Admin", icon: "admin_panel_settings" }] : baseNav;

  return (
    <>
      <div className="mb-4 flex items-center gap-3 px-2 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container/20">
            <span className="material-symbols-outlined text-primary" data-weight="fill">school</span>
          </div>
        <div>
          <h1 className="text-title-sm font-bold tracking-tight text-primary">LinguaLoop</h1>
          <p className="text-[10px] uppercase tracking-wider text-on-surface-variant/80">
            {isTeacher ? "Teacher Portal" : "Your English Journey"}
          </p>
        </div>
      </div>
      <NavLinks nav={nav} pathname={pathname} />
      <div className="mt-auto flex flex-col gap-2">
        {canSwitch && (
          <Link
            href={otherHref}
            onClick={onNavigate}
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
    </>
  );
}

export function Shell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [menuOpen, setMenuOpen] = useState(false);

  const isTeacher = user.role === "teacher" || user.role === "admin";
  const otherHref = isTeacher ? "/app" : "/teach";
  const otherLabel = isTeacher ? "Learner space" : "Teacher space";
  const canSwitch = isTeacher ? user.canLearn : user.canTeach;

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-1 border-r border-outline-variant/30 bg-surface p-4 shadow-md md:flex">
        <SidebarContent user={user} pathname={pathname} isTeacher={isTeacher} canSwitch={canSwitch} otherHref={otherHref} otherLabel={otherLabel} />
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-on-surface/40 backdrop-blur-sm" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <aside className="absolute left-0 top-0 flex h-full w-72 flex-col gap-1 border-r border-outline-variant/30 bg-surface p-4 shadow-xl">
            <div className="flex justify-end">
              <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <SidebarContent
              user={user}
              pathname={pathname}
              isTeacher={isTeacher}
              canSwitch={canSwitch}
              otherHref={otherHref}
              otherLabel={otherLabel}
              onNavigate={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-outline-variant/30 bg-white/70 px-4 py-3 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high md:hidden"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <span className="material-symbols-outlined text-primary md:hidden">school</span>
            <span className="text-title-sm font-bold text-primary md:hidden">LinguaLoop</span>
            <p className="hidden text-body-sm text-on-surface-variant md:block">Welcome back, {user.name.split(" ")[0]} 👋</p>
          </div>
          {canSwitch && (
            <Link
              href={otherHref}
              className="flex items-center gap-1.5 rounded-full bg-surface-container-high px-3 py-1.5 text-label-caps font-semibold text-on-surface-variant"
            >
              <span className="material-symbols-outlined text-[16px]">sync_alt</span>
              {otherLabel}
            </Link>
          )}
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-6">{children}</main>
      </div>
    </div>
  );
}
