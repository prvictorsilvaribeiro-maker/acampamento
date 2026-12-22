import Link from "next/link";
import { db } from "@/lib/db";
import { STATUS_OCUPAM_VAGA, getConfig } from "@/lib/config";
import { formatarReais, idadeNoAcampamento, precisaAutorizacaoViagem, valorTotal } from "@/lib/regras";
import { STATUS_COR, STATUS_LABEL, TRANSPORTE_LABEL, type Inscricao, type Status } from "@/lib/tipos";

type Linha = Inscricao & { quarto_nome: string | null; docs_viagem: number; comprovantes: number; pago: number };

export default async function PainelInscricoes(props: PageProps<"/gestao">) {
  const sp = await props.searchParams;
  const f = {
    status: typeof sp.status === "string" ? sp.status : "",
    grupo: typeof sp.grupo === "string" ? sp.grupo : "",
    faixa: typeof sp.faixa === "string" ? sp.faixa : "",
    sexo: typeof sp.sexo === "string" ? sp.sexo : "",
    transporte: typeof sp.transporte === "string" ? sp.transporte : "",
    q: typeof sp.q === "string" ? sp.q.trim() : "",
    pagamento: typeof sp.pagamento === "string" ? sp.pagamento : "",
  };
  const cfg = await getConfig();
  const sql = db();
  const contagem = await sql<{ status: Status; n: number; total: number }[]>`
    select status, count(*)::int n,
      coalesce(sum(coalesce(valor_inscricao,0) + coalesce(valor_onibus,0) + valor_ajuste), 0)::float total
    from inscricoes group by status`;
  const por = Object.fromEntries(contagem.map((c) => [c.status, c])) as Partial<Record<Status, { n: number; total: number }>>;
  const ocupadas = (STATUS_OCUPAM_VAGA as Status[])
    .reduce((s, k) => s + (por[k]?.n ?? 0), 0);

  const [{ n: linhasZap }] = await sql<{ n: number }[]>`
    select count(*)::int n from inscricoes
    where (status = 'aguardando_pagamento' and whatsapp_cobranca_em is null) or (status = 'confirmada' and whatsapp_confirmacao_em is null)
       or (status = 'lista_espera' and whatsapp_espera_em is null)`;

  // a tabela de pagamentos só existe depois da migração; até lá tudo conta como 0
  const [{ temPag }] = await sql<{ temPag: boolean }[]>`select to_regclass('public.pagamentos') is not null as "temPag"`;
  const pagoSql = temPag ? sql`(select coalesce(sum(p.valor), 0) from pagamentos p where p.inscricao_id = i.id)` : sql`0`;
  const totalSql = sql`(coalesce(i.valor_inscricao,0) + coalesce(i.valor_onibus,0) + i.valor_ajuste)`;
  const [{ recebido }] = temPag
    ? await sql<{ recebido: number }[]>`select coalesce(sum(valor), 0)::float recebido from pagamentos`
    : [{ recebido: 0 }];
  const q = f.q ? `%${f.q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()}%` : null;
  const qDig = f.q.replace(/\D/g, "");
  const linhas = await sql<Linha[]>`
    select i.*, q.nome quarto_nome,
      (select count(*)::int from documentos d where d.inscricao_id = i.id and d.tipo = 'autorizacao_viagem') docs_viagem,
      (select count(*)::int from documentos d where d.inscricao_id = i.id and d.tipo = 'comprovante_pagamento') comprovantes,
      ${pagoSql}::float pago
    from inscricoes i left join quartos q on q.id = i.quarto_id
    where true
      ${f.status ? sql`and i.status = ${f.status}` : f.status === "" ? sql`and i.status <> 'iniciada'` : sql``}
      ${f.grupo ? sql`and i.grupo = ${Number(f.grupo)}` : sql``}
      ${f.faixa ? sql`and i.faixa = ${f.faixa}` : sql``}
      ${f.sexo ? sql`and i.sexo = ${f.sexo}` : sql``}
      ${f.transporte ? sql`and i.transporte = ${f.transporte}` : sql``}
      ${f.pagamento === "nao_quitadas" ? sql`and i.status in ('aguardando_pagamento','confirmada') and ${pagoSql} < ${totalSql}`
        : f.pagamento === "parcial" ? sql`and i.status in ('aguardando_pagamento','confirmada') and ${pagoSql} > 0 and ${pagoSql} < ${totalSql}`
        : f.pagamento === "nenhum" ? sql`and i.status in ('aguardando_pagamento','confirmada') and ${pagoSql} = 0`
        : f.pagamento === "quitadas" ? sql`and i.status in ('aguardando_pagamento','confirmada') and ${pagoSql} >= ${totalSql}`
        : sql``}
      ${q ? sql`and (i.nome_busca like ${q} or i.numero::text = ${f.q} ${qDig.length >= 3 ? sql`or i.cpf like ${"%" + qDig + "%"}` : sql``})` : sql``}
    order by
      case i.status when 'aguardando_aprovacao' then 0 when 'aguardando_documentacao' then 1 when 'aguardando_pagamento' then 2
        when 'lista_espera' then 3 else 4 end,
      i.enviada_em nulls last, i.numero`;

  const cards: { rotulo: string; valor: string; detalhe?: string; href?: string; destaque?: boolean }[] = [
    { rotulo: "Vagas ocupadas", valor: `${ocupadas} / ${cfg.vagas}` },
    { rotulo: "Para aprovar", valor: String(por.aguardando_aprovacao?.n ?? 0), href: "/gestao?status=aguardando_aprovacao", destaque: !!por.aguardando_aprovacao?.n },
    { rotulo: "Lista de espera", valor: String(por.lista_espera?.n ?? 0), href: "/gestao/lista-espera" },
    { rotulo: "Aguardando documentação", valor: String(por.aguardando_documentacao?.n ?? 0), href: "/gestao?status=aguardando_documentacao" },
    { rotulo: "Aguardando pagamento", valor: String(por.aguardando_pagamento?.n ?? 0), detalhe: formatarReais(por.aguardando_pagamento?.total), href: "/gestao?status=aguardando_pagamento" },
    { rotulo: "Confirmadas", valor: String(por.confirmada?.n ?? 0), detalhe: formatarReais(por.confirmada?.total), href: "/gestao?status=confirmada" },
    { rotulo: "Recebido (pagamentos)", valor: formatarReais(recebido), href: "/gestao?pagamento=nao_quitadas" },
    { rotulo: "Mensagens a enviar", valor: String(linhasZap), href: "/gestao/whatsapp", destaque: linhasZap > 0 },
    { rotulo: "Formulários não concluídos", valor: String(por.iniciada?.n ?? 0), href: "/gestao?status=iniciada" },
  ];

  const filtrosAtivos = (["status", "grupo", "faixa", "sexo", "transporte", "pagamento"] as const).filter((k) => f[k]).length;
  const pendencias = (i: Linha) => {
    const pend: string[] = [];
    if (precisaAutorizacaoViagem(i, cfg)) pend.push(i.docs_viagem ? "Viagem enviada" : "Sem autorização de viagem");
    if (i.grupo === 2 && i.status === "aguardando_aprovacao") pend.push("Validar vínculo G2");
    if (i.status === "aguardando_pagamento" && !i.whatsapp_cobranca_em) pend.push("Cobrança não enviada");
    if (i.status === "confirmada" && !i.whatsapp_confirmacao_em) pend.push("Confirmação não enviada");
    return pend;
  };

  const sel = (nome: keyof typeof f, opcoes: [string, string][], rotulo: string) => (
    <label className="text-xs">
      <span className="mb-1 block font-medium text-slate-600">{rotulo}</span>
      <select name={nome} defaultValue={f[nome]} className="campo py-2 text-sm">
        <option value="">Todos</option>
        {opcoes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="order-2 -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:order-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {cards.map((c) => {
          const conteudo = (
            <>
              <p className="text-xs text-slate-500">{c.rotulo}</p>
              <p className={`mt-1 break-words text-lg font-bold leading-tight ${c.destaque ? "text-sky-700" : ""}`}>{c.valor}</p>
              {c.detalhe && <p className="mt-0.5 text-sm font-medium text-slate-600">{c.detalhe}</p>}
            </>
          );
          return c.href ? (
            <Link key={c.rotulo} href={c.href} className="w-36 min-w-0 shrink-0 snap-start rounded-2xl bg-white p-3 shadow-sm hover:ring-2 hover:ring-mata-200 sm:w-auto sm:p-4">{conteudo}</Link>
          ) : (
            <div key={c.rotulo} className="w-36 min-w-0 shrink-0 snap-start rounded-2xl bg-white p-3 shadow-sm sm:w-auto sm:p-4">{conteudo}</div>
          );
        })}
      </div>

      <form className="cartao order-1 grid gap-3 p-3 sm:order-2 sm:grid-cols-3 sm:p-5 lg:grid-cols-9 lg:items-end">
        <div className="flex gap-2 sm:col-span-3 lg:col-span-2">
          <label className="min-w-0 flex-1 text-xs">
            <span className="mb-1 hidden font-medium text-slate-600 sm:block">Buscar</span>
            <input name="q" type="search" defaultValue={f.q} placeholder="Buscar nome, nº ou CPF" className="campo py-2 text-sm" />
          </label>
          <button className="btn-primario self-end px-4 py-2 sm:hidden" aria-label="Buscar">Buscar</button>
        </div>
        <input id="mais-filtros" type="checkbox" className="peer hidden" defaultChecked={filtrosAtivos > 0} />
        <label htmlFor="mais-filtros" className="flex cursor-pointer items-center justify-between text-sm font-medium text-mata-700 sm:hidden">
          <span>Filtros{filtrosAtivos ? ` (${filtrosAtivos} ativo${filtrosAtivos > 1 ? "s" : ""})` : ""}</span>
          <span className="text-xs text-slate-500">▾</span>
        </label>
        <div className="hidden grid-cols-2 gap-3 peer-checked:grid sm:contents">
          {sel("status", Object.entries(STATUS_LABEL), "Status")}
          {sel("grupo", [["1", "Grupo 1"], ["2", "Grupo 2"], ["3", "Grupo 3"]], "Grupo")}
          {sel("faixa", [["UPA", "UPA"], ["UMP", "UMP"], ["CONSELHEIRO", "Conselheiros"]], "Faixa")}
          {sel("sexo", [["M", "Masculino"], ["F", "Feminino"]], "Sexo")}
          {sel("transporte", Object.entries(TRANSPORTE_LABEL), "Transporte")}
          {sel("pagamento", [["nao_quitadas", "Não 100% pagas"], ["parcial", "Pagas em parte"], ["nenhum", "Nada pago"], ["quitadas", "100% pagas"]], "Pagamento")}
          <div className="col-span-2 flex gap-2 sm:col-span-1">
            <button className="btn-primario flex-1 py-2">Filtrar</button>
            {filtrosAtivos > 0 && <Link href="/gestao" className="btn-secundario py-2 sm:hidden">Limpar</Link>}
          </div>
        </div>
      </form>

      <ul className="order-3 space-y-2 sm:hidden">
        {linhas.length === 0 && <li className="cartao text-center text-sm text-slate-500">Nenhuma inscrição com esses filtros.</li>}
        {linhas.map((i) => {
          const idade = idadeNoAcampamento(i.data_nascimento, cfg);
          const pend = pendencias(i);
          const pct = ["aguardando_pagamento", "confirmada"].includes(i.status) && valorTotal(i) > 0
            ? Math.min(100, Math.round((i.pago / valorTotal(i)) * 100)) : null;
          return (
            <li key={i.id}>
              <Link href={`/gestao/inscricao/${i.numero}`} className="block rounded-2xl bg-white p-3 shadow-sm active:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-mata-800">{i.nome ?? i.email}</span>
                    <span className="block text-xs text-slate-500">
                      nº {i.numero} · {i.faixa ?? "—"} · {i.sexo === "F" ? "Fem." : i.sexo === "M" ? "Masc." : "—"}{idade !== null ? ` · ${idade} anos` : ""} · G{i.grupo ?? "—"}
                      {i.transporte === "onibus" ? " · Ônibus" : ""}{i.quarto_nome ? ` · ${i.quarto_nome}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_COR[i.status]}`}>{STATUS_LABEL[i.status]}</span>
                </div>
                {(i.enviada_em || pend.length > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    {i.enviada_em && <span className="font-medium text-slate-700">{formatarReais(valorTotal(i))}</span>}
                    {pct !== null && (
                      <span className={`font-medium ${pct >= 100 ? "text-emerald-700" : pct > 0 ? "text-amber-700" : "text-slate-400"}`}>· {pct}% pago</span>
                    )}
                    {pend.map((p) => <span key={p} className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">{p}</span>)}
                  </div>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="order-3 hidden overflow-x-auto rounded-2xl bg-white shadow-sm sm:block">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Nº</th>
              <th className="px-3 py-2.5">Acampante</th>
              <th className="px-3 py-2.5">Idade</th>
              <th className="px-3 py-2.5">Grupo</th>
              <th className="px-3 py-2.5">Transporte</th>
              <th className="px-3 py-2.5">Pendências</th>
              <th className="px-3 py-2.5">Valor</th>
              <th className="px-3 py-2.5">Quarto</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-slate-500">Nenhuma inscrição com esses filtros.</td></tr>
            )}
            {linhas.map((i) => {
              const idade = idadeNoAcampamento(i.data_nascimento, cfg);
              const pend = pendencias(i);
              return (
                <tr key={i.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-mono text-xs">{i.numero}</td>
                  <td className="px-3 py-2.5">
                    <Link href={`/gestao/inscricao/${i.numero}`} className="font-medium text-mata-800 hover:underline">{i.nome ?? i.email}</Link>
                    <span className="block text-xs text-slate-500">{i.faixa ?? "—"} · {i.sexo === "F" ? "Fem." : i.sexo === "M" ? "Masc." : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">{idade ?? "—"}</td>
                  <td className="px-3 py-2.5">{i.grupo ?? "—"}</td>
                  <td className="px-3 py-2.5">{i.transporte ? TRANSPORTE_LABEL[i.transporte] : "—"}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {pend.map((p) => <span key={p} className="mr-1 mb-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">{p}</span>)}
                  </td>
                  <td className="px-3 py-2.5">
                    {i.enviada_em ? formatarReais(valorTotal(i)) : "—"}
                    {["aguardando_pagamento", "confirmada"].includes(i.status) && valorTotal(i) > 0 && (() => {
                      const pct = Math.min(100, Math.round((i.pago / valorTotal(i)) * 100));
                      return (
                        <span className={`mt-0.5 block text-xs font-medium ${pct >= 100 ? "text-emerald-700" : pct > 0 ? "text-amber-700" : "text-slate-400"}`}>
                          {pct}% pago
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-2.5">{i.quarto_nome ?? "—"}</td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COR[i.status]}`}>{STATUS_LABEL[i.status]}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="order-4 text-xs text-slate-500">{linhas.length} inscrição(ões). Sem filtro de status, os formulários não concluídos ficam ocultos.</p>
    </div>
  );
}
