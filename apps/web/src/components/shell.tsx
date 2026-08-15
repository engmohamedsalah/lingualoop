"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { ScopedSessionUser } from "@lingualoop/types";
import { logoutAction } from "@/features/auth/actions";
import { Icon, type IconName } from "./icon";
import { SectionNavigation, type SectionNavigationItem } from "./section-navigation";

interface NavGroup {
  href: string;
  label: string;
  mobileLabel?: string;
  icon: IconName;
  prefixes: string[];
  children?: SectionNavigationItem[];
}

const learnerNav: NavGroup[] = [
  { href: "/app", label: "Home", icon: "home", prefixes: ["/app"] },
  {
    href: "/app/lessons",
    label: "Learn",
    icon: "lessons",
    prefixes: ["/app/lessons", "/app/study-plan", "/app/review", "/app/practice", "/app/capture"],
    children: [
      { href: "/app/lessons", label: "Lessons" },
      { href: "/app/study-plan", label: "Study plan" },
      { href: "/app/review", label: "Review" },
      { href: "/app/capture", label: "Add study session" },
    ],
  },
  { href: "/app/class", label: "My class", icon: "classes", prefixes: ["/app/class"] },
  {
    href: "/app/progress",
    label: "Progress",
    icon: "progress",
    prefixes: ["/app/progress", "/app/tests/history", "/app/leaderboard", "/app/challenges"],
    children: [
      { href: "/app/progress", label: "Skills" },
      { href: "/app/tests/history", label: "Test history" },
      { href: "/app/leaderboard", label: "Leaderboard" },
      { href: "/app/challenges", label: "Challenges" },
    ],
  },
  { href: "/app/messages", label: "Messages", icon: "send", prefixes: ["/app/messages"] },
];

const teacherNav: NavGroup[] = [
  { href: "/teach", label: "Home", icon: "home", prefixes: ["/teach"] },
  {
    href: "/teach/classes",
    label: "Class",
    icon: "classes",
    prefixes: ["/teach/classes", "/teach/students"],
    children: [
      { href: "/teach/classes", label: "Overview" },
      { href: "/teach/students", label: "Students" },
    ],
  },
  {
    href: "/teach/lessons",
    label: "Content",
    icon: "lessons",
    prefixes: ["/teach/lessons", "/teach/tests", "/teach/items"],
    children: [
      { href: "/teach/lessons", label: "Lessons" },
      { href: "/teach/tests", label: "Tests" },
      { href: "/teach/items", label: "Items" },
    ],
  },
  {
    href: "/teach/assignments",
    label: "Assignments",
    mobileLabel: "Assign",
    icon: "send",
    prefixes: ["/teach/assignments", "/teach/grading"],
    children: [
      { href: "/teach/assignments", label: "Assignments" },
      { href: "/teach/grading", label: "Grading" },
    ],
  },
  {
    href: "/teach/reports",
    label: "Insights",
    icon: "progress",
    prefixes: ["/teach/reports", "/teach/levels", "/teach/leaderboard", "/teach/challenges"],
    children: [
      { href: "/teach/reports", label: "Reports" },
      { href: "/teach/levels", label: "Levels" },
      { href: "/teach/leaderboard", label: "Leaderboard" },
      { href: "/teach/challenges", label: "Challenges" },
    ],
  },
  { href: "/teach/messages", label: "Messages", icon: "send", prefixes: ["/teach/messages"] },
];

function groupIsActive(pathname: string, group: NavGroup): boolean {
  if (group.href === "/app" || group.href === "/teach") return pathname === group.href;
  return group.prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function PrimaryNavigation({
  nav,
  pathname,
  onNavigate,
}: {
  nav: NavGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Primary">
      {nav.map((item) => {
        const active = groupIsActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-4 py-2.5 text-label-caps font-semibold transition-colors ${
              active
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
            }`}
          >
            <Icon name={item.icon} className="h-5 w-5 shrink-0" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarContent({
  user,
  pathname,
  nav,
  classContext,
  onNavigate,
}: {
  user: ScopedSessionUser;
  pathname: string;
  nav: NavGroup[];
  classContext: { schoolName: string; className: string };
  onNavigate?: () => void;
}) {
  const isTeacher = user.role === "teacher";
  return (
    <div className="flex min-h-full flex-col">
      <div className="mb-3 flex items-center gap-3 px-2 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container/20">
          <Icon name="school" className="h-6 w-6 text-primary" />
        </div>
        <div>
          <p className="text-title-sm font-bold tracking-tight text-primary">LinguaLoop</p>
          <p className="text-[10px] uppercase tracking-wider text-on-surface-variant/80">
            {isTeacher ? "Teacher portal" : "Your English journey"}
          </p>
        </div>
      </div>

      <Link
        href="/choose-class"
        onClick={onNavigate}
        className="mb-4 rounded-2xl border border-primary/15 bg-primary-container/10 px-4 py-3 transition-colors hover:border-primary/30 hover:bg-primary-container/15"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Current class</p>
        <p className="mt-1 truncate text-body-sm font-bold text-on-surface">{classContext.className}</p>
        <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
          {classContext.schoolName} · <span className="capitalize">{user.role}</span>
        </p>
      </Link>

      <PrimaryNavigation nav={nav} pathname={pathname} onNavigate={onNavigate} />
      <div className="mt-auto pt-6">
        <div className="flex items-center gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-lowest/50 px-4 py-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tertiary-container text-label-caps font-bold text-on-primary">
            {user.name[0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-body-sm font-bold text-on-surface">{user.name}</div>
            <div className="truncate text-[10px] text-on-surface-variant">{user.email}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MobilePrimaryNavigation({
  nav,
  pathname,
  onMore,
}: {
  nav: NavGroup[];
  pathname: string;
  onMore: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <nav aria-label="Mobile primary" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-outline-variant/30 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(70,47,35,0.08)] backdrop-blur-md md:hidden">
      {nav.slice(0, 4).map((item) => {
        const active = groupIsActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${active ? "text-primary" : "text-on-surface-variant"}`}
          >
            <Icon name={item.icon} className="h-5 w-5" />
            <span className="max-w-full truncate">{item.mobileLabel ?? item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        aria-label="More navigation"
        onClick={(event) => onMore(event.currentTarget)}
        className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold text-on-surface-variant"
      >
        <Icon name="menu" className="h-5 w-5" />
        <span>More</span>
      </button>
    </nav>
  );
}

export function Shell({
  user,
  classContext,
  unreadNotificationCount,
  children,
}: {
  user: ScopedSessionUser;
  classContext: { schoolName: string; className: string };
  unreadNotificationCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutPending, startLogout] = useTransition();
  const menuDialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const menuReturnFocusRef = useRef<HTMLButtonElement | null>(null);

  const isTeacher = user.role === "teacher";
  const nav = isTeacher ? teacherNav : learnerNav;
  const activeGroup = useMemo(() => nav.find((group) => groupIsActive(pathname, group)), [nav, pathname]);

  function openMenu(trigger: HTMLButtonElement) {
    menuReturnFocusRef.current = trigger;
    setMenuOpen(true);
  }

  function closeMenu() {
    setMenuOpen(false);
    menuReturnFocusRef.current?.focus();
  }

  useEffect(() => {
    if (!menuOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Tab" && menuOpen) {
        const focusable = menuDialogRef.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
        if (focusable?.length) {
          const first = focusable.item(0);
          const last = focusable.item(focusable.length - 1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (event.key !== "Escape") return;
      if (menuOpen) closeMenu();
      if (accountOpen) {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [accountOpen, menuOpen]);

  function logOut() {
    startLogout(async () => {
      await logoutAction();
      router.replace("/login");
    });
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-outline-variant/30 bg-surface p-4 shadow-md md:block">
        <SidebarContent user={user} pathname={pathname} nav={nav} classContext={classContext} />
      </aside>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" className="absolute inset-0 cursor-default bg-on-surface/40 backdrop-blur-sm" onClick={closeMenu} aria-label="Close navigation" />
          <aside ref={menuDialogRef} role="dialog" aria-modal="true" aria-label="Navigation" className="absolute left-0 top-0 h-full w-[min(20rem,88vw)] overflow-y-auto overscroll-contain border-r border-outline-variant/30 bg-surface p-4 shadow-xl">
            <div className="flex justify-end">
              <button ref={closeButtonRef} onClick={closeMenu} aria-label="Close menu" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high">
                <Icon name="close" className="h-6 w-6" />
              </button>
            </div>
            <SidebarContent user={user} pathname={pathname} nav={nav} classContext={classContext} onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-outline-variant/30 bg-white/85 px-4 py-2.5 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={(event) => openMenu(event.currentTarget)}
              aria-label="Open menu"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high md:hidden"
            >
              <Icon name="menu" className="h-6 w-6" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-body-sm font-bold text-on-surface">{classContext.className}</p>
              <p className="hidden truncate text-[11px] text-on-surface-variant sm:block">{classContext.schoolName} · <span className="capitalize">{user.role}</span></p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/notifications" aria-label={`Notifications, ${unreadNotificationCount} unread`} className="relative flex min-h-11 min-w-11 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high hover:text-primary">
              <Icon name="notifications" className="h-5 w-5" />
              {unreadNotificationCount > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[9px] font-bold text-on-error">
                  {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
                </span>
              ) : null}
            </Link>

            <div className="relative">
              <button
                ref={accountTriggerRef}
                type="button"
                aria-label="Open account menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((open) => !open)}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/30 bg-white/70 px-2 py-1.5 hover:border-primary/30"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tertiary-container text-label-caps font-bold text-on-primary">{user.name[0]?.toUpperCase()}</span>
                <span className="hidden max-w-28 truncate text-body-sm font-semibold sm:block">{user.name.split(" ")[0]}</span>
              </button>
              {accountOpen ? (
                <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-outline-variant/30 bg-white p-2 shadow-xl">
                  <div className="border-b border-outline-variant/20 px-3 py-2">
                    <p className="truncate text-body-sm font-semibold">{user.name}</p>
                    <p className="truncate text-[11px] text-on-surface-variant">{user.email}</p>
                  </div>
                  <Link role="menuitem" href="/account" onClick={() => setAccountOpen(false)} className="mt-1 flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-body-sm font-semibold hover:bg-surface-container-high">
                    <Icon name="account" className="h-4 w-4" /> Account
                  </Link>
                  <Link role="menuitem" href="/choose-class" onClick={() => setAccountOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-body-sm font-semibold hover:bg-surface-container-high">
                    <Icon name="switch" className="h-4 w-4" /> Change class or role
                  </Link>
                  {user.platformRole === "system_admin" ? (
                    <Link role="menuitem" href="/admin" onClick={() => setAccountOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-body-sm font-semibold hover:bg-surface-container-high">
                      <Icon name="school" className="h-4 w-4" /> Administration
                    </Link>
                  ) : null}
                  <button role="menuitem" type="button" onClick={logOut} disabled={logoutPending} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-body-sm font-semibold text-error hover:bg-error-container/30 disabled:opacity-50">
                    <Icon name="logout" className="h-4 w-4" /> {logoutPending ? "Logging out…" : "Log out"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {activeGroup?.children ? <SectionNavigation label={activeGroup.label} pathname={pathname} items={activeGroup.children} /> : null}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24 md:px-6 md:pb-8">{children}</main>
      </div>

      <MobilePrimaryNavigation nav={nav} pathname={pathname} onMore={openMenu} />
    </div>
  );
}
