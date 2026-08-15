import Link from "next/link";

export interface SectionNavigationItem {
  href: string;
  label: string;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SectionNavigation({
  label,
  pathname,
  items,
}: {
  label: string;
  pathname: string;
  items: SectionNavigationItem[];
}) {
  return (
    <nav aria-label={label} className="overflow-x-auto border-b border-outline-variant/20 bg-white/70 px-4 md:px-6">
      <div className="mx-auto flex w-full max-w-6xl gap-1 py-2">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`min-h-11 whitespace-nowrap rounded-xl px-4 py-2.5 text-body-sm font-semibold transition-colors ${
                active ? "bg-primary-container text-on-primary-container" : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
