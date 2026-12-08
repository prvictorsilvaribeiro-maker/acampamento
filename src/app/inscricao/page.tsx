import { getConfig } from "@/lib/config";
import { inscricaoComAcesso } from "@/lib/acesso";
import { formatarData, formatarReais, hojeBrasilia, loteVigente } from "@/lib/regras";
import { Wizard, type InscricaoWizard } from "./wizard";

export default async function PaginaInscricao(props: PageProps<"/inscricao">) {
  const sp = await props.searchParams;
  const cfg = await getConfig();
  const hoje = hojeBrasilia();
  const numero = Number(sp.n);
  const retomada = numero ? await inscricaoComAcesso(numero) : null;

  const lote = loteVigente(cfg, hoje);
  const publico = {
    nome_evento: cfg.nome_evento,
    local_evento: cfg.local_evento,
    data_inicio: cfg.data_inicio,
    data_fim: cfg.data_fim,
    valor_onibus: cfg.valor_onibus,
    janelas_grupos: cfg.janelas_grupos,
    regras_texto: cfg.regras_texto,
    email_contato: cfg.email_contato,
  };

  let inicial: InscricaoWizard | null = null;
  if (retomada) {
    const { token_hash: _omit, ...resto } = retomada as typeof retomada & { token_hash?: string };
    void _omit;
    inicial = resto;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div>
        <Wizard key={retomada?.numero ?? "novo"} cfg={publico} hoje={hoje} inicial={inicial} />
      </div>
      <aside className="space-y-4">
        <div className="cartao text-sm">
          <h3 className="font-semibold text-mata-800">{cfg.nome_evento}</h3>
          <p className="mt-1 text-slate-600">
            {cfg.local_evento} · {cfg.data_inicio.split("-").reverse().join("/")} a {cfg.data_fim.split("-").reverse().join("/")}
          </p>
          <h4 className="mt-4 text-xs font-semibold uppercase text-slate-500">Valores da inscrição</h4>
          <ul className="mt-2 space-y-1.5">
            {[...cfg.lotes].sort((x, y) => x.ate.localeCompare(y.ate)).map((l, k) => {
              const atual = lote?.lote === k + 1;
              const passou = hoje > l.ate;
              return (
                <li key={l.ate} className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${atual ? "bg-mata-50 font-semibold text-mata-800 ring-1 ring-mata-200" : passou ? "text-slate-400 line-through" : ""}`}>
                  <span>{k + 1}º lote · até {formatarData(l.ate)}</span>
                  <span>{formatarReais(l.valor)}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-slate-500">Ônibus (opcional): {formatarReais(cfg.valor_onibus)} ida e volta</p>
          <p className="mt-1 text-xs text-slate-500">O lote vale pela data de envio da inscrição.</p>
        </div>
      </aside>
    </div>
  );
}
