// Cadastro de salas e agentes. Fica no navegador (localStorage) para poder ser
// editado pela tela, sem mexer no código. Os agentes de exemplo seguem os nomes
// do backend (a1 a a9); as skills e salas são exemplos e podem ser alteradas.
import { z } from "zod";
import type { Agent, Room } from "./types";

const RECEPCAO: Room = { id: "recepcao", nome: "Recepção", tipo: "recepcao" };
const DIRECAO: Room = { id: "direcao", nome: "Sala de Direção", tipo: "direcao" };

export const DEFAULT_ROOMS: Room[] = [
  RECEPCAO,
  { id: "pesquisa", nome: "Pesquisa", tipo: "trabalho" },
  { id: "producao", nome: "Produção", tipo: "trabalho" },
  { id: "revisao", nome: "Revisão", tipo: "trabalho" },
  DIRECAO,
];

export const DEFAULT_AGENTS: Agent[] = [
  {
    id: "a1",
    nome: "Pesquisador de tendências",
    especialidade: "Pautas com fontes públicas",
    skills: ["pesquisa", "tendencias"],
    salaId: "pesquisa",
    cor: "#e07a5f",
  },
  {
    id: "a7",
    nome: "Analista de perfil",
    especialidade: "Perfil e público dos canais",
    skills: ["analise-perfil", "pesquisa"],
    salaId: "pesquisa",
    cor: "#457b9d",
  },
  {
    id: "a8",
    nome: "Analista de desempenho",
    especialidade: "Métricas dos conteúdos",
    skills: ["metricas"],
    salaId: "pesquisa",
    cor: "#6a994e",
  },
  {
    id: "a2",
    nome: "Roteirista",
    especialidade: "Roteiros curtos com gancho",
    skills: ["roteiro"],
    salaId: "producao",
    cor: "#8e6cc9",
  },
  {
    id: "a4",
    nome: "Designer",
    especialidade: "Capas e artes",
    skills: ["design"],
    salaId: "producao",
    cor: "#e76f51",
  },
  {
    id: "a5",
    nome: "Editor de vídeo",
    especialidade: "Montagem vertical 9:16",
    skills: ["edicao-video"],
    salaId: "producao",
    cor: "#2a9d8f",
  },
  {
    id: "a3",
    nome: "Revisor",
    especialidade: "Checagem de fatos e revisão",
    skills: ["revisao", "checagem"],
    salaId: "revisao",
    cor: "#3d85c6",
  },
  {
    id: "a6",
    nome: "Distribuidor",
    especialidade: "Pacote para publicação manual",
    skills: ["distribuicao"],
    salaId: "revisao",
    cor: "#f4a261",
  },
  {
    id: "a9",
    nome: "Reaproveitador de conteúdo",
    especialidade: "Novos formatos de conteúdo aprovado",
    skills: ["reaproveitamento", "roteiro"],
    salaId: "producao",
    cor: "#c9a227",
  },
];

/** Skills que o fluxo de demonstração procura, em ordem. */
export const SKILLS_DO_FLUXO = [
  "pesquisa",
  "roteiro",
  "design",
  "edicao-video",
  "revisao",
  "distribuicao",
];

const roomSchema = z.object({
  id: z.string(),
  nome: z.string().min(1),
  tipo: z.enum(["recepcao", "trabalho", "direcao"]),
});
const agentSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  especialidade: z.string(),
  skills: z.array(z.string()),
  salaId: z.string(),
  cor: z.string(),
});
const configSchema = z.object({ rooms: z.array(roomSchema), agents: z.array(agentSchema) });
export type OfficeConfig = z.infer<typeof configSchema>;

const KEY = "escritorio:config:v1";

export function loadConfig(): OfficeConfig {
  const fallback = { rooms: DEFAULT_ROOMS, agents: DEFAULT_AGENTS };
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = configSchema.safeParse(JSON.parse(raw));
    return parsed.success ? normalize(parsed.data) : fallback;
  } catch {
    return fallback;
  }
}

export function saveConfig(c: OfficeConfig) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* armazenamento indisponível: a configuração vale só nesta sessão */
  }
}

/** Garante recepção e direção, e move agentes de salas removidas para a primeira sala de trabalho. */
export function normalize(c: OfficeConfig): OfficeConfig {
  const rooms = [...c.rooms];
  if (!rooms.some((r) => r.tipo === "recepcao")) rooms.unshift(RECEPCAO);
  if (!rooms.some((r) => r.tipo === "direcao")) rooms.push(DIRECAO);
  const trabalho = rooms.filter((r) => r.tipo === "trabalho");
  const ids = new Set(trabalho.map((r) => r.id));
  const agents = c.agents.map((a) =>
    ids.has(a.salaId) || !trabalho[0] ? a : { ...a, salaId: trabalho[0].id },
  );
  return { rooms, agents };
}

export function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function nextAgentId(agents: Agent[]) {
  let n = agents.length + 1;
  while (agents.some((a) => a.id === `a${n}`)) n++;
  return `a${n}`;
}

/** Escolhe quem assume uma skill: prefere a sala da etapa e quem está menos ocupado. */
export function pickAgent(
  agents: Agent[],
  skill: string,
  salaPreferida?: string,
  ocupacao: Record<string, number> = {},
) {
  const cands = agents.filter((a) => a.skills.includes(skill));
  if (!cands.length) return null;
  return [...cands].sort((x, y) => {
    const sx = x.salaId === salaPreferida ? 0 : 1;
    const sy = y.salaId === salaPreferida ? 0 : 1;
    return sx - sy || (ocupacao[x.id] ?? 0) - (ocupacao[y.id] ?? 0);
  })[0];
}
