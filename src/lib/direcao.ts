import type { Database } from "@/integrations/supabase/types";

export type StatusConteudo = Database["public"]["Enums"]["status_conteudo"];
export type Decisao = "aprovar" | "ajustes" | "rejeitar";
export type ProdutoId = "ia-na-pratica" | "voce-sabia" | "poder-50";

export const produtoNomes: Record<ProdutoId, string> = {
  "ia-na-pratica": "IA na Prática",
  "voce-sabia": "Você Sabia?",
  "poder-50": "Poder 50+",
};

export const statusRotulos: Record<StatusConteudo, string> = {
  rascunho: "Rascunho",
  em_revisao: "Em revisão",
  aprovado: "Aprovado",
  agendado: "Agendado",
  publicado: "Publicado",
  falhou: "Falhou",
  cancelado: "Cancelado",
};

export const statusTons: Record<StatusConteudo, string> = {
  rascunho: "Rascunho",
  em_revisao: "Em revisão",
  aprovado: "Aprovado",
  agendado: "aguardando",
  publicado: "ok",
  falhou: "erro",
  cancelado: "erro",
};

export const decisaoRotulos: Record<Decisao, string> = {
  aprovar: "Aprovado",
  ajustes: "Ajustes solicitados",
  rejeitar: "Rejeitado",
};

/** Espelha o mapeamento feito pela função registrar_decisao no banco. */
export const statusAposDecisao: Record<Decisao, StatusConteudo> = {
  aprovar: "aprovado",
  ajustes: "rascunho",
  rejeitar: "cancelado",
};

export function exigeOrientacoes(d: Decisao): boolean {
  return d !== "aprovar";
}

export function nomeProduto(id: string): string {
  return produtoNomes[id as ProdutoId] ?? id;
}

export function rotuloStatus(s: string): string {
  return statusRotulos[s as StatusConteudo] ?? s;
}

export function rotuloDecisao(d: string): string {
  return decisaoRotulos[d as Decisao] ?? d;
}

export function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}
