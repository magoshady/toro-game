"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

function Pending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "animate-pulse opacity-60" : ""}>{children}</span>;
}

/** Nav link that highlights the current section and pulses while its page is loading. */
export function NavLink({
  href, children, className = "", activeClassName = "", match,
}: { href: string; children: React.ReactNode; className?: string; activeClassName?: string; match?: string }) {
  const path = usePathname();
  const active = path === href || path.startsWith(`${match ?? href}/`) || (match ? path.startsWith(match) : false);
  return (
    <Link href={href} className={`${className} ${active ? activeClassName : ""} active:scale-95 transition`} aria-current={active ? "page" : undefined}>
      <Pending>{children}</Pending>
    </Link>
  );
}
