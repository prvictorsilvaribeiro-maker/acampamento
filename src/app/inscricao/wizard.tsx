"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Configuracao, Inscricao, Medicacao, Saude } from "@/lib/tipos";
import {
  CONDICOES, PARENTESCOS, RESTRICOES, TIPOS_ALERGIA, VINCULOS_GRUPO2,
} from "@/lib/tipos";
import {
  IDADE_MINIMA, dataBrParaIso, formatarData, formatarReais, idadeEm, opcoesFaixa, precisaAutorizacaoViagem, situacaoJanela,
} from "@/lib/regras";
import { textoAutorizacao, textoDeclaracaoFicha, textoPrivacidade } from "@/lib/termos";
import { Aviso, AvisoDocFoto, Campo, Chips, Opcoes, SimNao, mascaraCpf, mascaraData, mascaraTelefone } from "@/components/ui";
import { concluirInscricao, iniciarInscricao, salvarEtapa } from "./actions";
import { FluxoViagem } from "@/components/fluxo-viagem";

export type InscricaoWizard = Omit<Inscricao, "token_hash">;
type CfgPublica = Pick<
  Configuracao,
  "nome_evento" | "local_evento" | "data_inicio" | "data_fim" | "valor_onibus" | "janelas_grupos" | "regras_texto" | "email_contato"
>;

const ETAPAS = [
  { chave: "inicio", titulo: "Boas-vindas" },
  { chave: "grupo", titulo: "Grupo" },
  { chave: "pessoais", titulo: "Quem vai" },
  { chave: "contato", titulo: "Contato" },
  { chave: "participacao", titulo: "Participação" },
  { chave: "responsavel", titulo: "Responsável" },
  { chave: "saude1", titulo: "Saúde e alergias" },
  { chave: "saude2", titulo: "Remédios" },
  { chave: "saude3", titulo: "Cuidados" },
  { chave: "termos", titulo: "Termos e envio" },
  { chave: "viagem", titulo: "Autorização de viagem" },
  { chave: "fim", titulo: "Pronto" },
] as const;

function inicialDe(i: InscricaoWizard | null) {
  return {
    email: i?.email ?? "",
    grupo: i?.grupo ?? null,
    vinculo_grupo2: i?.vinculo_grupo2 ?? "",
    vinculo_nome: i?.vinculo_nome ?? "",
    visitante: i?.visitante ?? null,
    convidado_por: i?.convidado_por ?? "",
    nome: i?.nome ?? "",
    sexo: i?.sexo ?? null,
    data_nascimento: i?.data_nascimento ?? "",
    nascimento_txt: i?.data_nascimento ? i.data_nascimento.split("-").reverse().join("/") : "",
    cpf: i?.cpf ? mascaraCpf(i.cpf) : "",
    telefone: i?.telefone ? mascaraTelefone(i.telefone) : "",
    faixa: i?.faixa ?? null,
    gincana: i?.gincana ?? null,
    transporte: i?.transporte ?? null,
    resp_nome: i?.resp_nome ?? "",
    resp_cpf: i?.resp_cpf ? mascaraCpf(i.resp_cpf) : "",
    resp_parentesco: i?.resp_parentesco ?? "",
    resp_telefone: i?.resp_telefone ? mascaraTelefone(i.resp_telefone) : "",
    resp_email: i?.resp_email ?? "",
    emergencia_nome: i?.emergencia_nome ?? "",
    emergencia_telefone: i?.emergencia_telefone ? mascaraTelefone(i.emergencia_telefone) : "",
  };
}

export function Wizard({ cfg, hoje, inicial }: { cfg: CfgPublica; hoje: string; inicial: InscricaoWizard | null }) {
  const router = useRouter();
  const [numero, setNumero] = useState<number | null>(inicial?.numero ?? null);
  const [f, setF] = useState(() => inicialDe(inicial));
  const [saude, setSaude] = useState<Saude>(() => inicial?.saude ?? {});
  const [aceitePriv, setAceitePriv] = useState(false);
  const [aceites, setAceites] = useState({ regras: false, autorizacao: false, ficha: false });
  const [assinante, setAssinante] = useState({ nome: "", cpf: "" });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const [verRegras, setVerRegras] = useState(false);

  const etapaInicial = (() => {
    if (!inicial) return 0;
    if (inicial.status === "iniciada") return Math.min(Math.max(inicial.etapa, 1), 9);
    if (inicial.status === "aguardando_documentacao") return 10;
    return 11;
  })();
  const [passo, setPasso] = useState(etapaInicial);
  const [statusFinal, setStatusFinal] = useState<string | null>(inicial?.status ?? null);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((o) => ({ ...o, [k]: v }));
  const setS = (p: Partial<Saude>) => setSaude((o) => ({ ...o, ...p }));

  const idade = f.data_nascimento && /^\d{4}-\d{2}-\d{2}$/.test(f.data_nascimento) ? idadeEm(f.data_nascimento, cfg.data_inicio) : null;
  const menor = idade !== null && idade < 18;
  const faixas = opcoesFaixa(idade, f.visitante === true);
  // primeiro pergunta se é conselheiro ou acampante; a faixa (UPA/UMP) só é perguntada se houver mais de uma
  const podeConselheiro = faixas.includes("CONSELHEIRO");
  const faixasAcampante = faixas.filter((fx): fx is "UPA" | "UMP" => fx !== "CONSELHEIRO");
  const [papel, setPapel] = useState<"conselheiro" | "acampante" | null>(
    inicial?.faixa === "CONSELHEIRO" ? "conselheiro" : inicial?.faixa ? "acampante" : null,
  );
  const papelEfetivo = podeConselheiro ? papel : faixas.length ? "acampante" : null;
  const faixaEfetiva =
    papelEfetivo === "conselheiro" ? "CONSELHEIRO"
    : papelEfetivo !== "acampante" ? null
    : faixasAcampante.length === 1 ? faixasAcampante[0]
    : f.faixa && f.faixa !== "CONSELHEIRO" && faixasAcampante.includes(f.faixa) ? f.faixa : null;
  const precisaViagem = precisaAutorizacaoViagem({ data_nascimento: f.data_nascimento || null, transporte: f.transporte }, cfg);

  const dadosTermo = useMemo(
    () => ({
      nome: f.nome, cpf: f.cpf.replace(/\D/g, ""), data_nascimento: f.data_nascimento,
      resp_nome: f.resp_nome, resp_cpf: f.resp_cpf.replace(/\D/g, ""), resp_parentesco: f.resp_parentesco,
      resp_telefone: f.resp_telefone, telefone: f.telefone, transporte: f.transporte,
      emergencia_nome: f.emergencia_nome, emergencia_telefone: f.emergencia_telefone, saude,
    }),
    [f, saude],
  );

  function avancar() {
    setErro(null);
    const chave = ETAPAS[passo].chave;
    iniciar(async () => {
      if (chave === "inicio") {
        const r = await iniciarInscricao({ email: f.email, aceitePrivacidade: aceitePriv });
        if (!r.ok) return setErro(r.erro);
        setNumero(r.numero);
        router.replace(`/inscricao?n=${r.numero}`, { scroll: false });
        return setPasso(1);
      }
      if (chave === "termos") {
        const r = await concluirInscricao(numero!, { ...aceites, assinante_nome: assinante.nome, assinante_cpf: assinante.cpf });
        if (!r.ok) return setErro(r.erro);
        router.refresh();
        setStatusFinal(r.status);
        return setPasso(r.status === "aguardando_documentacao" ? 10 : 11);
      }
      if (chave === "viagem") return setPasso(11);
      const dados: Record<string, unknown> = (() => {
        switch (chave) {
          case "grupo": return { grupo: f.grupo, vinculo_grupo2: f.vinculo_grupo2, vinculo_nome: f.vinculo_nome, visitante: f.visitante, convidado_por: f.convidado_por };
          case "pessoais": return { nome: f.nome, sexo: f.sexo, data_nascimento: f.data_nascimento, cpf: f.cpf };
          case "contato": return { telefone: f.telefone };
          case "participacao":
            setF((o) => ({ ...o, faixa: faixaEfetiva }));
            return { faixa: faixaEfetiva, gincana: faixaEfetiva === "UMP" ? f.gincana : null, transporte: f.transporte };
          case "responsavel": return menor
            ? { resp_nome: f.resp_nome, resp_cpf: f.resp_cpf, resp_parentesco: f.resp_parentesco, resp_telefone: f.resp_telefone, resp_email: f.resp_email }
            : { emergencia_nome: f.emergencia_nome, emergencia_telefone: f.emergencia_telefone };
          default: return { saude };
        }
      })();
      const r = await salvarEtapa(numero!, chave, dados);
      if (!r.ok) return setErro(r.erro);
      setPasso(passo + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function voltar() {
    setErro(null);
    setPasso((p) => Math.max(1, p - 1));
  }

  const etapa = ETAPAS[passo];
  const totalVisiveis = 10; // até "Termos e envio"
  const titulo = etapa.chave === "responsavel" && !menor ? "Contato de emergência" : etapa.titulo;

  return (
    <div className="cartao">
      {passo <= 9 && (
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Etapa {passo + 1} de {totalVisiveis}</span>
            {numero && <span>Inscrição nº {numero}</span>}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100">
            <div className="h-1.5 rounded-full bg-mata-600 transition-all" style={{ width: `${((passo + 1) / totalVisiveis) * 100}%` }} />
          </div>
        </div>
      )}
      <h2 className="mb-4 text-xl font-bold text-slate-900">{titulo}</h2>

      <div className="space-y-5">
        {etapa.chave === "inicio" && (
          <>
            <p className="text-slate-700">
              Chegou um dos momentos mais esperados pelos jovens desta igreja! O {cfg.nome_evento} acontece de{" "}
              <b>{formatarData(cfg.data_inicio)} a {formatarData(cfg.data_fim)}</b>, no {cfg.local_evento}.
            </p>
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              {cfg.janelas_grupos.map((j) => {
                const s = situacaoJanela(j, hoje);
                return (
                  <div key={j.grupo} className={`rounded-xl border p-3 ${s === "aberta" ? "border-mata-500 bg-mata-50" : "border-slate-200"}`}>
                    <p className="font-semibold">Grupo {j.grupo}</p>
                    <p className="text-slate-600">{formatarData(j.abertura)} a {formatarData(j.fechamento)}</p>
                    <p className={`mt-1 text-xs font-semibold ${s === "aberta" ? "text-mata-700" : "text-slate-500"}`}>
                      {s === "aberta" ? "Inscrições abertas" : s === "futura" ? "Em breve" : "Encerrado"}
                    </p>
                  </div>
                );
              })}
            </div>
            <Campo rotulo="E-mail para contato" tipo="email" inputMode="email" autoComplete="email"
              valor={f.email} onChange={(v) => set("email", v)} placeholder="nome@exemplo.com"
              dica="Usado só se você precisar recuperar o acesso à inscrição em outro aparelho." />
            <details className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <summary className="cursor-pointer font-semibold">Aviso de privacidade (LGPD)</summary>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-700">
                {textoPrivacidade({ ...cfg }).map((p) => <li key={p}>{p}</li>)}
              </ul>
            </details>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-mata-700" checked={aceitePriv} onChange={(e) => setAceitePriv(e.target.checked)} />
              <span>Li o aviso de privacidade e concordo com o uso dos dados para a inscrição. Se o acampante for menor de 18 anos, sou o responsável ou estou preenchendo com a ciência dele.</span>
            </label>
          </>
        )}

        {etapa.chave === "grupo" && (
          <>
            <Opcoes<number>
              rotulo="A qual grupo você pertence?"
              valor={f.grupo}
              onChange={(v) => setF((o) => ({ ...o, grupo: v as 1 | 2 | 3, visitante: v === 1 ? false : o.grupo === 1 ? null : o.visitante }))}
              opcoes={cfg.janelas_grupos.map((j) => {
                const s = situacaoJanela(j, hoje);
                const desc = {
                  1: <>Membros comungantes e não comungantes* da IPBsb; Juniores que subiram para a UPA da IPBsb.<span className="mt-1 block text-xs">* Condição válida apenas para a UPA</span></>,
                  2: <>Participante ativo* da juventude da IPBsb; irmãos, noivo(a) e namorado(a) de membros comungantes e não comungantes da IPBsb que se inscreveram no grupo 1.<span className="mt-1 block text-xs">* Esta condição será avaliada pela Comissão de Inscrição do Acampamento</span></>,
                  3: <>Demais interessados</>,
                }[j.grupo];
                return {
                  valor: j.grupo,
                  titulo: `Grupo ${j.grupo}`,
                  desabilitada: s !== "aberta",
                  descricao: (
                    <>
                      {desc}
                      {s !== "aberta" && (
                        <span className="mt-1 block font-semibold text-amber-700">
                          {s === "futura" ? `Abre em ${formatarData(j.abertura)}` : `Encerrou em ${formatarData(j.fechamento)}`}
                        </span>
                      )}
                    </>
                  ),
                };
              })}
            />
            {f.grupo === 2 && (
              <>
                <Opcoes<string>
                  rotulo="Qual é o seu vínculo?"
                  valor={f.vinculo_grupo2}
                  onChange={(v) => set("vinculo_grupo2", v)}
                  colunas={2}
                  opcoes={Object.entries(VINCULOS_GRUPO2).map(([valor, titulo]) => ({ valor, titulo }))}
                />
                {f.vinculo_grupo2 && f.vinculo_grupo2 !== "juventude" && (
                  <Campo rotulo="Nome do inscrito do Grupo 1" valor={f.vinculo_nome} onChange={(v) => set("vinculo_nome", v)} />
                )}
                <Aviso>O vínculo do Grupo 2 é conferido pela organização antes da aprovação.</Aviso>
              </>
            )}
            {(f.grupo === 2 || f.grupo === 3) && <SimNao rotulo="Você é visitante?" valor={f.visitante} onChange={(v) => set("visitante", v)} />}
            {f.grupo !== 1 && f.visitante && (
              <Campo rotulo="Quem te convidou?" valor={f.convidado_por} onChange={(v) => set("convidado_por", v)}
                dica="Se ninguém convidou, diga quem é a pessoa mais próxima de você na igreja." />
            )}
          </>
        )}

        {etapa.chave === "pessoais" && (
          <>
            <Campo rotulo="Nome completo do acampante" valor={f.nome} onChange={(v) => set("nome", v)} autoComplete="name" />
            <Opcoes<"M" | "F"> rotulo="Sexo" colunas={2} valor={f.sexo} onChange={(v) => set("sexo", v)}
              opcoes={[{ valor: "M", titulo: "Masculino" }, { valor: "F", titulo: "Feminino" }]} />
            <Campo rotulo="Data de nascimento (digite dia, mês e ano)" inputMode="numeric" placeholder="DD/MM/AAAA" max={10}
              valor={f.nascimento_txt}
              onChange={(v) => {
                const txt = mascaraData(v);
                setF((o) => ({ ...o, nascimento_txt: txt, data_nascimento: dataBrParaIso(txt) }));
              }}
              dica={idade !== null
                ? idade < IDADE_MINIMA
                  ? `Terá ${idade} anos no acampamento. A idade mínima é ${IDADE_MINIMA} anos.`
                  : `Terá ${idade} anos no acampamento.`
                : f.nascimento_txt.length === 10 ? "Data inválida. Confira dia, mês e ano." : "Exemplo: 07/10/2010"} />
            <Campo rotulo="CPF do acampante" inputMode="numeric" valor={f.cpf} onChange={(v) => set("cpf", mascaraCpf(v))} placeholder="000.000.000-00" />
          </>
        )}

        {etapa.chave === "contato" && (
          <>
            <Campo rotulo="WhatsApp do acampante" tipo="tel" inputMode="tel" valor={f.telefone} onChange={(v) => set("telefone", mascaraTelefone(v))} placeholder="(61) 90000-0000" />
          </>
        )}

        {etapa.chave === "participacao" && (
          <>
            {podeConselheiro && (
              <Opcoes<string> rotulo="Você é:" colunas={2} valor={papel}
                onChange={(v) => setPapel(v as "conselheiro" | "acampante")}
                opcoes={[
                  { valor: "conselheiro", titulo: "Conselheiro(a)", descricao: "Convidado pela organização" },
                  { valor: "acampante", titulo: "Acampante" },
                ]} />
            )}
            {papelEfetivo === "acampante" && (faixasAcampante.length === 1 ? (
              <Aviso>Com {idade} anos no acampamento, a participação é pela <b>{faixasAcampante[0]}</b>.</Aviso>
            ) : (
              <Opcoes<string> rotulo={menor ? "O acampante vai como" : "Você vai como"} colunas={2} valor={f.faixa}
                onChange={(v) => set("faixa", v as "UMP")}
                opcoes={faixasAcampante.map((fx) => ({
                  valor: fx,
                  titulo: fx,
                  descricao: fx === "UPA" ? "Adolescentes" : "Jovens",
                }))} />
            ))}
            {faixaEfetiva === "UMP" && (
              <Opcoes<boolean> rotulo="Quer participar das gincanas?" valor={f.gincana} onChange={(v) => set("gincana", v)}
                opcoes={[
                  { valor: true, titulo: "Sim, sou jovem por dentro" },
                  { valor: false, titulo: "Vou deixar pra próxima", descricao: "Lembre-se: talvez não tenha volta, hein" },
                ]} />
            )}
            <SimNao rotulo="Você vai no ônibus da igreja?"
              valor={f.transporte === null ? null : f.transporte === "onibus"}
              onChange={(v) => set("transporte", v ? "onibus" : "proprio")}
              sim="Sim, vou de ônibus" nao="Não, vou por conta própria" />
            <p className="-mt-2 text-xs text-slate-500">O ônibus custa {formatarReais(cfg.valor_onibus)} (ida e volta), somado ao valor da inscrição.</p>
            {f.transporte === "onibus" && idade !== null && idade < 16 && (
              <Aviso tipo="atencao">
                Menor de 16 anos no ônibus sem os pais: depois do envio, o responsável precisa assinar no <b>gov.br</b> a autorização de viagem que o app gera já preenchida.
              </Aviso>
            )}
            {f.transporte === "onibus" && idade !== null && idade >= 16 && (
              <AvisoDocFoto />
            )}
          </>
        )}

        {etapa.chave === "responsavel" && (menor ? (
          <>
            <Aviso>Como o acampante é menor de idade, precisamos dos dados do responsável legal. É ele quem vai aceitar os termos.</Aviso>
            <Campo rotulo="Nome completo do responsável" valor={f.resp_nome} onChange={(v) => set("resp_nome", v)} />
            <Campo rotulo="CPF do responsável" inputMode="numeric" valor={f.resp_cpf} onChange={(v) => set("resp_cpf", mascaraCpf(v))} placeholder="000.000.000-00" />
            <Opcoes<string> rotulo="Parentesco" valor={f.resp_parentesco} onChange={(v) => set("resp_parentesco", v)} colunas={3}
              opcoes={PARENTESCOS.map((p) => ({ valor: p, titulo: p }))} />
            <Campo rotulo="Telefone (WhatsApp) do responsável" tipo="tel" inputMode="tel" valor={f.resp_telefone} onChange={(v) => set("resp_telefone", mascaraTelefone(v))} />
            <Campo rotulo="E-mail do responsável (opcional)" tipo="email" inputMode="email" valor={f.resp_email} onChange={(v) => set("resp_email", v)}
              dica="Se informado, ele também recebe os avisos da inscrição." />
          </>
        ) : (
          <>
            <Campo rotulo="Nome do contato de emergência" valor={f.emergencia_nome} onChange={(v) => set("emergencia_nome", v)} />
            <Campo rotulo="Telefone do contato" tipo="tel" inputMode="tel" valor={f.emergencia_telefone} onChange={(v) => set("emergencia_telefone", mascaraTelefone(v))} />
          </>
        ))}

        {etapa.chave === "saude1" && (
          <>
            <p className="text-sm text-slate-600">Estas respostas montam a ficha de saúde, que fica só com a organização e a equipe de saúde.</p>
            <SimNao rotulo="Tem plano de saúde?" valor={saude.plano_saude} onChange={(v) => setS({ plano_saude: v })} />
            {saude.plano_saude && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Nome do plano" valor={saude.plano_nome ?? ""} onChange={(v) => setS({ plano_nome: v })} />
                <Campo rotulo="Nº da carteirinha (opcional)" valor={saude.plano_carteirinha ?? ""} onChange={(v) => setS({ plano_carteirinha: v })} />
              </div>
            )}
            <SimNao rotulo="Tem alguma alergia?" valor={saude.tem_alergia} onChange={(v) => setS({ tem_alergia: v })} />
            {saude.tem_alergia && (
              <>
                <Chips rotulo="Alergia a" opcoes={TIPOS_ALERGIA} valor={saude.alergias_tipos ?? []} onChange={(v) => setS({ alergias_tipos: v })} />
                <Campo rotulo="Descreva: a quê e qual reação" valor={saude.alergias_descricao ?? ""} onChange={(v) => setS({ alergias_descricao: v })}
                  placeholder="Ex.: dipirona — inchaço; camarão — falta de ar" />
              </>
            )}
          </>
        )}

        {etapa.chave === "saude2" && (
          <>
            <SimNao rotulo="Usa alguma medicação contínua?" valor={saude.usa_medicacao} onChange={(v) => setS({ usa_medicacao: v, medicacoes: v ? saude.medicacoes?.length ? saude.medicacoes : [{ nome: "", dose: "", horario: "" }] : [] })} />
            {saude.usa_medicacao && (
              <ListaMedicacoes valor={saude.medicacoes ?? []} onChange={(m) => setS({ medicacoes: m })} />
            )}
          </>
        )}

        {etapa.chave === "saude3" && (
          <>
            <Chips rotulo="Tem alguma destas condições? (marque se houver)" opcoes={CONDICOES} valor={saude.condicoes ?? []} onChange={(v) => setS({ condicoes: v })} />
            {saude.condicoes?.includes("Outra") && (
              <Campo rotulo="Qual condição?" valor={saude.condicoes_outras ?? ""} onChange={(v) => setS({ condicoes_outras: v })} />
            )}
            <Chips rotulo="Restrição alimentar" opcoes={RESTRICOES} valor={saude.restricoes_alimentares ?? []} onChange={(v) => setS({ restricoes_alimentares: v })} />
            {saude.restricoes_alimentares?.includes("Outra") && (
              <Campo rotulo="Qual restrição?" valor={saude.restricoes_outras ?? ""} onChange={(v) => setS({ restricoes_outras: v })} />
            )}
            <SimNao rotulo="Em caso de dor ou febre, a equipe pode dar analgésico/antitérmico de uso comum?"
              valor={saude.autoriza_medicacao_comum} onChange={(v) => setS({ autoriza_medicacao_comum: v })}
              sim="Sim, pode" nao="Não, falem comigo antes" />
            <SimNao rotulo="Tem alguma restrição para atividades físicas (gincanas, esportes, trilhas, piscina)?"
              valor={saude.restricao_atividade} onChange={(v) => setS({ restricao_atividade: v })}
              sim="Sim, tenho restrição" nao="Não, posso participar de tudo" />
            {saude.restricao_atividade && (
              <Campo rotulo="Qual restrição? (quais atividades evitar e por quê)" valor={saude.restricao_atividade_descricao ?? ""}
                onChange={(v) => setS({ restricao_atividade_descricao: v })} placeholder="Ex.: não pode correr por causa de cirurgia no joelho" />
            )}
            <Campo rotulo="Algo mais que a equipe precise saber? (opcional)" valor={saude.observacoes ?? ""} onChange={(v) => setS({ observacoes: v })} />
          </>
        )}

        {etapa.chave === "termos" && numero && (
          <Termos
            cfg={cfg} numero={numero} menor={menor} dados={dadosTermo} saude={saude}
            aceites={aceites} setAceites={setAceites} assinante={assinante} setAssinante={setAssinante}
            verRegras={verRegras} setVerRegras={setVerRegras} precisaViagem={precisaViagem}
          />
        )}

        {etapa.chave === "viagem" && numero && (
          <>
            <Aviso tipo="atencao">
              Inscrição enviada! Como o acampante terá menos de 16 anos e vai de ônibus sem os pais, falta a <b>autorização de viagem assinada pelo responsável no gov.br</b>.
            </Aviso>
            <FluxoViagem numero={numero} inicial={inicial?.viagem ?? {}} parentesco={f.resp_parentesco} aoConcluir={() => setPasso(11)} />
            <p className="text-sm text-slate-500">
              Pode fazer depois: a inscrição fica em “Aguardando documentação” e você envia pela aba Inscritos.
            </p>
          </>
        )}

        {etapa.chave === "fim" && numero && (
          <div className="space-y-4">
            {statusFinal === "lista_espera" ? (
              <Aviso tipo="atencao">
                As vagas do acampamento estão preenchidas no momento. A inscrição nº <b>{numero}</b> entrou na <b>lista de espera</b>.
                Se abrir uma vaga, a organização entra em contato pelo WhatsApp. Anote o número: com ele você acompanha tudo na aba Inscritos.
                {precisaViagem && " Se quiser adiantar, já pode enviar a autorização de viagem assinada pela aba Inscritos."}
              </Aviso>
            ) : (
              <Aviso tipo="ok">
                Tudo certo! A inscrição nº <b>{numero}</b> está com a organização. Anote este número: com ele você acompanha tudo na aba Inscritos.
              </Aviso>
            )}
            <AvisoPagamento />
            {f.transporte === "onibus" && idade !== null && idade >= 16 && <AvisoDocFoto />}
            <div className="flex flex-wrap gap-2">
              <Link href={`/inscritos/${numero}`} className="btn-primario">Acompanhar inscrição</Link>
              <Link href="/inscricao" onClick={() => router.refresh()} className="btn-secundario">Fazer outra inscrição</Link>
            </div>
          </div>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        {passo <= 10 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {passo >= 2 && passo <= 9 ? (
              <button type="button" className="btn-secundario" onClick={voltar} disabled={pendente}>Voltar</button>
            ) : <span />}
            <button type="button" className="btn-primario min-w-36" onClick={avancar} disabled={pendente}>
              {pendente ? "Salvando…" : passo === 0 ? "Começar inscrição" : passo === 9 ? "Aceitar e enviar inscrição" : passo === 10 ? "Enviar depois" : "Próximo"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function AvisoPagamento() {
  return (
    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950">
      <p className="text-base font-bold">Pagamento só depois da aprovação</p>
      <p className="mt-1 text-sm">
        As opções de pagamento serão enviadas <b>apenas após a aprovação da inscrição</b>, pela organização, pelo WhatsApp. Não faça nenhum pagamento antes disso.
      </p>
    </div>
  );
}

function ListaMedicacoes({ valor, onChange }: { valor: Medicacao[]; onChange: (m: Medicacao[]) => void }) {
  const upd = (k: number, p: Partial<Medicacao>) => onChange(valor.map((m, j) => (j === k ? { ...m, ...p } : m)));
  return (
    <div className="space-y-3">
      {valor.map((m, k) => (
        <div key={k} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
          <Campo rotulo="Remédio" valor={m.nome} onChange={(v) => upd(k, { nome: v })} />
          <Campo rotulo="Dose" valor={m.dose} onChange={(v) => upd(k, { dose: v })} placeholder="Ex.: 1 comprimido" />
          <Campo rotulo="Horário" valor={m.horario} onChange={(v) => upd(k, { horario: v })} placeholder="Ex.: 8h e 20h" />
          {valor.length > 1 && (
            <button type="button" className="self-end text-sm text-rose-600 hover:underline sm:mb-3" onClick={() => onChange(valor.filter((_, j) => j !== k))}>
              Remover
            </button>
          )}
        </div>
      ))}
      <button type="button" className="btn-secundario"
        disabled={valor.some((m) => !m.nome.trim() || !m.dose.trim() || !m.horario.trim())}
        onClick={() => onChange([...valor, { nome: "", dose: "", horario: "" }])}>
        + Adicionar remédio
      </button>
      <p className="text-xs text-slate-500">Remédio, dose e horário são obrigatórios. Se não tiver horário fixo, escreva “se precisar”.</p>
    </div>
  );
}

type DadosTermo = Parameters<typeof textoAutorizacao>[0];

function Termos(p: {
  cfg: CfgPublica; numero: number; menor: boolean; dados: DadosTermo; saude: Saude; precisaViagem: boolean;
  aceites: { regras: boolean; autorizacao: boolean; ficha: boolean };
  setAceites: (a: { regras: boolean; autorizacao: boolean; ficha: boolean }) => void;
  assinante: { nome: string; cpf: string }; setAssinante: (a: { nome: string; cpf: string }) => void;
  verRegras: boolean; setVerRegras: (v: boolean) => void;
}) {
  const aut = textoAutorizacao(p.dados, p.cfg);
  const ck = (k: keyof typeof p.aceites, texto: React.ReactNode) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1 h-4 w-4 accent-mata-700" checked={p.aceites[k]}
        onChange={(e) => p.setAceites({ ...p.aceites, [k]: e.target.checked })} />
      <span>{texto}</span>
    </label>
  );
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        {p.menor ? `Esta etapa deve ser feita pelo responsável (${p.dados.resp_nome}).` : "Leia com atenção antes de aceitar."} Os PDFs são montados pelo app com as suas respostas.
      </p>

      <section className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Regras do acampamento</h3>
          <button type="button" className="text-sm font-medium text-mata-700 hover:underline" onClick={() => p.setVerRegras(!p.verRegras)}>
            {p.verRegras ? "Ocultar" : "Ler regras"}
          </button>
        </div>
        {p.verRegras && <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{p.cfg.regras_texto}</p>}
        <div className="mt-3">{ck("regras", "Li e concordo com as regras do acampamento.")}</div>
      </section>

      <section className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{aut.titulo}</h3>
          <a className="text-sm font-medium text-mata-700 hover:underline" target="_blank" href={`/api/inscricao/${p.numero}/pdf/autorizacao`}>Ver PDF</a>
        </div>
        <div className="mt-3 space-y-2 text-sm text-slate-700">{aut.paragrafos.map((t) => <p key={t}>{t}</p>)}</div>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <b>Uso de imagem:</b> fotos e vídeos feitos durante o acampamento poderão ser usados nas mídias da igreja (redes sociais, site e telões), sem fins comerciais.
        </p>
        <div className="mt-3">{ck("autorizacao", p.menor ? "Autorizo a participação e o uso de imagem nos termos acima." : "Declaro estar de acordo com o termo acima, inclusive o uso de imagem.")}</div>
      </section>

      <section className="rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Ficha de saúde</h3>
          <a className="text-sm font-medium text-mata-700 hover:underline" target="_blank" href={`/api/inscricao/${p.numero}/pdf/ficha`}>Ver PDF</a>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-slate-700">
          <li>Alergias: <b>{p.saude.tem_alergia ? `${p.saude.alergias_tipos?.join(", ")} — ${p.saude.alergias_descricao}` : "nenhuma"}</b></li>
          <li>Atividade física: <b>{p.saude.restricao_atividade ? `com restrição — ${p.saude.restricao_atividade_descricao}` : "sem restrição"}</b></li>
          <li>Medicação contínua: <b>{p.saude.usa_medicacao ? p.saude.medicacoes?.map((m) => m.nome).join(", ") : "nenhuma"}</b></li>
        </ul>
        <p className="mt-2 text-sm text-slate-700">{textoDeclaracaoFicha(p.dados, p.cfg)}</p>
        <div className="mt-3">{ck("ficha", "Confirmo que as informações de saúde são verdadeiras.")}</div>
      </section>

      <section className="rounded-xl border border-mata-200 bg-mata-50 p-4">
        <h3 className="font-semibold">Identificação de quem aceita</h3>
        <p className="mt-1 text-sm text-slate-600">
          Digite {p.menor ? "o nome e o CPF do responsável" : "seu nome e CPF"} como informados. Registramos data, hora e IP do aceite.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Nome completo" valor={p.assinante.nome} onChange={(v) => p.setAssinante({ ...p.assinante, nome: v })} />
          <Campo rotulo="CPF" inputMode="numeric" valor={p.assinante.cpf} onChange={(v) => p.setAssinante({ ...p.assinante, cpf: mascaraCpf(v) })} />
        </div>
      </section>

      <AvisoPagamento />

      {p.precisaViagem && (
        <Aviso tipo="atencao">
          Depois de enviar, falta um passo: a <b>autorização de viagem</b> assinada pelo responsável no gov.br (menor de 16 anos no ônibus).
        </Aviso>
      )}
    </div>
  );
}
