export type Status =
  | "iniciada"
  | "aguardando_documentacao"
  | "aguardando_aprovacao"
  | "lista_espera"
  | "aguardando_pagamento"
  | "confirmada"
  | "rejeitada"
  | "cancelada";

export const STATUS_LABEL: Record<Status, string> = {
  iniciada: "Iniciada",
  aguardando_documentacao: "Aguardando documentação",
  aguardando_aprovacao: "Aguardando aprovação",
  lista_espera: "Lista de espera",
  aguardando_pagamento: "Aguardando pagamento",
  confirmada: "Confirmada",
  rejeitada: "Não aprovada",
  cancelada: "Cancelada",
};

export const STATUS_COR: Record<Status, string> = {
  iniciada: "bg-slate-100 text-slate-700",
  aguardando_documentacao: "bg-amber-100 text-amber-800",
  aguardando_aprovacao: "bg-sky-100 text-sky-800",
  lista_espera: "bg-orange-100 text-orange-800",
  aguardando_pagamento: "bg-violet-100 text-violet-800",
  confirmada: "bg-emerald-100 text-emerald-800",
  rejeitada: "bg-rose-100 text-rose-800",
  cancelada: "bg-zinc-200 text-zinc-700",
};

export type Janela = { grupo: 1 | 2 | 3; abertura: string; fechamento: string };
export type Lote = { ate: string; valor: number };

export type Configuracao = {
  nome_evento: string;
  local_evento: string;
  data_inicio: string;
  data_fim: string;
  vagas: number;
  valor_onibus: number;
  janelas_grupos: Janela[];
  lotes: Lote[];
  prazo_pagamento_dias: number;
  email_contato: string;
  /** Convite do grupo do WhatsApp dos confirmados (vazio = não envia) */
  link_grupo_whatsapp: string;
  /** Modelos de mensagem editados na Gestão (vazio = usa o padrão) */
  mensagens: Partial<Record<"espera" | "cobranca" | "lembrete" | "confirmacao" | "rejeicao" | "alocacao", string>>;
  regras_texto: string;
};

export type Medicacao = { nome: string; dose: string; horario: string };

export type Saude = {
  plano_saude?: boolean;
  plano_nome?: string;
  plano_carteirinha?: string;
  tem_alergia?: boolean;
  alergias_tipos?: string[];
  alergias_descricao?: string;
  usa_medicacao?: boolean;
  medicacoes?: Medicacao[];
  condicoes?: string[];
  condicoes_outras?: string;
  restricoes_alimentares?: string[];
  restricoes_outras?: string;
  autoriza_medicacao_comum?: boolean;
  restricao_atividade?: boolean;
  restricao_atividade_descricao?: string;
  observacoes?: string;
};

/** Dados extras do formulário oficial de autorização de viagem (só para menor de 16 no ônibus) */
export type DadosViagem = {
  resp_rg?: string;
  resp_rg_orgao?: string;
  resp_rg_data?: string;
  endereco?: string;
  cidade?: string;
  uf?: string;
  menor_naturalidade?: string;
  menor_rg?: string;
  menor_rg_orgao?: string;
  menor_rg_data?: string;
  mesmo_endereco?: boolean;
  menor_endereco?: string;
  menor_cidade?: string;
  menor_uf?: string;
};

export type Aceite = { em: string; ip: string; user_agent: string; hash: string; nome: string; cpf: string };
export type Aceites = Partial<Record<"privacidade" | "regras" | "autorizacao" | "ficha_medica", Aceite>>;

export type Inscricao = {
  id: string;
  numero: number;
  status: Status;
  etapa: number;
  email: string;
  grupo: 1 | 2 | 3 | null;
  vinculo_grupo2: string | null;
  vinculo_nome: string | null;
  visitante: boolean | null;
  convidado_por: string | null;
  nome: string | null;
  sexo: "M" | "F" | null;
  data_nascimento: string | null;
  cpf: string | null;
  telefone: string | null;
  faixa: "UPA" | "UMP" | "CONSELHEIRO" | null;
  gincana: boolean | null;
  transporte: "onibus" | "proprio" | null;
  resp_nome: string | null;
  resp_cpf: string | null;
  resp_parentesco: string | null;
  resp_telefone: string | null;
  resp_email: string | null;
  emergencia_nome: string | null;
  emergencia_telefone: string | null;
  saude: Saude;
  aceites: Aceites;
  viagem: DadosViagem;
  whatsapp_cobranca_em: string | null;
  whatsapp_confirmacao_em: string | null;
  whatsapp_espera_em: string | null;
  /** só existe depois da migração do lembrete */
  whatsapp_lembrete_em?: string | null;
  /** só existe depois da migração do aviso de alocação */
  whatsapp_alocacao_em?: string | null;
  enviada_em: string | null;
  lote: number | null;
  valor_inscricao: number | null;
  valor_onibus: number | null;
  valor_ajuste: number;
  motivo_rejeicao: string | null;
  aprovada_em: string | null;
  aprovada_por: string | null;
  pagamento_confirmado_em: string | null;
  pagamento_confirmado_por: string | null;
  quarto_id: string | null;
  observacoes_gestao: string | null;
  criado_em: string;
  atualizado_em: string;
};

export type Documento = {
  id: string;
  inscricao_id: string;
  tipo: "autorizacao_viagem" | "comprovante_pagamento";
  nome_arquivo: string;
  mime: string;
  tamanho: number;
  enviado_por: string;
  status: "pendente" | "aprovado" | "recusado";
  observacao: string | null;
  criado_em: string;
};

export type Quarto = {
  id: string;
  nome: string;
  sexo: "M" | "F";
  capacidade: number;
  conselheiro: string | null;
};

export const PARENTESCOS = ["Mãe", "Pai", "Tutor(a)", "Guardiã(o)"];

export const VINCULOS_GRUPO2: Record<string, string> = {
  juventude: "Participante ativo da Juventude da IPBSB",
  irmao: "Irmão(ã) de inscrito do Grupo 1",
  namorado: "Namorado(a) de inscrito do Grupo 1",
  noivo: "Noivo(a) de inscrito do Grupo 1",
};

export const TIPOS_ALERGIA = ["Medicamentos", "Alimentos", "Picada de insetos", "Pólen/poeira", "Látex", "Outra"];
export const CONDICOES = [
  "Asma/bronquite",
  "Diabetes",
  "Epilepsia/convulsões",
  "Problema cardíaco",
  "Hipertensão",
  "Rinite/sinusite",
  "Enxaqueca",
  "Sonambulismo",
  "Outra",
];
export const RESTRICOES = ["Vegetariano(a)", "Vegano(a)", "Sem lactose", "Sem glúten", "Outra"];
export const TRANSPORTE_LABEL = { onibus: "Ônibus", proprio: "Por conta própria" } as const;
export const FAIXA_LABEL = { UPA: "UPA (adolescentes)", UMP: "UMP (18 anos ou mais)", CONSELHEIRO: "Conselheiro(a)" } as const;
