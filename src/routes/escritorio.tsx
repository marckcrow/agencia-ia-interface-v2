import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Button, Card, PageHeader } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { OfficeMap } from "@/features/escritorio/components/OfficeMap";
import {
  AgentCard,
  Attention,
  Registry,
  TaskBoard,
  TaskForm,
} from "@/features/escritorio/components/Panels";
import { computeLayout } from "@/features/escritorio/layout";
import { DEFAULT_AGENTS, DEFAULT_ROOMS } from "@/features/escritorio/registry";
import { useOffice } from "@/features/escritorio/useOffice";
import "@/features/escritorio/escritorio.css";

export const Route = createFileRoute("/escritorio")({
  head: () => ({
    meta: [
      { title: "Escritório virtual — Agência de IA V2" },
      {
        name: "description",
        content: "Acompanhe os agentes trabalhando, as tarefas e onde o trabalho parou.",
      },
      { property: "og:title", content: "Escritório virtual — Agência de IA V2" },
      {
        property: "og:description",
        content: "Acompanhe os agentes trabalhando, as tarefas e onde o trabalho parou.",
      },
    ],
  }),
  component: Page,
});

function Page() {
  const { config, setConfig, prefs, setPrefs, state, conn, avisos, actions } = useOffice();
  const [sel, setSel] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<string | null>(null);
  const [cadastro, setCadastro] = useState(false);
  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const layout = useMemo(
    () => computeLayout(config?.rooms ?? DEFAULT_ROOMS, config?.agents ?? DEFAULT_AGENTS),
    [config],
  );

  if (!config || !prefs) {
    return <PageHeader title="Escritório virtual" subtitle="Carregando…" />;
  }
  const demo = prefs.modo === "demo";

  return (
    <div className={cn(prefs.reduzir && "esc-reduzir")}>
      <PageHeader
        title="Escritório virtual"
        subtitle="Quem está com cada tarefa, como os agentes colaboram e onde o trabalho parou"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex overflow-hidden rounded-lg border border-border"
              role="group"
              aria-label="Modo"
            >
              <button
                className={cn(
                  "px-3 py-1.5 text-sm font-semibold",
                  demo ? "bg-primary text-primary-foreground" : "bg-card",
                )}
                onClick={() => setPrefs({ modo: "demo" })}
              >
                Demonstração
              </button>
              <button
                className={cn(
                  "px-3 py-1.5 text-sm font-semibold",
                  !demo ? "bg-primary text-primary-foreground" : "bg-card",
                )}
                onClick={() => setPrefs({ modo: "real" })}
              >
                Conectado
              </button>
            </div>
            <select
              id="esc-vel"
              value={prefs.velocidade}
              onChange={(e) => setPrefs({ velocidade: Number(e.target.value) })}
              className="rounded-lg border border-border bg-card px-2 py-1.5 text-sm"
              aria-label="Velocidade"
            >
              <option value={0.5}>0,5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
            </select>
            <label className="flex items-center gap-1.5 text-sm">
              <input
                id="esc-reduzir"
                type="checkbox"
                checked={prefs.reduzir}
                onChange={(e) => setPrefs({ reduzir: e.target.checked })}
              />
              Reduzir animações
            </label>
            <Button variant="outline" onClick={() => setCadastro((v) => !v)}>
              Agentes e salas
            </Button>
          </div>
        }
      />

      {demo ? (
        <div className="mb-4 rounded-lg border border-accent/50 bg-sim px-4 py-2.5 text-sm text-accent-foreground">
          <strong>DEMONSTRAÇÃO.</strong> Agentes de exemplo, tarefas e arquivos fictícios gerados
          neste navegador. Nada é executado por IA, gravado no backend ou publicado. Três tarefas de
          exemplo começam sozinhas: fluxo completo, devolução para ajuste e bloqueio.
        </div>
      ) : (
        <div className="mb-4 rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <strong>Conectado:</strong>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-semibold",
                conn.estado === "conectado"
                  ? "bg-success/15 text-success"
                  : conn.estado === "erro"
                    ? "bg-destructive/15 text-destructive"
                    : "bg-muted",
              )}
            >
              {conn.estado === "conectado"
                ? "recebendo eventos"
                : conn.estado === "conectando"
                  ? "conectando…"
                  : conn.estado === "erro"
                    ? "sem conexão"
                    : "desligado"}
            </span>
            <input
              id="esc-url"
              value={urlDraft ?? prefs.url}
              onChange={(e) => setUrlDraft(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-1 font-mono text-xs"
              aria-label="Endereço do serviço de eventos"
            />
            <Button
              variant="outline"
              onClick={() => {
                setPrefs({ url: (urlDraft ?? prefs.url).trim() });
                setUrlDraft(null);
              }}
            >
              Conectar
            </Button>
          </div>
          {conn.estado === "erro" && <p className="mt-1 text-destructive">{conn.mensagem}</p>}
          <p className="mt-1 text-muted-foreground">
            Neste modo, tudo o que se move e todo balão vem de um evento recebido. Formato:
            docs/escritorio-eventos.md.
          </p>
        </div>
      )}
      {avisos.length > 0 && (
        <ul className="mb-4 space-y-1 text-sm text-destructive">
          {avisos.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}

      {cadastro && (
        <div className="mb-4">
          <Registry config={config} onChange={setConfig} onClose={() => setCadastro(false)} />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 min-w-0 xl:order-1">
          <div className="esc-scroll">
            <div className="esc-map-wrap">
              <OfficeMap
                layout={layout}
                agents={config.agents}
                state={state}
                selectedId={sel}
                onSelect={setSel}
                filtroTarefa={filtro}
                reduzir={prefs.reduzir}
                velocidade={prefs.velocidade}
              />
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Clique num agente para ver skills, tarefa e histórico.
            {filtro && (
              <>
                {" "}
                Mostrando só quem participou de “{state.tarefas[filtro]?.titulo}”.{" "}
                <button className="underline" onClick={() => setFiltro(null)}>
                  Mostrar todos
                </button>
              </>
            )}
          </p>
        </div>
        <div className="order-1 flex min-w-0 flex-col gap-4 xl:order-2">
          {sel && (
            <AgentCard
              id={sel}
              config={config}
              state={state}
              onSala={(id, salaId) =>
                setConfig({
                  ...config,
                  agents: config.agents.map((a) => (a.id === id ? { ...a, salaId } : a)),
                })
              }
              onClose={() => setSel(null)}
            />
          )}
          <Attention
            state={state}
            agents={config.agents}
            onOpen={(id) => {
              setAberta(id);
              setFiltro(id);
              document
                .getElementById("esc-tarefas")
                ?.scrollIntoView({ behavior: prefs.reduzir ? "auto" : "smooth" });
            }}
          />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="order-2 lg:order-1">
          <TaskForm demo={demo} onEnviar={actions.enviar} />
        </div>
        <div id="esc-tarefas" className="order-1 min-w-0 lg:order-2">
          <TaskBoard
            state={state}
            agents={config.agents}
            aberta={aberta}
            setAberta={setAberta}
            filtro={filtro}
            setFiltro={setFiltro}
            onDecidir={actions.decidir}
            onDesbloquear={actions.desbloquear}
            onCancelar={actions.cancelar}
          />
        </div>
      </div>
      {!demo && state.rejeitados.length > 0 && (
        <Card className="mt-4">
          <p className="text-sm font-semibold">Eventos recusados ({state.rejeitados.length})</p>
          <ul className="mt-1 text-xs text-muted-foreground">
            {state.rejeitados.slice(-5).map((r, i) => (
              <li key={i}>{r.motivo}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
