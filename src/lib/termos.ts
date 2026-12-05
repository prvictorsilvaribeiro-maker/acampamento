// Textos dos termos. A mesma função gera o texto mostrado na tela, o que vai no PDF
// e o que é "carimbado" (hash) no aceite — assim o PDF sempre corresponde ao que foi aceito.
import type { Configuracao, Inscricao } from "./tipos";
import { ehMenor, formatarCpf, formatarData } from "./regras";

export const VERSAO_TERMOS = "2027.3";

type Ins = Pick<
  Inscricao,
  | "nome" | "cpf" | "data_nascimento" | "resp_nome" | "resp_cpf" | "resp_parentesco"
  | "resp_telefone" | "telefone" | "transporte" | "emergencia_nome" | "emergencia_telefone"
> & { saude?: Inscricao["saude"] };
type Cfg = Pick<Configuracao, "nome_evento" | "local_evento" | "data_inicio" | "data_fim" | "email_contato">;

const ORG = "Juventude da Igreja Presbiteriana de Brasília (IPBSB)";

function restricaoTexto(i: Ins) {
  const r = i.saude?.restricao_atividade ? (i.saude.restricao_atividade_descricao ?? "").trim() : "";
  return r ? `, respeitada a seguinte restrição informada: ${r}` : ", sem restrições informadas";
}

function artigoFilho(parentesco: string | null) {
  return parentesco === "Mãe" || parentesco === "Pai" ? "meu(minha) filho(a)" : "meu(minha) tutelado(a)";
}

export function textoPrivacidade(cfg: Cfg): string[] {
  return [
    `A ${ORG} coleta os dados deste formulário somente para organizar o ${cfg.nome_evento}: inscrição, pagamento, transporte, hospedagem e cuidados de saúde durante o evento.`,
    "Dados de saúde (alergias, medicações, condições) ficam acessíveis apenas aos organizadores e à equipe de saúde do acampamento, e são usados para proteger a vida e a saúde do acampante.",
    "Os dados de menores de 18 anos são tratados no melhor interesse do adolescente, com ciência e aceite do responsável legal (LGPD, art. 14).",
    "Nada é vendido ou compartilhado com terceiros, exceto o necessário para o transporte e a hospedagem. Os dados de saúde são apagados até 30 dias após o acampamento e os demais até 6 meses após o evento, salvo obrigação legal.",
    "Fotos e vídeos feitos durante o acampamento poderão ser usados nas mídias da igreja (redes sociais, site e telões), sem fins comerciais.",
    `Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail ${cfg.email_contato}.`,
  ];
}

/** Termo de autorização e responsabilidade (menor: assinado pelo responsável; maior: pelo próprio acampante) */
export function textoAutorizacao(i: Ins, cfg: Cfg): { titulo: string; paragrafos: string[] } {
  const periodo = `de ${formatarData(cfg.data_inicio)} a ${formatarData(cfg.data_fim)}`;
  if (ehMenor(i, cfg)) {
    return {
      titulo: "Termo de Autorização e Responsabilidade",
      paragrafos: [
        `Eu, ${i.resp_nome}, CPF ${formatarCpf(i.resp_cpf)}, ${i.resp_parentesco?.toLowerCase()} de ${i.nome}, CPF ${formatarCpf(i.cpf)}, nascido(a) em ${formatarData(i.data_nascimento)}, autorizo ${artigoFilho(i.resp_parentesco)} a participar do ${cfg.nome_evento}, promovido pela ${ORG}, no ${cfg.local_evento}, ${periodo}.`,
        `Declaro que li e concordo com as regras do acampamento e que ${artigoFilho(i.resp_parentesco)} deverá cumpri-las. Estou ciente de que o descumprimento grave das regras pode resultar no retorno antecipado, sob minha responsabilidade.`,
        `Autorizo a organização, em caso de urgência ou emergência, a encaminhar ${artigoFilho(i.resp_parentesco)} para atendimento médico e a tomar as providências necessárias, comprometendo-me a ser avisado(a) imediatamente pelo telefone ${i.resp_telefone ?? ""}.`,
        `Autorizo ${artigoFilho(i.resp_parentesco)} a participar das atividades físicas e recreativas da programação (gincanas, esportes, trilhas e piscina, sob supervisão da organização)${restricaoTexto(i)}.`,
        `Autorizo, sem fins comerciais e sem ônus, o uso da imagem e da voz de ${artigoFilho(i.resp_parentesco)} em fotos e vídeos feitos durante o acampamento, para divulgação nas mídias da Igreja Presbiteriana de Brasília (redes sociais, site e telões).`,
        "Declaro que as informações prestadas nesta inscrição, inclusive na ficha de saúde, são verdadeiras.",
      ],
    };
  }
  return {
    titulo: "Termo de Responsabilidade",
    paragrafos: [
      `Eu, ${i.nome}, CPF ${formatarCpf(i.cpf)}, nascido(a) em ${formatarData(i.data_nascimento)}, declaro que participarei do ${cfg.nome_evento}, promovido pela ${ORG}, no ${cfg.local_evento}, ${periodo}.`,
      "Declaro que li e concordo com as regras do acampamento e estou ciente de que o descumprimento grave das regras pode resultar no meu retorno antecipado.",
      `Autorizo a organização, em caso de urgência ou emergência, a me encaminhar para atendimento médico e a avisar meu contato de emergência, ${i.emergencia_nome ?? ""}, pelo telefone ${i.emergencia_telefone ?? ""}.`,
      `Declaro estar apto(a) a participar das atividades físicas e recreativas da programação (gincanas, esportes, trilhas e piscina)${restricaoTexto(i)}.`,
      "Autorizo, sem fins comerciais e sem ônus, o uso da minha imagem e voz em fotos e vídeos feitos durante o acampamento, para divulgação nas mídias da Igreja Presbiteriana de Brasília (redes sociais, site e telões).",
      "Declaro que as informações prestadas nesta inscrição, inclusive na ficha de saúde, são verdadeiras.",
    ],
  };
}

export function textoDeclaracaoFicha(i: Ins, cfg: Cfg): string {
  return ehMenor(i, cfg)
    ? `Eu, ${i.resp_nome}, CPF ${formatarCpf(i.resp_cpf)}, declaro que as informações de saúde de ${i.nome} são verdadeiras e me comprometo a informar a organização sobre qualquer alteração até o início do acampamento.`
    : `Eu, ${i.nome}, CPF ${formatarCpf(i.cpf)}, declaro que as minhas informações de saúde são verdadeiras e me comprometo a informar a organização sobre qualquer alteração até o início do acampamento.`;
}

export async function sha256(texto: string | Uint8Array): Promise<string> {
  const dados = typeof texto === "string" ? new TextEncoder().encode(texto) : texto;
  const h = await crypto.subtle.digest("SHA-256", dados as BufferSource);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
