"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Glyph, type GlyphName } from "@/components/app/ui/Visuals";

export const NAV_ITEMS: ReadonlyArray<{
  label: string;
  href: string;
  icon: GlyphName;
  also: readonly string[];
}> = [
  { label: "Overview", href: "/dashboard", icon: "dashboard", also: [] },
  { label: "Account", href: "/account", icon: "shield", also: [] },
  { label: "Store", href: "/store", icon: "store", also: [] },
  { label: "Pay Later", href: "/checkout", icon: "card", also: ["/plan"] },
  { label: "Pool", href: "/pool", icon: "pool", also: [] },
  { label: "Shield", href: "/shield", icon: "eyeOff", also: [] },
  { label: "Records", href: "/records", icon: "activity", also: [] },
];

const LINK =
  "arche-eyebrow flex h-[34px] shrink-0 items-center gap-[6px] whitespace-nowrap px-[10px] text-[12px]! uppercase tracking-[0.04em] transition-colors duration-300";

function isActive(pathname: string, href: string, also: readonly string[]) {
  return [href, ...also].some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex min-w-0 items-center gap-[4px] overflow-x-auto">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href, item.also);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`${LINK} app-focus ${
                active
                  ? "bg-arche-accent text-white"
                  : "border-b border-dashed border-transparent text-black/60 hover:border-arche-line hover:text-black"
              }`}
            >
              <Glyph name={item.icon} size={13} className={active ? "text-white" : "text-arche-accent/80"} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinksFallback() {
  return (
    <ul className="flex min-w-0 items-center gap-[4px] overflow-x-auto">
      {NAV_ITEMS.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className={`${LINK} border-b border-dashed border-transparent text-black/60`}>
            <Glyph name={item.icon} size={13} className="text-arche-accent/80" />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
