// Escritório virtual: tipos de domínio e contrato de eventos.
// O contrato está documentado em docs/escritorio-eventos.md. Toda mudança de tarefa,
// movimento de avatar e balão de comunicação nasce de um OfficeEvent.
import { z } from "zod";

export type RoomKind = "recepcao" | "trabalho" | "direcao";

export interface Room {
  id: string;
  nome: string;
  tipo: RoomKind;
}

export interface Agent {
  id: string;
  nome: string;
  especialidade: string;
  skills: string[];
  salaId: string;
  cor: string;
}

/** Etapas do percurso de uma tarefa. */
export const ETAPAS = ["recepcao", "pesquisa", "producao", "revisao", "aprovacao"] as const;
export type Etapa = (typeof ETAPAS)[number];

export const ETAPA_LABEL: Record<Etapa, string> = {
  recepcao: "Recepção",
  pesquisa: "Pesquisa",
  producao: "Produção",
  revisao: "Revisão",
  aprovacao: "Sua aprovação",
};

export type TaskState =
  | "aguardando"
  | "em_execucao"
  | "aguardando_agente"
  | "aguardando_aprovacao"
  | "concluido"
  | "com_erro";

export const STATE_LABEL: Record<TaskState, string> = {
  aguardando: "Aguardando",
  em_execucao: "Em execução",
  aguardando_agente: "Aguardando outro agente",
  aguardando_aprovacao: "Aguardando sua aprovação",
  concluido: "Concluído",
  com_erro: "Com erro",
};

export interface Arquivo {
  nome: string;
  url?: string | undefined;
}

export interface Encaminhamento {
  em: string;
  de: string;
  para: string;
  resumo: string;
  devolucao: boolean;
}

export interface Bloqueio {
  em: string;
  agenteId: string;
  motivo: string;
  acaoEsperada: string;
  resolvidoEm?: string;
}

export interface Task {
  id: string;
  titulo: string;
  descricao: string;
  criadaEm: string;
  atualizadaEm: string;
  estado: TaskState;
  etapa: Etapa;
  etapasConcluidas: Etapa[];
  responsavelId: string | null;
  encaminhamentos: Encaminhamento[];
  bloqueios: Bloqueio[];
  resultado?: { resumo: string; arquivos: Arquivo[]; decisao?: string | undefined };
  erro?: string;
  /** Agentes que já tocaram a tarefa (usado no filtro do escritório). */
  participantes: string[];
}

/** Id reservado para o humano na Sala de Direção. */
export const DIRECAO_ID = "voce";

const etapa = z.enum(ETAPAS);
const arquivo = z.object({ nome: z.string(), url: z.string().optional() });
const base = {
  id: z.string().min(1),
  em: z.string().min(1),
  tarefaId: z.string().min(1),
  /** Resumo curto mostrado no balão. Máximo 120 caracteres. */
  resumo: z.string().max(120).optional(),
};

export const officeEventSchema = z.discriminatedUnion("tipo", [
  z.object({
    ...base,
    tipo: z.literal("tarefa_criada"),
    titulo: z.string(),
    descricao: z.string().default(""),
  }),
  z.object({ ...base, tipo: z.literal("tarefa_iniciada"), agenteId: z.string(), etapa }),
  z.object({
    ...base,
    tipo: z.literal("tarefa_transferida"),
    agenteId: z.string(),
    paraAgenteId: z.string(),
    etapa,
  }),
  z.object({
    ...base,
    tipo: z.literal("revisao_devolvida"),
    agenteId: z.string(),
    paraAgenteId: z.string(),
    etapa,
    motivo: z.string(),
  }),
  z.object({
    ...base,
    tipo: z.literal("tarefa_bloqueada"),
    agenteId: z.string(),
    motivo: z.string(),
    acaoEsperada: z.string(),
  }),
  z.object({ ...base, tipo: z.literal("tarefa_retomada"), agenteId: z.string() }),
  z.object({ ...base, tipo: z.literal("aprovacao_solicitada"), agenteId: z.string() }),
  z.object({
    ...base,
    tipo: z.literal("aprovacao_decidida"),
    decisao: z.enum(["aprovada", "ajustes", "rejeitada"]),
    paraAgenteId: z.string().optional(),
    motivo: z.string().optional(),
  }),
  z.object({
    ...base,
    tipo: z.literal("tarefa_concluida"),
    agenteId: z.string(),
    resultado: z.object({ resumo: z.string(), arquivos: z.array(arquivo).default([]) }),
  }),
  z.object({ ...base, tipo: z.literal("tarefa_erro"), agenteId: z.string(), motivo: z.string() }),
]);

export type OfficeEvent = z.infer<typeof officeEventSchema>;
export type OfficeEventType = OfficeEvent["tipo"];
