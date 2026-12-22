import { exigirOrganizador } from "@/lib/auth";
import { sair } from "../actions";
import { NavGestao } from "./nav";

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
      <div className="sticky top-0 z-20 -mt-2 space-y-2 bg-areia/95 pt-2 pb-1 backdrop-blur sm:static sm:mt-0 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:space-y-0 sm:bg-transparent sm:p-0">
        <NavGestao links={links} />
        <form action={sair} className="hidden items-center gap-3 text-sm text-slate-600 sm:flex">
          <span>{org.nome}</span>
          <button className="btn-secundario py-1.5">Sair</button>
        </form>
      </div>
      {children}
      <form action={sair} className="flex items-center justify-center gap-3 pt-4 text-sm text-slate-500 sm:hidden">
        <span>{org.nome}</span>
        <button className="btn-secundario py-1.5">Sair</button>
      </form>
    </div>
  );
}
