import { exigirOrganizador } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { db } from "@/lib/db";
import { idadeNoAcampamento, valorTotal } from "@/lib/regras";
import { STATUS_LABEL, type Inscricao } from "@/lib/tipos";
import { Graficos, type LinhaGrafico } from "./cliente";

export default async function PaginaGraficos() {
  await exigirOrganizador();
  const cfg = await getConfig();
  const sql = db();
  const [{ temPag }] = await sql<{ temPag: boolean }[]>`select to_regclass('public.pagamentos') is not null as "temPag"`;
  const lista = await sql<(Inscricao & { pago: number; quarto_nome: string | null })[]>`
    select i.*, q.nome quarto_nome,
      ${temPag ? sql`(select coalesce(sum(p.valor), 0) from pagamentos p where p.inscricao_id = i.id)` : sql`0`}::float pago
    from inscricoes i left join quartos q on q.id = i.quarto_id
    where i.status <> 'iniciada'
    order by i.numero`;

  const linhas: LinhaGrafico[] = lista.map((i) => {
    const idade = idadeNoAcampamento(i.data_nascimento, cfg);
    const total = valorTotal(i);
    const s = i.saude ?? {};
    const junta = (...partes: (string | undefined | null)[]) => partes.map((x) => x?.trim()).filter(Boolean).join(" · ");
    const alergia = s.tem_alergia ? junta(`Alergia: ${junta((s.alergias_tipos ?? []).join(", "), s.alergias_descricao) || "sim"}`) : "";
    const condicao = junta((s.condicoes ?? []).join(", "), s.condicoes_outras);
    const pagavel = i.status === "aguardando_pagamento" || i.status === "confirmada";
    return {
      numero: i.numero,
      nome: i.nome ?? "(sem nome)",
      status: i.status,
      statusLabel: STATUS_LABEL[i.status],
      v: {
        faixa: i.faixa === "CONSELHEIRO" ? "Conselheiro" : i.faixa,
        gincana: i.faixa === "UMP" && i.gincana !== null ? (i.gincana ? "Sim" : "Não") : null,
        idade: idade === null ? null : `${idade} anos`,
        membro: i.grupo ? (i.grupo === 1 ? "Sim" : "Não") : null,
        grupo: i.grupo ? `Grupo ${i.grupo}` : null,
        sexo: i.sexo === "M" ? "Masculino" : i.sexo === "F" ? "Feminino" : null,
        transporte: i.transporte === "onibus" ? "Ônibus" : i.transporte === "proprio" ? "Por conta própria" : null,
        status: STATUS_LABEL[i.status],
        pagamento: !pagavel || total <= 0 ? null : i.pago >= total - 0.009 ? "100% pago" : i.pago > 0 ? "Pago em parte" : "Nada pago",
        lote: i.lote ? `Lote ${i.lote}` : null,
        saude: s.tem_alergia || (s.condicoes?.length ?? 0) > 0 || !!s.condicoes_outras?.trim() ? "Sim" : "Não",
        alimentacao: (s.restricoes_alimentares?.length ?? 0) > 0 || !!s.restricoes_outras ? "Sim" : "Não",
        atividade: s.restricao_atividade ? "Com restrição" : "Sem restrição",
        quarto: i.quarto_nome ? "Com quarto" : "Sem quarto",
      },
      // resumo mostrado na lista ao clicar numa fatia
      det: {
        saude: junta(alergia, condicao ? `Condição: ${condicao}` : ""),
        alimentacao: junta((s.restricoes_alimentares ?? []).join(", "), s.restricoes_outras),
        atividade: s.restricao_atividade ? s.restricao_atividade_descricao ?? "" : "",
        gincana: "",
      },
    };
  });

  return <Graficos linhas={linhas} />;
}
