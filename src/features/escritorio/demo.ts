// Motor do modo Demonstração. Ele só emite OfficeEvents (o mesmo contrato do modo
// real); nenhuma tela lê estado daqui. Cenários fixos, sem aleatoriedade, para testes.
import { pickAgent } from "./registry";
import { DIRECAO_ID, type Agent, type Etapa, type OfficeEvent } from "./types";

export type Cenario = "normal" | "devolucao" | "bloqueio";
export type Decisao = "aprovada" | "ajustes" | "rejeitada";

type Emit = (ev: OfficeEvent) => void;
type DistEvent = OfficeEvent extends infer E
  ? E extends OfficeEvent
    ? Omit<E, "id" | "em">
    : never
  : never;

interface Gate<T> {
  promise: Promise<T>;
  resolve: (v: T) => void;
}
function gate<T>(): Gate<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

export const DEMO_TEMPOS = { recepcao: 1500, trabalho: 4500, caminhada: 3000, retomada: 2500 };

export const ARQUIVOS_DEMO = [
  { nome: "roteiro.md (fictício)" },
  { nome: "capa-1080x1920.png (fictício)" },
  { nome: "video-9x16.mp4 (fictício)" },
];

class Cancelada extends Error {}

type RespostaHumana =
  | { tipo: "decisao"; decisao: Decisao; motivo?: string | undefined }
  | { tipo: "desbloqueio"; nota: string }
  | { tipo: "cancelar" };

export class DemoEngine {
  private seq = 0;
  private stopped = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private waits = new Map<string, Gate<RespostaHumana>>();
  private ocupacao: Record<string, number> = {};

  constructor(
    private opts: {
      agents: () => Agent[];
      emit: Emit;
      speed?: () => number;
      now?: () => string;
    },
  ) {}

  private now() {
    return this.opts.now ? this.opts.now() : new Date().toISOString();
  }

  private emit(tarefaId: string, ev: DistEvent) {
    if (this.stopped) throw new Cancelada();
    this.opts.emit({
      ...(ev as object),
      id: `${tarefaId}-e${++this.seq}`,
      em: this.now(),
    } as OfficeEvent);
  }

  private wait(ms: number) {
    const s = Math.max(0.25, this.opts.speed?.() ?? 1);
    return new Promise<void>((res, rej) => {
      const t = setTimeout(() => {
        this.timers.delete(t);
        if (this.stopped) rej(new Cancelada());
        else res();
      }, ms / s);
      this.timers.add(t);
    });
  }

  private async esperarHumano(tarefaId: string) {
    const real = gate<RespostaHumana>();
    this.waits.set(tarefaId, real);
    const r = await real.promise;
    this.waits.delete(tarefaId);
    if (this.stopped) throw new Cancelada();
    return r;
  }

  aguardandoHumano(tarefaId: string) {
    return this.waits.has(tarefaId);
  }

  /** Decisão da Sala de Direção. Emite o evento humano e libera o fluxo. */
  decidir(tarefaId: string, decisao: Decisao, motivo?: string) {
    const g = this.waits.get(tarefaId);
    if (!g) return false;
    g.resolve({ tipo: "decisao", decisao, motivo });
    return true;
  }

  desbloquear(tarefaId: string, nota: string) {
    const g = this.waits.get(tarefaId);
    if (!g) return false;
    g.resolve({ tipo: "desbloqueio", nota });
    return true;
  }

  cancelar(tarefaId: string) {
    const g = this.waits.get(tarefaId);
    if (!g) return false;
    g.resolve({ tipo: "cancelar" });
    return true;
  }

  stop() {
    this.stopped = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.waits.forEach((g) => g.resolve({ tipo: "cancelar" }));
  }

  /** Cria a tarefa e roda o percurso. A promise termina quando a tarefa termina. */
  iniciar(input: { titulo: string; descricao?: string; cenario: Cenario; tarefaId?: string }) {
    const id = input.tarefaId ?? `demo-${Date.now().toString(36)}-${(this.seq + 1).toString(36)}`;
    const done = this.roteiro(id, input).catch((e) => {
      if (!(e instanceof Cancelada)) throw e;
    });
    return { tarefaId: id, done };
  }

  private escolher(skill: string, sala: string) {
    const a = pickAgent(this.opts.agents(), skill, sala, this.ocupacao);
    if (a) this.ocupacao[a.id] = (this.ocupacao[a.id] ?? 0) + 1;
    return a;
  }

  /** Procura um agente com a skill; se não houver, bloqueia e espera você agir. */
  private async exigir(
    tarefaId: string,
    skill: string,
    sala: string,
    quemBloqueia: string,
  ): Promise<Agent | null> {
    for (;;) {
      const a = this.escolher(skill, sala);
      if (a) return a;
      this.emit(tarefaId, {
        tipo: "tarefa_bloqueada",
        tarefaId,
        agenteId: quemBloqueia,
        motivo: `Nenhum agente cadastrado tem a skill "${skill}".`,
        acaoEsperada: `Cadastre um agente com a skill "${skill}" (ou adicione a skill a um agente) e clique em Retomar.`,
        resumo: `Bloqueado: falta alguém com "${skill}"`,
      });
      const r = await this.esperarHumano(tarefaId);
      if (r.tipo === "cancelar") {
        this.emit(tarefaId, {
          tipo: "tarefa_erro",
          tarefaId,
          agenteId: quemBloqueia,
          motivo: "Tarefa cancelada por você.",
          resumo: "Tarefa cancelada",
        });
        return null;
      }
      this.emit(tarefaId, {
        tipo: "tarefa_retomada",
        tarefaId,
        agenteId: quemBloqueia,
        resumo: "Retomando a tarefa",
      });
    }
  }

  private async passar(
    tarefaId: string,
    de: Agent,
    para: Agent,
    etapa: Etapa,
    resumo: string,
    inicio: string,
  ) {
    this.emit(tarefaId, {
      tipo: "tarefa_transferida",
      tarefaId,
      agenteId: de.id,
      paraAgenteId: para.id,
      etapa,
      resumo,
    });
    await this.wait(DEMO_TEMPOS.caminhada);
    this.emit(tarefaId, {
      tipo: "tarefa_iniciada",
      tarefaId,
      agenteId: para.id,
      etapa,
      resumo: inicio,
    });
    await this.wait(DEMO_TEMPOS.trabalho);
  }

  private async roteiro(
    id: string,
    input: { titulo: string; descricao?: string; cenario: Cenario },
  ) {
    this.emit(id, {
      tipo: "tarefa_criada",
      tarefaId: id,
      titulo: input.titulo,
      descricao: input.descricao ?? "",
    });
    await this.wait(DEMO_TEMPOS.recepcao);

    const pesq = await this.exigir(id, "pesquisa", "pesquisa", DIRECAO_ID);
    if (!pesq) return;
    this.emit(id, {
      tipo: "tarefa_iniciada",
      tarefaId: id,
      agenteId: pesq.id,
      etapa: "pesquisa",
      resumo: "Tarefa recebida. Levantando fontes.",
    });
    await this.wait(DEMO_TEMPOS.caminhada + DEMO_TEMPOS.trabalho);

    if (input.cenario === "bloqueio") {
      this.emit(id, {
        tipo: "tarefa_bloqueada",
        tarefaId: id,
        agenteId: pesq.id,
        motivo:
          "A fonte oficial indicada está fora do ar e não há outra fonte confiável sobre o tema.",
        acaoEsperada: "Envie uma fonte alternativa (link oficial) ou cancele a tarefa.",
        resumo: "Bloqueado: fonte oficial fora do ar",
      });
      const r = await this.esperarHumano(id);
      if (r.tipo === "cancelar" || r.tipo === "decisao") {
        this.emit(id, {
          tipo: "tarefa_erro",
          tarefaId: id,
          agenteId: pesq.id,
          motivo: "Tarefa cancelada por você.",
          resumo: "Tarefa cancelada",
        });
        return;
      }
      this.emit(id, {
        tipo: "tarefa_retomada",
        tarefaId: id,
        agenteId: pesq.id,
        resumo: "Fonte recebida. Retomando.",
      });
      await this.wait(DEMO_TEMPOS.retomada);
    }

    // Produção: roteiro → arte → edição
    const rot = await this.exigir(id, "roteiro", "producao", pesq.id);
    if (!rot) return;
    await this.passar(
      id,
      pesq,
      rot,
      "producao",
      "Pesquisa concluída. Enviando para produção.",
      "Escrevendo o roteiro",
    );
    const des = await this.exigir(id, "design", "producao", rot.id);
    if (!des) return;
    await this.passar(
      id,
      rot,
      des,
      "producao",
      "Roteiro pronto. Enviando para a arte.",
      "Criando a capa",
    );
    const edi = await this.exigir(id, "edicao-video", "producao", des.id);
    if (!edi) return;
    await this.passar(
      id,
      des,
      edi,
      "producao",
      "Capa pronta. Enviando para edição.",
      "Montando o vídeo 9:16",
    );

    const rev = await this.exigir(id, "revisao", "revisao", edi.id);
    if (!rev) return;
    await this.passar(
      id,
      edi,
      rev,
      "revisao",
      "Material pronto. Pedindo revisão.",
      "Revisando o material",
    );

    if (input.cenario === "devolucao") {
      this.emit(id, {
        tipo: "revisao_devolvida",
        tarefaId: id,
        agenteId: rev.id,
        paraAgenteId: rot.id,
        etapa: "producao",
        motivo: "O gancho não prende nos 3 primeiros segundos e falta citar a fonte na tela.",
        resumo: "Devolvendo para ajuste no roteiro.",
      });
      await this.wait(DEMO_TEMPOS.caminhada);
      this.emit(id, {
        tipo: "tarefa_iniciada",
        tarefaId: id,
        agenteId: rot.id,
        etapa: "producao",
        resumo: "Ajustando o gancho",
      });
      await this.wait(DEMO_TEMPOS.trabalho);
      await this.passar(
        id,
        rot,
        rev,
        "revisao",
        "Ajuste feito. Reenviando para revisão.",
        "Revisando de novo",
      );
    }

    for (;;) {
      this.emit(id, {
        tipo: "aprovacao_solicitada",
        tarefaId: id,
        agenteId: rev.id,
        resumo: "Revisão aprovada. Aguardando sua aprovação.",
      });
      const r = await this.esperarHumano(id);
      if (r.tipo !== "decisao") {
        this.emit(id, {
          tipo: "aprovacao_decidida",
          tarefaId: id,
          decisao: "rejeitada",
          motivo: "Cancelada por você.",
          resumo: "Cancelada",
        });
        return;
      }
      if (r.decisao === "rejeitada") {
        this.emit(id, {
          tipo: "aprovacao_decidida",
          tarefaId: id,
          decisao: "rejeitada",
          motivo: r.motivo,
          resumo: "Rejeitada",
        });
        return;
      }
      if (r.decisao === "aprovada") {
        this.emit(id, {
          tipo: "aprovacao_decidida",
          tarefaId: id,
          decisao: "aprovada",
          resumo: "Aprovado!",
        });
        await this.wait(DEMO_TEMPOS.retomada);
        const dist = this.escolher("distribuicao", "revisao") ?? rev;
        this.emit(id, {
          tipo: "tarefa_concluida",
          tarefaId: id,
          agenteId: dist.id,
          resumo: "Pacote pronto. Resultado no painel.",
          resultado: {
            resumo:
              "Demonstração: vídeo curto de 45 s com capa e legenda, pronto para agendamento manual. Nada foi publicado.",
            arquivos: ARQUIVOS_DEMO,
          },
        });
        return;
      }
      // ajustes pedidos por você: volta para o roteirista e passa de novo pela revisão
      this.emit(id, {
        tipo: "aprovacao_decidida",
        tarefaId: id,
        decisao: "ajustes",
        paraAgenteId: rot.id,
        motivo: r.motivo || "Ajustes pedidos na Sala de Direção.",
        resumo: "Volta para ajuste",
      });
      await this.wait(DEMO_TEMPOS.caminhada);
      this.emit(id, {
        tipo: "tarefa_iniciada",
        tarefaId: id,
        agenteId: rot.id,
        etapa: "producao",
        resumo: "Aplicando seus ajustes",
      });
      await this.wait(DEMO_TEMPOS.trabalho);
      await this.passar(
        id,
        rot,
        rev,
        "revisao",
        "Ajustes aplicados. Reenviando para revisão.",
        "Revisando os ajustes",
      );
    }
  }
}
