"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function NavGestao({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const ativoRef = useRef<HTMLAnchorElement | null>(null);
  const ativo = (href: string) =>
    href === "/gestao" ? path === "/gestao" || path.startsWith("/gestao/inscricao") : path.startsWith(href);
  // no celular a barra rola de lado: deixa a aba atual sempre visível
  useEffect(() => {
    ativoRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [path]);
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto bg-white px-2 py-1.5 shadow-sm [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:rounded-xl sm:p-1">
      {links.map((l) => {
        const on = ativo(l.href);
        return (
          <Link key={l.href} href={l.href} ref={on ? ativoRef : undefined} aria-current={on ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium sm:py-1.5 ${
              on ? "bg-mata-700 text-white shadow-sm" : "text-slate-700 hover:bg-mata-50 hover:text-mata-800"}`}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
