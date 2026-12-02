import { exigirOrganizador } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { FormConfig, FormOrganizador, BotaoDesativar, BotaoApagarSaude } from "./cliente";

export default async function Configuracao() {
  const eu = await exigirOrganizador("admin");
  const cfg = await getConfig();
  const orgs = await db()<{ id: string; nome: string; email: string; papel: string; ativo: boolean }[]>`
    select id, nome, email, papel, ativo from organizadores order by ativo desc, nome`;
  return (
    <div className="space-y-5">
      <FormConfig cfg={cfg} />
      <section className="cartao space-y-4">
        <h2 className="text-lg font-bold">Organizadores com acesso à Gestão</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {orgs.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-2 py-2">
              <span className={o.ativo ? "" : "text-slate-400 line-through"}>
                <b>{o.nome}</b> · {o.email} · {o.papel === "admin" ? "Administrador" : "Organizador"}
              </span>
              {o.ativo && o.id !== eu.id && <BotaoDesativar id={o.id} />}
            </li>
          ))}
        </ul>
        <FormOrganizador />
      </section>
      <section className="cartao space-y-2">
        <h2 className="text-lg font-bold">Depois do acampamento (LGPD)</h2>
        <p className="text-sm text-slate-600">
          Apaga as fichas de saúde e os arquivos de autorização de viagem de todas as inscrições. Faça isso até 30 dias após o
          acampamento, depois de destruir as cópias impressas.
        </p>
        <BotaoApagarSaude />
      </section>
    </div>
  );
}
