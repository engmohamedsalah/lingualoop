"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { SystemAdminSessionUser } from "@lingualoop/types";
import { logoutAction } from "@/features/auth/actions";
import { Icon, type IconName } from "./icon";

const navigation: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/admin", label: "Overview", icon: "dashboard" },
  { href: "/admin/schools", label: "Schools", icon: "school" },
  { href: "/admin/classes", label: "Classes", icon: "classes" },
  { href: "/admin/users", label: "People", icon: "groups" },
  { href: "/admin/access", label: "Access", icon: "verified" },
  { href: "/admin/operations", label: "Operations", icon: "items" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AdminNavigation({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="System administration" className="flex flex-col gap-1">
      {navigation.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
            isActive(pathname, item.href)
              ? "bg-primary-container text-on-primary-container"
              : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
          }`}
        >
          <Icon name={item.icon} className="h-5 w-5" />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function Brand({ user }: { user: SystemAdminSessionUser }) {
  return (
    <>
      <div className="mb-5 flex items-center gap-3 px-2 py-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container/20 text-primary">
          <Icon name="school" className="h-6 w-6" />
        </span>
        <div>
          <p className="text-title-sm font-bold tracking-tight text-primary">LinguaLoop</p>
          <p className="text-[10px] uppercase tracking-[0.14em] text-on-surface-variant">System administration</p>
        </div>
      </div>
      <div className="mb-5 rounded-2xl border border-primary/15 bg-primary-container/10 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">System Admin</p>
        <p className="mt-1 truncate text-sm font-bold">{user.name}</p>
        <p className="truncate text-[11px] text-on-surface-variant">{user.email}</p>
      </div>
    </>
  );
}

export function SystemAdminShell({
  user,
  unreadNotificationCount,
  children,
}: {
  user: SystemAdminSessionUser;
  unreadNotificationCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/admin";
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutPending, startLogout] = useTransition();
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (mobileOpen) {
        setMobileOpen(false);
        menuTriggerRef.current?.focus();
      }
      setAccountOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  function logOut() {
    startLogout(async () => {
      await logoutAction();
      router.replace("/login");
    });
  }

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-outline-variant/30 bg-surface p-4 shadow-md md:block">
        <Brand user={user} />
        <AdminNavigation pathname={pathname} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button className="absolute inset-0 bg-on-surface/40" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-label="System navigation" className="absolute left-0 top-0 h-full w-[min(20rem,88vw)] overflow-y-auto bg-surface p-4 shadow-xl">
            <div className="flex justify-end">
              <button ref={closeRef} aria-label="Close menu" onClick={() => setMobileOpen(false)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-surface-container-high">
                <Icon name="close" className="h-6 w-6" />
              </button>
            </div>
            <Brand user={user} />
            <AdminNavigation pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-outline-variant/30 bg-white/90 px-4 py-2.5 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-3">
            <button ref={menuTriggerRef} aria-label="Open menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-surface-container-high md:hidden">
              <Icon name="menu" className="h-6 w-6" />
            </button>
            <div>
              <p className="text-sm font-bold">System Admin</p>
              <p className="hidden text-[11px] text-on-surface-variant sm:block">All schools and classes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/notifications" aria-label={`Notifications, ${unreadNotificationCount} unread`} className="relative flex min-h-11 min-w-11 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high hover:text-primary">
              <Icon name="notifications" className="h-5 w-5" />
              {unreadNotificationCount > 0 ? <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[9px] font-bold text-on-error">{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}</span> : null}
            </Link>
            <div className="relative">
              <button type="button" aria-label="Open account menu" aria-expanded={accountOpen} onClick={() => setAccountOpen((value) => !value)} className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/30 bg-white/70 px-2 py-1.5 hover:border-primary/30">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tertiary-container text-xs font-bold text-on-primary">{user.name[0]?.toUpperCase()}</span>
                <span className="hidden max-w-28 truncate text-sm font-semibold sm:block">{user.name}</span>
              </button>
              {accountOpen ? (
                <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-outline-variant/30 bg-white p-2 shadow-xl">
                  <div className="border-b border-outline-variant/20 px-3 py-2"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-[11px] text-on-surface-variant">{user.email}</p></div>
                  <Link role="menuitem" href="/account" onClick={() => setAccountOpen(false)} className="mt-1 flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-surface-container-high"><Icon name="account" className="h-4 w-4" /> Account</Link>
                  {user.membershipCount > 0 ? <Link role="menuitem" href="/choose-class" onClick={() => setAccountOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-surface-container-high"><Icon name="switch" className="h-4 w-4" /> Switch to a class perspective</Link> : null}
                  <button role="menuitem" type="button" disabled={logoutPending} onClick={logOut} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-error hover:bg-error-container/30 disabled:opacity-50"><Icon name="logout" className="h-4 w-4" /> {logoutPending ? "Logging out…" : "Log out"}</button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 md:px-6 md:pb-8">{children}</main>
      </div>

      <nav aria-label="Mobile system administration" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-outline-variant/30 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(70,47,35,0.08)] backdrop-blur-md md:hidden">
        {navigation.slice(0, 5).map((item) => <Link key={item.href} href={item.href} aria-current={isActive(pathname, item.href) ? "page" : undefined} className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${isActive(pathname, item.href) ? "text-primary" : "text-on-surface-variant"}`}><Icon name={item.icon} className="h-5 w-5" /><span className="max-w-full truncate">{item.label}</span></Link>)}
      </nav>
    </div>
  );
}
