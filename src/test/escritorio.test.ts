import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoEngine, type Cenario } from "@/features/escritorio/demo";
import {
  applyEvent,
  blocoAtivo,
  initialOfficeState,
  type OfficeState,
} from "@/features/escritorio/reducer";
import {
  DEFAULT_AGENTS,
  DEFAULT_ROOMS,
  normalize,
  pickAgent,
} from "@/features/escritorio/registry";
import { parseEvent } from "@/features/escritorio/adapter";
import { computeLayout, route } from "@/features/escritorio/layout";
import type { Agent, OfficeEvent } from "@/features/escritorio/types";

function rodar(agents: Agent[] = DEFAULT_AGENTS) {
  let state: OfficeState = initialOfficeState;
  const eventos: OfficeEvent[] = [];
  const engine = new DemoEngine({
    agents: () => agents,
    emit: (e) => {
      eventos.push(e);
      state = applyEvent(state, e);
    },
  });
  return { engine, eventos, get: () => state };
}

function tf(r: ReturnType<typeof rodar>, id: string) {
  const t = r.get().tarefas[id];
  if (!t) throw new Error(`tarefa ${id} não existe`);
  return t;
}

async function avancarAte(cond: () => boolean, maxMs = 120_000) {
  for (let t = 0; t < maxMs && !cond(); t += 1000) await vi.advanceTimersByTimeAsync(1000);
  expect(cond()).toBe(true);
}

describe("Escritório virtual · modo Demonstração", { timeout: 30_000 }, () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fluxo completo: recepção → pesquisa → produção → revisão → sua aprovação → resultado", async () => {
    const r = rodar();
    const { tarefaId, done } = r.engine.iniciar({
      titulo: "5 atalhos de IA",
      cenario: "normal" as Cenario,
    });
    expect(tf(r, tarefaId).estado).toBe("aguardando");
    expect(tf(r, tarefaId).etapa).toBe("recepcao");

    await avancarAte(() => tf(r, tarefaId).estado === "aguardando_aprovacao");
    const t = tf(r, tarefaId);
    expect(t.etapasConcluidas).toEqual(["recepcao", "pesquisa", "producao", "revisao"]);
    expect(t.encaminhamentos.map((e) => `${e.de}>${e.para}`)).toEqual([
      "a1>a2",
      "a2>a4",
      "a4>a5",
      "a5>a3",
      "a3>voce",
    ]);
    expect(t.encaminhamentos[0]?.resumo).toBe("Pesquisa concluída. Enviando para produção.");
    expect(r.eventos.map((e) => e.tipo)).toContain("tarefa_transferida");

    expect(r.engine.decidir(tarefaId, "aprovada")).toBe(true);
    await avancarAte(() => tf(r, tarefaId).estado === "concluido");
    await done;
    const fim = tf(r, tarefaId);
    expect(fim.estado).toBe("concluido");
    expect(fim.resultado?.arquivos.length).toBe(3);
    expect(fim.etapasConcluidas).toContain("aprovacao");
    expect(r.get().rejeitados).toEqual([]);
  });

  it("revisão devolve para ajuste e depois segue", async () => {
    const r = rodar();
    const { tarefaId, done } = r.engine.iniciar({
      titulo: "Origem do código de barras",
      cenario: "devolucao",
    });
    await avancarAte(() => r.eventos.some((e) => e.tipo === "revisao_devolvida"));
    const dev = tf(r, tarefaId);
    expect(dev.estado).toBe("aguardando_agente");
    expect(dev.responsavelId).toBe("a2");
    expect(dev.encaminhamentos.at(-1)).toMatchObject({ de: "a3", para: "a2", devolucao: true });
    expect(dev.etapasConcluidas).not.toContain("revisao");

    await avancarAte(() => tf(r, tarefaId).estado === "aguardando_aprovacao");
    // você também pode pedir ajustes
    r.engine.decidir(tarefaId, "ajustes", "Trocar a capa");
    await avancarAte(
      () =>
        tf(r, tarefaId).estado === "aguardando_aprovacao" &&
        tf(r, tarefaId).encaminhamentos.filter((e) => e.para === "voce").length === 2,
    );
    r.engine.decidir(tarefaId, "aprovada");
    await avancarAte(() => tf(r, tarefaId).estado === "concluido");
    await done;
    expect(tf(r, tarefaId).estado).toBe("concluido");
    expect(tf(r, tarefaId).encaminhamentos.filter((e) => e.devolucao).length).toBe(2);
  });

  it("bloqueio mostra motivo e ação esperada, e retoma quando você age", async () => {
    const r = rodar();
    const { tarefaId, done } = r.engine.iniciar({ titulo: "Golpes do Pix", cenario: "bloqueio" });
    await avancarAte(() => tf(r, tarefaId).estado === "com_erro");
    const b = blocoAtivo(tf(r, tarefaId));
    expect(b?.motivo).toMatch(/fonte oficial/);
    expect(b?.acaoEsperada).toMatch(/fonte alternativa/);
    expect(r.engine.desbloquear(tarefaId, "https://www.bcb.gov.br")).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(tf(r, tarefaId).estado).toBe("em_execucao");
    expect(blocoAtivo(tf(r, tarefaId))).toBeNull();
    await avancarAte(() => tf(r, tarefaId).estado === "aguardando_aprovacao");
    r.engine.decidir(tarefaId, "rejeitada", "Tema fora da linha editorial");
    await done;
    expect(tf(r, tarefaId).resultado?.decisao).toBe("rejeitada");
  });

  it("bloqueia quando nenhum agente tem a skill exigida", async () => {
    const semEditor = DEFAULT_AGENTS.filter((a) => a.id !== "a5");
    const r = rodar(semEditor);
    const { tarefaId, done } = r.engine.iniciar({ titulo: "Teste", cenario: "normal" });
    await avancarAte(() => tf(r, tarefaId).estado === "com_erro");
    expect(blocoAtivo(tf(r, tarefaId))?.motivo).toMatch(/edicao-video/);
    r.engine.cancelar(tarefaId);
    await done;
    expect(tf(r, tarefaId).erro).toMatch(/cancelada/);
  });
});

describe("Escritório virtual · contrato e cadastro", () => {
  it("recusa evento de tarefa desconhecida e id repetido", () => {
    const ev: OfficeEvent = {
      id: "x1",
      em: "2026-12-02T00:00:00Z",
      tipo: "tarefa_iniciada",
      tarefaId: "nao-existe",
      agenteId: "a1",
      etapa: "pesquisa",
    };
    const s = applyEvent(initialOfficeState, ev);
    expect(s.rejeitados[0]?.motivo).toBe("tarefa desconhecida");
    const c: OfficeEvent = {
      id: "c1",
      em: "2026-12-02T00:00:00Z",
      tipo: "tarefa_criada",
      tarefaId: "t1",
      titulo: "T",
      descricao: "",
    };
    const s2 = applyEvent(applyEvent(initialOfficeState, c), c);
    expect(s2.rejeitados[0]?.motivo).toBe("id repetido");
  });

  it("valida eventos recebidos do backend", () => {
    expect(
      parseEvent('{"id":"1","em":"x","tipo":"tarefa_criada","tarefaId":"t","titulo":"T"}').ok,
    ).toBe(true);
    expect(parseEvent('{"id":"1","em":"x","tipo":"tarefa_iniciada","tarefaId":"t"}').ok).toBe(
      false,
    );
    expect(parseEvent("não é json").ok).toBe(false);
    const longo = "x".repeat(121);
    expect(
      parseEvent({
        id: "1",
        em: "x",
        tipo: "tarefa_retomada",
        tarefaId: "t",
        agenteId: "a1",
        resumo: longo,
      }).ok,
    ).toBe(false);
  });

  it("escolhe agente pela skill, preferindo a sala da etapa", () => {
    expect(pickAgent(DEFAULT_AGENTS, "roteiro", "producao")?.id).toBe("a2");
    expect(pickAgent(DEFAULT_AGENTS, "pesquisa", "revisao")?.id).toBe("a1");
    expect(pickAgent(DEFAULT_AGENTS, "inexistente")).toBeNull();
  });

  it("normaliza salas e move agentes de sala removida", () => {
    const c = normalize({
      rooms: DEFAULT_ROOMS.filter((r) => r.id !== "pesquisa" && r.tipo !== "direcao"),
      agents: DEFAULT_AGENTS,
    });
    expect(c.rooms.some((r) => r.tipo === "direcao")).toBe(true);
    expect(c.agents.find((a) => a.id === "a1")?.salaId).toBe("producao");
  });

  it("rota entre salas passa pelo corredor", () => {
    const l = computeLayout(DEFAULT_ROOMS, DEFAULT_AGENTS);
    const pts = route(l, l.seats["a1"]!, l.seats["a3"]!);
    expect(pts.some((p) => p.y === l.corridorY)).toBe(true);
    expect(pts.at(-1)).toEqual(l.seats["a3"]);
  });
});
