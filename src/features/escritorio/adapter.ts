// Adaptador do modo real. Recebe eventos dos agentes por SSE e envia os comandos
// humanos (nova tarefa, decisão, desbloqueio) por HTTP. O formato está em
// docs/escritorio-eventos.md. Nenhum evento é inventado aqui: o que não passar
// na validação é descartado e aparece como aviso.
import { officeEventSchema, type OfficeEvent } from "./types";

export type ConnStatus =
  | { estado: "desconectado" }
  | { estado: "conectando" }
  | { estado: "conectado" }
  | { estado: "erro"; mensagem: string };

export interface ComandoTarefa {
  titulo: string;
  descricao: string;
}

export interface RealSource {
  connect(
    onEvent: (e: OfficeEvent) => void,
    onStatus: (s: ConnStatus) => void,
    onInvalid: (raw: unknown, erro: string) => void,
  ): () => void;
  criarTarefa(c: ComandoTarefa): Promise<void>;
  decidir(
    tarefaId: string,
    decisao: "aprovada" | "ajustes" | "rejeitada",
    motivo?: string,
  ): Promise<void>;
  desbloquear(tarefaId: string, nota: string): Promise<void>;
  cancelar(tarefaId: string): Promise<void>;
}

/** Valida um payload bruto recebido do backend. */
export function parseEvent(
  raw: unknown,
): { ok: true; evento: OfficeEvent } | { ok: false; erro: string } {
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return { ok: false, erro: "JSON inválido" };
    }
  }
  const r = officeEventSchema.safeParse(data);
  return r.success
    ? { ok: true, evento: r.data }
    : {
        ok: false,
        erro: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      };
}

/**
 * baseUrl aponta para o serviço de eventos, por exemplo http://127.0.0.1:4321/api/escritorio.
 * Espera:  GET  {base}/eventos              (text/event-stream, um OfficeEvent JSON por mensagem)
 *          POST {base}/tarefas               { titulo, descricao }
 *          POST {base}/tarefas/:id/decisao   { decisao, motivo? }
 *          POST {base}/tarefas/:id/desbloqueio { nota }
 *          POST {base}/tarefas/:id/cancelamento
 */
export function createHttpSource(baseUrl: string): RealSource {
  const base = baseUrl.replace(/\/+$/, "");
  async function post(path: string, body: unknown) {
    const r = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    if (!r.ok) throw new Error(`O backend respondeu ${r.status} em ${path}`);
  }
  return {
    connect(onEvent, onStatus, onInvalid) {
      if (typeof EventSource === "undefined") {
        onStatus({ estado: "erro", mensagem: "Este navegador não suporta EventSource." });
        return () => {};
      }
      onStatus({ estado: "conectando" });
      const es = new EventSource(`${base}/eventos`);
      es.onopen = () => onStatus({ estado: "conectado" });
      es.onerror = () =>
        onStatus({
          estado: "erro",
          mensagem: `Sem resposta de ${base}/eventos. O backend expõe essa rota e permite CORS?`,
        });
      es.onmessage = (m) => {
        const r = parseEvent(m.data);
        if (r.ok) onEvent(r.evento);
        else onInvalid(m.data, r.erro);
      };
      return () => es.close();
    },
    criarTarefa: (c) => post("/tarefas", c),
    decidir: (id, decisao, motivo) =>
      post(`/tarefas/${encodeURIComponent(id)}/decisao`, { decisao, motivo }),
    desbloquear: (id, nota) => post(`/tarefas/${encodeURIComponent(id)}/desbloqueio`, { nota }),
    cancelar: (id) => post(`/tarefas/${encodeURIComponent(id)}/cancelamento`, {}),
  };
}
