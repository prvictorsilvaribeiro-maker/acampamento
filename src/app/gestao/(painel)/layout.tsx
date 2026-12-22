import Link from "next/link";
import { exigirOrganizador } from "@/lib/auth";
import { sair } from "../actions";

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const org = await exigirOrganizador();
  const links = [
    { href: "/gestao", label: "Inscrições" },
    { href: "/gestao/lista-espera", label: "Lista de espera" },
    { href: "/gestao/whatsapp", label: "Envios" },
    { href: "/gestao/graficos", label: "Gráficos" },
    { href: "/gestao/mensagens", label: "Mensagens" },
    { href: "/gestao/quartos", label: "Quartos" },
    { href: "/gestao/relatorios", label: "Planilhas e impressão" },
    ...(org.papel === "admin" ? [{ href: "/gestao/configuracao", label: "Configuração" }] : []),
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-mata-50 hover:text-mata-800">
              {l.label}
            </Link>
          ))}
        </nav>
        <form action={sair} className="flex items-center gap-3 text-sm text-slate-600">
          <span>{org.nome}</span>
          <button className="btn-secundario py-1.5">Sair</button>
        </form>
      </div>
      {children}
    </div>
  );
}
