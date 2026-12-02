import { db } from "@/lib/db";
import type { Quarto } from "@/lib/tipos";

export default async function Relatorios() {
  const quartos = await db()<Quarto[]>`select * from quartos order by sexo, nome`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="cartao space-y-3">
        <h2 className="text-lg font-bold">Planilha (Excel)</h2>
        <p className="text-sm text-slate-600">Um arquivo .xlsx com uma aba para cada uso:</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li><b>Inscrições</b>: todos os dados cadastrais, status e valores</li>
          <li><b>Ônibus</b>: lista de embarque com contato do responsável e situação da autorização</li>
          <li><b>Quartos</b>: quem fica em cada quarto</li>
          <li><b>Saúde</b>: alergias, medicações e condições (equipe de saúde)</li>
          <li><b>Cozinha</b>: restrições e alergias alimentares</li>
          <li><b>Pagamentos</b>: valores, lote, data de aprovação e de confirmação</li>
        </ul>
        <form action="/api/gestao/planilha" className="flex flex-wrap items-end gap-2">
          <label className="text-xs">
            <span className="rotulo">Incluir</span>
            <select name="incluir" className="campo py-2 text-sm" defaultValue="ativas">
              <option value="ativas">Inscrições enviadas (sem rejeitadas/canceladas)</option>
              <option value="confirmadas">Somente confirmadas</option>
              <option value="todas">Todas, inclusive não concluídas</option>
            </select>
          </label>
          <button className="btn-primario py-2">Baixar planilha</button>
        </form>
        <p className="text-xs text-slate-500">A aba Saúde contém dados sensíveis: compartilhe só com a equipe de saúde e apague as cópias depois do acampamento.</p>
      </section>

      <section className="cartao space-y-3">
        <h2 className="text-lg font-bold">Impressão de documentos</h2>
        <p className="text-sm text-slate-600">Gera um único PDF, em ordem alfabética, pronto para imprimir.</p>
        <form action="/api/gestao/impressao" target="_blank" className="space-y-3">
          <label className="block text-xs">
            <span className="rotulo">Quem</span>
            <select name="conjunto" className="campo py-2 text-sm" defaultValue="confirmadas">
              <option value="confirmadas">Todos os confirmados</option>
              <option value="onibus">Confirmados que vão de ônibus</option>
              <option value="ativas">Todos aprovados ou confirmados</option>
              {quartos.map((q) => <option key={q.id} value={`quarto:${q.id}`}>Quarto: {q.nome}</option>)}
            </select>
          </label>
          <fieldset className="space-y-1 text-sm">
            <legend className="rotulo">Documentos</legend>
            <label className="flex gap-2"><input type="checkbox" name="docs" value="termo" defaultChecked className="accent-mata-700" /> Termo de autorização/responsabilidade</label>
            <label className="flex gap-2"><input type="checkbox" name="docs" value="ficha" defaultChecked className="accent-mata-700" /> Ficha de saúde</label>
            <label className="flex gap-2"><input type="checkbox" name="docs" value="viagem" defaultChecked className="accent-mata-700" /> Autorização de viagem (gov.br) enviada</label>
            <label className="flex gap-2"><input type="checkbox" name="capa" value="1" className="accent-mata-700" /> Folha de capa por acampante</label>
          </fieldset>
          <button className="btn-primario">Gerar PDF para impressão</button>
          <p className="text-xs text-slate-500">
            A cópia impressa da autorização gov.br serve para a pasta do ônibus; o arquivo original com a assinatura digital continua guardado no sistema.
          </p>
        </form>
      </section>
    </div>
  );
}
