// Modelos de mensagem editáveis pela organização (Gestão → Mensagens).
// Variáveis entre chaves são trocadas pelos dados da inscrição. Uma linha cuja variável
// "de linha" fica vazia (ex.: {prazo}, {link_grupo}) some da mensagem.

export type TipoModelo = "espera" | "cobranca" | "lembrete" | "confirmacao" | "alocacao" | "rejeicao";

export const MOTIVO_REJEICAO_PADRAO = `Recebemos com alegria seu pedido de inscrição no Acampamento.
Porém, nesta fase inicial, as inscrições estão destinadas aos membros da Igreja (Grupo 1).
No dia 11/01/27, estarão abertas as inscrições no Grupo 2, destinadas aos que têm participação frequente na Juventude da Igreja, embora não sejam membros. No dia 18/01 estarão abertas as inscrições no Grupo 3, para visitantes.
Salve essas datas e então faça a sua inscrição conforme a sua situação.
Agradecemos a sua compreensão.`;

export const MODELOS_PADRAO: Record<TipoModelo, string> = {
  espera: `Olá, {nome}!

Recebemos a inscrição {inscricao} no {evento}.

As vagas estão preenchidas no momento, então a inscrição entrou na lista de espera. Se abrir uma vaga, a gente te chama por aqui.

Não é preciso fazer nenhum pagamento agora.

Acompanhe a inscrição: {link_inscricao}`,
  cobranca: `Olá, {nome}!

A inscrição {inscricao} no {evento} foi aprovada.

Valor total: {valor_total} {detalhe_valor}
Prazo para pagamento: {prazo}

Em seguida enviaremos os dados do PIX. Depois de pagar, responda esta mensagem com o comprovante.

Acompanhe a inscrição: {link_inscricao}`,
  lembrete: `Olá, {nome}!

Com essa comunicação, lembramos que dia 22 se encerra o prazo para inscrição no {evento}, conforme previamente informado.

Conforme as regras da inscrição, caso tenha alguma impossibilidade de pagamento, entre em contato conosco pelo WhatsApp ou pelo e-mail {email_contato}, *impreterivelmente até o dia 21/12*, explicando a sua situação e solicitando prazo para pagamento.

Por padrão, na ausência de pagamento e ausência de contato, nos termos acima informados, o sistema automaticamente cancelará a inscrição.

Inscrição {inscricao}: {link_inscricao}`,
  confirmacao: `Olá, {nome}!

Pagamento recebido! A inscrição {inscricao} no {evento} está confirmada.

Saída: {data_saida} · Retorno: {data_retorno} · Local: {local}
{lembrete_documento}

Comprovante de inscrição: {link_comprovante}

Entre no grupo do WhatsApp do acampamento{repasse}: {link_grupo}

Acompanhe pelo app, aba Inscritos, com o número {numero}: {link_inscricao}`,
  alocacao: `Olá, {nome}!

Recebemos a inscrição {inscricao} no {evento}.

Completamos 110 inscritos. A alocação das vagas a partir de agora terá em vista o preenchimento de lacunas nos quartos (por exemplo, 118 vagas preenchidas e faltam 2 vagas femininas para a UPA. Mesmo que um homem tenha se inscrito primeiro, dar-se-á preferência àquelas que possam preencher as vagas).

Acompanhe a inscrição: {link_inscricao}`,
  rejeicao: MOTIVO_REJEICAO_PADRAO,
};

export const TITULOS_MODELO: Record<TipoModelo, { titulo: string; quando: string }> = {
  espera: { titulo: "Aviso de lista de espera", quando: "E-mail ou WhatsApp, quando a inscrição entra na lista de espera" },
  cobranca: { titulo: "Cobrança (inscrição aprovada)", quando: "E-mail ou WhatsApp, depois da aprovação, para pedir o pagamento" },
  lembrete: { titulo: "Último lembrete de pagamento", quando: "E-mail ou WhatsApp, para quem está aguardando pagamento (a gestão escolhe quando enviar)" },
  confirmacao: { titulo: "Confirmação (pagamento recebido)", quando: "E-mail ou WhatsApp, quando o pagamento é confirmado" },
  alocacao: { titulo: "Aviso de alocação por quartos", quando: "E-mail ou WhatsApp, para quem se inscreveu depois do 110º inscrito" },
  rejeicao: { titulo: "Inscrição não aprovada", quando: "E-mail e aba Inscritos, ao rejeitar (dá para editar na hora)" },
};

/** Variáveis disponíveis; "linha" = se vazia, a linha inteira some */
export const VARIAVEIS: { nome: string; descricao: string; linha?: boolean }[] = [
  { nome: "nome", descricao: "Primeiro nome de quem recebe (o responsável, se for menor)" },
  { nome: "acampante", descricao: "Nome completo do acampante" },
  { nome: "inscricao", descricao: "\"nº 1044\" (ou \"nº 1044 de Fulano\" quando a mensagem vai para o responsável)" },
  { nome: "numero", descricao: "Número da inscrição" },
  { nome: "evento", descricao: "Nome do evento" },
  { nome: "valor_total", descricao: "Valor total a pagar" },
  { nome: "detalhe_valor", descricao: "Detalhe (inscrição + ônibus + ajuste), vazio sem ônibus" },
  { nome: "prazo", descricao: "Prazo de pagamento", linha: true },
  { nome: "data_saida", descricao: "Data de início do acampamento" },
  { nome: "data_retorno", descricao: "Data de fim do acampamento" },
  { nome: "local", descricao: "Local do evento" },
  { nome: "lembrete_documento", descricao: "Lembrete do documento com foto (só para quem vai de ônibus com 16+)", linha: true },
  { nome: "link_comprovante", descricao: "Link do comprovante de inscrição em PDF" },
  { nome: "link_grupo", descricao: "Link do grupo do WhatsApp (Configuração)", linha: true },
  { nome: "repasse", descricao: "\" (repasse para Fulano entrar)\" quando vai para o responsável" },
  { nome: "link_inscricao", descricao: "Link da inscrição na aba Inscritos" },
  { nome: "email_contato", descricao: "E-mail de contato da organização" },
];

const DE_LINHA = new Set(VARIAVEIS.filter((v) => v.linha).map((v) => v.nome));

export function modeloDe(tipo: TipoModelo, salvos: Partial<Record<TipoModelo, string>> | null | undefined) {
  const s = salvos?.[tipo];
  return s && s.trim() ? s : MODELOS_PADRAO[tipo];
}

export function preencherModelo(modelo: string, vars: Record<string, string>) {
  const linhas = modelo.replace(/\r/g, "").split("\n").flatMap((linha) => {
    const usadas = [...linha.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    if (usadas.some((u) => DE_LINHA.has(u) && !vars[u])) return [];
    return [linha.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m)).replace(/[ \t]+$/g, "")];
  });
  return linhas.filter((l, k, a) => !(l === "" && a[k - 1] === "")).join("\n").trim();
}
