import "server-only";
import { db } from "./db";
import type { Configuracao } from "./tipos";

export async function getConfig(): Promise<Configuracao> {
  const [c] = await db()<Configuracao[]>`
    select nome_evento, local_evento, data_inicio, data_fim, vagas, valor_onibus, janelas_grupos,
           lotes, prazo_pagamento_dias, email_contato, regras_texto
    from configuracao where id = 1`;
  if (!c) throw new Error("Configuração do evento não encontrada. Rode `npm run seed`.");
  return c;
}

/** Vagas ocupadas: inscrições enviadas que não foram rejeitadas/canceladas */
export async function vagasOcupadas(): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from inscricoes
    where status not in ('iniciada','rejeitada','cancelada')`;
  return r.n;
}
