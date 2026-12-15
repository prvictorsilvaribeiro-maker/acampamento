import "server-only";
import { db } from "./db";
import type { Configuracao } from "./tipos";

export async function getConfig(): Promise<Configuracao> {
  const [c] = await db()<Configuracao[]>`
    select nome_evento, local_evento, data_inicio, data_fim, vagas, valor_onibus, janelas_grupos,
           lotes, prazo_pagamento_dias, email_contato, regras_texto,
           -- lido via jsonb para não quebrar antes da migração do link do grupo
           coalesce(to_jsonb(configuracao)->>'link_grupo_whatsapp', '') as link_grupo_whatsapp,
           coalesce(to_jsonb(configuracao)->'mensagens', '{}'::jsonb) as mensagens
    from configuracao where id = 1`;
  if (!c) throw new Error("Configuração do evento não encontrada. Rode `npm run seed`.");
  return c;
}

/** Status que ocupam vaga (a lista de espera não ocupa) */
export const STATUS_OCUPAM_VAGA = ["aguardando_documentacao", "aguardando_aprovacao", "aguardando_pagamento", "confirmada"];

export async function vagasOcupadas(): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from inscricoes where status = any(${STATUS_OCUPAM_VAGA})`;
  return r.n;
}
