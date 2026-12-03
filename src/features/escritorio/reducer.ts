// Estado do escritório derivado exclusivamente de eventos (função pura, testável).
import { DIRECAO_ID, type Etapa, type OfficeEvent, type Task } from "./types";

export interface AgentActivity {
  tarefaId: string | null;
  etapa: Etapa | null;
  ultimaAtualizacao: string | null;
  historico: { em: string; texto: string; tarefaId: string }[];
}

export interface OfficeState {
  tarefas: Record<string, Task>;
  ordem: string[];
  eventos: OfficeEvent[];
  atividade: Record<string, AgentActivity>;
  /** Eventos recusados (tarefa desconhecida, id repetido). */
  rejeitados: { evento: unknown; motivo: string }[];
}

export const initialOfficeState: OfficeState = {
  tarefas: {},
  ordem: [],
  eventos: [],
  atividade: {},
  rejeitados: [],
};

const HIST_MAX = 8;

function touch(
  atividade: Record<string, AgentActivity>,
  agenteId: string,
  ev: OfficeEvent,
  texto: string,
  patch: Partial<Pick<AgentActivity, "tarefaId" | "etapa">>,
): Record<string, AgentActivity> {
  const prev = atividade[agenteId] ?? {
    tarefaId: null,
    etapa: null,
    ultimaAtualizacao: null,
    historico: [],
  };
  return {
    ...atividade,
    [agenteId]: {
      ...prev,
      ...patch,
      ultimaAtualizacao: ev.em,
      historico: [{ em: ev.em, texto, tarefaId: ev.tarefaId }, ...prev.historico].slice(
        0,
        HIST_MAX,
      ),
    },
  };
}

function addPart(t: Task, ...ids: (string | undefined)[]): string[] {
  const s = new Set(t.participantes);
  ids.forEach((i) => i && s.add(i));
  return [...s];
}

function concluir(lista: Etapa[], e: Etapa): Etapa[] {
  return lista.includes(e) ? lista : [...lista, e];
}

export function applyEvent(state: OfficeState, ev: OfficeEvent): OfficeState {
  if (state.eventos.some((e) => e.id === ev.id)) {
    return { ...state, rejeitados: [...state.rejeitados, { evento: ev, motivo: "id repetido" }] };
  }
  const eventos = [...state.eventos, ev];

  if (ev.tipo === "tarefa_criada") {
    if (state.tarefas[ev.tarefaId]) {
      return {
        ...state,
        rejeitados: [...state.rejeitados, { evento: ev, motivo: "tarefa já existe" }],
      };
    }
    const t: Task = {
      id: ev.tarefaId,
      titulo: ev.titulo,
      descricao: ev.descricao,
      criadaEm: ev.em,
      atualizadaEm: ev.em,
      estado: "aguardando",
      etapa: "recepcao",
      etapasConcluidas: [],
      responsavelId: null,
      encaminhamentos: [],
      bloqueios: [],
      participantes: [],
    };
    return {
      ...state,
      eventos,
      tarefas: { ...state.tarefas, [t.id]: t },
      ordem: [...state.ordem, t.id],
    };
  }

  const prev = state.tarefas[ev.tarefaId];
  if (!prev) {
    return {
      ...state,
      rejeitados: [...state.rejeitados, { evento: ev, motivo: "tarefa desconhecida" }],
    };
  }
  let t: Task = { ...prev, atualizadaEm: ev.em };
  let atividade = state.atividade;

  switch (ev.tipo) {
    case "tarefa_iniciada": {
      const concluidas =
        t.etapa === "recepcao" ? concluir(t.etapasConcluidas, "recepcao") : t.etapasConcluidas;
      t = {
        ...t,
        estado: "em_execucao",
        etapa: ev.etapa,
        responsavelId: ev.agenteId,
        etapasConcluidas: concluidas,
        participantes: addPart(t, ev.agenteId),
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? `Iniciou ${ev.etapa}`, {
        tarefaId: t.id,
        etapa: ev.etapa,
      });
      break;
    }
    case "tarefa_transferida":
    case "revisao_devolvida": {
      const devolucao = ev.tipo === "revisao_devolvida";
      const concluidas =
        !devolucao && ev.etapa !== t.etapa
          ? concluir(t.etapasConcluidas, t.etapa)
          : t.etapasConcluidas;
      t = {
        ...t,
        estado: "aguardando_agente",
        etapa: ev.etapa,
        responsavelId: ev.paraAgenteId,
        etapasConcluidas: devolucao
          ? concluidas.filter((e) => e !== "revisao" && e !== ev.etapa)
          : concluidas,
        encaminhamentos: [
          ...t.encaminhamentos,
          {
            em: ev.em,
            de: ev.agenteId,
            para: ev.paraAgenteId,
            resumo: ev.resumo ?? (devolucao ? ev.motivo : "Encaminhado"),
            devolucao,
          },
        ],
        participantes: addPart(t, ev.agenteId, ev.paraAgenteId),
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? "Encaminhou a tarefa", {
        tarefaId: null,
        etapa: null,
      });
      break;
    }
    case "tarefa_bloqueada":
      t = {
        ...t,
        estado: "com_erro",
        responsavelId: ev.agenteId,
        bloqueios: [
          ...t.bloqueios,
          { em: ev.em, agenteId: ev.agenteId, motivo: ev.motivo, acaoEsperada: ev.acaoEsperada },
        ],
        participantes: addPart(t, ev.agenteId),
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? `Bloqueado: ${ev.motivo}`, {
        tarefaId: t.id,
      });
      break;
    case "tarefa_retomada":
      t = {
        ...t,
        estado: "em_execucao",
        responsavelId: ev.agenteId,
        bloqueios: t.bloqueios.map((b) => (b.resolvidoEm ? b : { ...b, resolvidoEm: ev.em })),
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? "Retomou a tarefa", {
        tarefaId: t.id,
      });
      break;
    case "aprovacao_solicitada":
      t = {
        ...t,
        estado: "aguardando_aprovacao",
        etapa: "aprovacao",
        etapasConcluidas: concluir(
          t.etapasConcluidas,
          t.etapa === "aprovacao" ? "revisao" : t.etapa,
        ),
        responsavelId: DIRECAO_ID,
        encaminhamentos: [
          ...t.encaminhamentos,
          {
            em: ev.em,
            de: ev.agenteId,
            para: DIRECAO_ID,
            resumo: ev.resumo ?? "Pedido de aprovação",
            devolucao: false,
          },
        ],
        participantes: addPart(t, ev.agenteId),
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? "Pediu sua aprovação", {
        tarefaId: null,
        etapa: null,
      });
      break;
    case "aprovacao_decidida": {
      atividade = touch(atividade, DIRECAO_ID, ev, `Decisão: ${ev.decisao}`, {
        tarefaId: null,
        etapa: null,
      });
      if (ev.decisao === "aprovada") {
        t = {
          ...t,
          estado: "em_execucao",
          etapasConcluidas: concluir(t.etapasConcluidas, "aprovacao"),
        };
      } else if (ev.decisao === "rejeitada") {
        t = {
          ...t,
          estado: "concluido",
          responsavelId: null,
          resultado: {
            resumo: ev.motivo ?? "Rejeitada por você.",
            arquivos: [],
            decisao: "rejeitada",
          },
        };
      } else {
        t = {
          ...t,
          estado: "aguardando_agente",
          etapa: "producao",
          responsavelId: ev.paraAgenteId ?? null,
          etapasConcluidas: t.etapasConcluidas.filter((e) => e !== "producao" && e !== "revisao"),
          encaminhamentos: [
            ...t.encaminhamentos,
            {
              em: ev.em,
              de: DIRECAO_ID,
              para: ev.paraAgenteId ?? "",
              resumo: ev.motivo ?? "Ajustes pedidos por você",
              devolucao: true,
            },
          ],
          participantes: addPart(t, ev.paraAgenteId),
        };
      }
      break;
    }
    case "tarefa_concluida":
      t = {
        ...t,
        estado: "concluido",
        responsavelId: null,
        etapasConcluidas: concluir(t.etapasConcluidas, t.etapa),
        resultado: {
          resumo: ev.resultado.resumo,
          arquivos: ev.resultado.arquivos,
          decisao: t.resultado?.decisao,
        },
      };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? "Concluiu a tarefa", {
        tarefaId: null,
        etapa: null,
      });
      break;
    case "tarefa_erro":
      t = { ...t, estado: "com_erro", erro: ev.motivo, responsavelId: ev.agenteId };
      atividade = touch(atividade, ev.agenteId, ev, ev.resumo ?? `Erro: ${ev.motivo}`, {
        tarefaId: null,
      });
      break;
  }
  return { ...state, eventos, atividade, tarefas: { ...state.tarefas, [t.id]: t } };
}

export function blocoAtivo(t: Task) {
  return t.bloqueios.find((b) => !b.resolvidoEm) ?? null;
}
