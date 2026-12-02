"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/inscricao", label: "Inscrição" },
  { href: "/inscritos", label: "Inscritos" },
  { href: "/gestao", label: "Gestão" },
];

export function Abas() {
  const path = usePathname();
  return (
    <nav className="mt-4 flex gap-1">
      {ABAS.map((a) => {
        const ativa = path === a.href || path.startsWith(`${a.href}/`);
        return (
          <Link
            key={a.href}
            href={a.href}
            className={`rounded-t-xl px-4 py-2.5 text-sm font-semibold transition ${
              ativa ? "bg-areia text-mata-800" : "text-mata-100 hover:bg-white/10"
            }`}
          >
            {a.label}
          </Link>
        );
      })}
    </nav>
  );
}
