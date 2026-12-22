import { exigirOrganizador } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { urlBase } from "@/lib/acesso";
import { formatarData, formatarReais, LEMBRETE_DOC_FOTO, prazoPagamento } from "@/lib/regras";
import { MODELOS_PADRAO, TITULOS_MODELO, VARIAVEIS, modeloDe, type TipoModelo } from "@/lib/mensagens";
import { EditorModelo } from "./cliente";

export default async function Mensagens() {
  const org = await exigirOrganizador();
  const cfg = await getConfig();
  const base = await urlBase();
  // dados fictícios só para a pré-visualização
  const exemplo = (menor: boolean): Record<string, string> => ({
    nome: menor ? "Ana" : "Lucas",
    acampante: "Lucas Almeida Souza",
    inscricao: menor ? "nº 1044 de Lucas Almeida Souza" : "nº 1044",
    numero: "1044",
    evento: cfg.nome_evento,
    valor_total: formatarReais(500),
    detalhe_valor: `(inscrição ${formatarReais(450)} + ônibus ${formatarReais(50)})`,
    prazo: formatarData(prazoPagamento({ whatsapp_cobranca_em: null }, cfg)),
    data_saida: formatarData(cfg.data_inicio),
    data_retorno: formatarData(cfg.data_fim),
    local: cfg.local_evento,
    lembrete_documento: menor ? "" : LEMBRETE_DOC_FOTO,
    link_comprovante: `${base}/api/comprovante/1044?c=…`,
    link_grupo: cfg.link_grupo_whatsapp,
    repasse: menor ? " (repasse para Lucas entrar)" : "",
    link_inscricao: `${base}/inscritos/1044`,
    email_contato: cfg.email_contato,
  });
  const tipos: TipoModelo[] = ["espera", "cobranca", "lembrete", "confirmacao", "alocacao", "rejeicao"];
  const admin = org.papel === "admin";
  return (
    <div className="space-y-5">
      <section className="cartao space-y-2 text-sm">
        <h2 className="text-lg font-bold">Mensagens padrão</h2>
        <p className="text-slate-600">
          Estes são os textos que o app monta para cada inscrição. {admin ? "Altere e salve: as próximas mensagens já saem com o texto novo." : "Só administradores podem alterar."}{" "}
          As palavras entre chaves, como <code>{"{nome}"}</code>, são trocadas pelos dados de cada inscrição.
        </p>
        <details className="rounded-lg bg-slate-50 p-3">
          <summary className="cursor-pointer font-medium">Variáveis disponíveis</summary>
          <ul className="mt-2 space-y-1">
            {VARIAVEIS.map((v) => (
              <li key={v.nome}>
                <code className="rounded bg-white px-1">{`{${v.nome}}`}</code> {v.descricao}
                {v.linha && <span className="text-slate-500"> · se vazia, a linha inteira some</span>}
              </li>
            ))}
          </ul>
        </details>
      </section>
      {tipos.map((t) => (
        <EditorModelo key={t} tipo={t} titulo={TITULOS_MODELO[t].titulo} quando={TITULOS_MODELO[t].quando}
          texto={modeloDe(t, cfg.mensagens)} padrao={MODELOS_PADRAO[t]} personalizado={!!cfg.mensagens?.[t]}
          exemploMaior={exemplo(false)} exemploMenor={exemplo(true)} podeEditar={admin} />
      ))}
    </div>
  );
}
