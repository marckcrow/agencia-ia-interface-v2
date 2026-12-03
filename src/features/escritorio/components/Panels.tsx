import { useState } from "react";
import { Badge, Button, Card } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import type { Cenario, Decisao } from "../demo";
import { blocoAtivo, type OfficeState } from "../reducer";
import { nextAgentId, slug, type OfficeConfig } from "../registry";
import {
  DIRECAO_ID,
  ETAPA_LABEL,
  ETAPAS,
  STATE_LABEL,
  type Agent,
  type Task,
  type TaskState,
} from "../types";

const TONE: Record<TaskState, string> = {
  aguardando: "bg-secondary text-secondary-foreground",
  em_execucao: "bg-primary/15 text-primary",
  aguardando_agente: "bg-muted text-muted-foreground",
  aguardando_aprovacao: "bg-warning/25 text-accent-foreground",
  concluido: "bg-success/15 text-success",
  com_erro: "bg-destructive/15 text-destructive",
};

export function StateBadge({ s, bloqueada }: { s: TaskState; bloqueada?: boolean }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[s])}>
      {s === "com_erro" && bloqueada ? "Com erro: bloqueada" : STATE_LABEL[s]}
    </span>
  );
}

const hora = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";

export function nomeDe(agents: Agent[], id: string | null | undefined) {
  if (!id) return "—";
  if (id === DIRECAO_ID) return "Você";
  return agents.find((a) => a.id === id)?.nome ?? id;
}

/* ---------------------------- Nova tarefa ---------------------------- */
export function TaskForm({
  demo,
  onEnviar,
}: {
  demo: boolean;
  onEnviar: (t: string, d: string, c: Cenario) => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [cenario, setCenario] = useState<Cenario>("normal");
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Enviar tarefa</h2>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!titulo.trim()) return;
          onEnviar(titulo.trim(), descricao.trim(), cenario);
          setTitulo("");
          setDescricao("");
        }}
      >
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-semibold text-muted-foreground">Título</span>
          <input
            id="esc-titulo"
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ex.: Vídeo sobre golpes no WhatsApp"
            className="rounded-lg border border-border bg-card px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-semibold text-muted-foreground">Descrição</span>
          <textarea
            id="esc-descricao"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            rows={2}
            className="rounded-lg border border-border bg-card px-3 py-2"
            placeholder="Produto, público, formato"
          />
        </label>
        {demo && (
          <label className="grid gap-1 text-sm">
            <span className="text-xs font-semibold text-muted-foreground">
              Cenário da demonstração
            </span>
            <select
              id="esc-cenario"
              value={cenario}
              onChange={(e) => setCenario(e.target.value as Cenario)}
              className="rounded-lg border border-border bg-card px-3 py-2"
            >
              <option value="normal">Fluxo completo</option>
              <option value="devolucao">Revisão devolve para ajuste</option>
              <option value="bloqueio">Bloqueio na pesquisa</option>
            </select>
          </label>
        )}
        <Button type="submit">Enviar para a Recepção</Button>
      </form>
    </Card>
  );
}

/* ---------------------------- Precisa de você ---------------------------- */
export function Attention({
  state,
  agents,
  onOpen,
}: {
  state: OfficeState;
  agents: Agent[];
  onOpen: (id: string) => void;
}) {
  const itens = Object.values(state.tarefas).filter(
    (t) => t.estado === "aguardando_aprovacao" || t.estado === "com_erro",
  );
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Precisa de você</h2>
      {!itens.length && (
        <p className="mt-2 text-sm text-muted-foreground">Nada parado esperando você.</p>
      )}
      <ul className="mt-2 space-y-2">
        {itens.map((t) => {
          const b = blocoAtivo(t);
          return (
            <li key={t.id}>
              <button
                className="w-full rounded-lg border border-border p-2.5 text-left hover:bg-muted"
                onClick={() => onOpen(t.id)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{t.titulo}</span>
                  <StateBadge s={t.estado} bloqueada={!!blocoAtivo(t)} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {b
                    ? `Parou em ${ETAPA_LABEL[t.etapa]} com ${nomeDe(agents, b.agenteId)}: ${b.acaoEsperada}`
                    : t.erro
                      ? t.erro
                      : "Revisão concluída. Falta a sua decisão."}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------------------- Painel de tarefas ---------------------------- */
export function TaskBoard({
  state,
  agents,
  aberta,
  setAberta,
  filtro,
  setFiltro,
  onDecidir,
  onDesbloquear,
  onCancelar,
}: {
  state: OfficeState;
  agents: Agent[];
  aberta: string | null;
  setAberta: (id: string | null) => void;
  filtro: string | null;
  setFiltro: (id: string | null) => void;
  onDecidir: (id: string, d: Decisao, motivo?: string) => void;
  onDesbloquear: (id: string, nota: string) => void;
  onCancelar: (id: string) => void;
}) {
  const lista = [...state.ordem]
    .reverse()
    .map((id) => state.tarefas[id])
    .filter((t): t is Task => !!t);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Tarefas</h2>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Filtrar escritório
          <select
            id="esc-filtro"
            value={filtro ?? ""}
            onChange={(e) => setFiltro(e.target.value || null)}
            className="max-w-[14rem] rounded-lg border border-border bg-card px-2 py-1 text-sm text-foreground"
          >
            <option value="">Todas as tarefas</option>
            {lista.map((t) => (
              <option key={t.id} value={t.id}>
                {t.titulo}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!lista.length && <p className="mt-3 text-sm text-muted-foreground">Nenhuma tarefa ainda.</p>}
      <ul className="mt-3 space-y-2">
        {lista.map((t) => (
          <li key={t.id} className="rounded-lg border border-border">
            <button
              className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-3 text-left"
              onClick={() => setAberta(aberta === t.id ? null : t.id)}
              aria-expanded={aberta === t.id}
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{t.titulo}</span>
              <StateBadge s={t.estado} bloqueada={!!blocoAtivo(t)} />
              <span className="w-full text-xs text-muted-foreground">
                {ETAPA_LABEL[t.etapa]} · responsável: {nomeDe(agents, t.responsavelId)} · atualizado{" "}
                {hora(t.atualizadaEm)}
              </span>
              <Steps t={t} />
            </button>
            {aberta === t.id && (
              <TaskDetail
                t={t}
                agents={agents}
                filtrando={filtro === t.id}
                onFiltrar={() => setFiltro(filtro === t.id ? null : t.id)}
                onDecidir={onDecidir}
                onDesbloquear={onDesbloquear}
                onCancelar={onCancelar}
              />
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Steps({ t }: { t: Task }) {
  return (
    <span className="grid w-full grid-cols-5 gap-1" aria-label="Etapas">
      {ETAPAS.map((e) => {
        const feito = t.etapasConcluidas.includes(e);
        const atual = !feito && t.etapa === e && t.estado !== "concluido";
        return (
          <span
            key={e}
            className={cn(
              "truncate rounded px-1 py-0.5 text-center text-[10px] font-semibold",
              feito
                ? "bg-success/20 text-success"
                : atual
                  ? t.estado === "com_erro"
                    ? "bg-destructive/20 text-destructive"
                    : t.estado === "aguardando_aprovacao"
                      ? "bg-warning/30 text-accent-foreground"
                      : "bg-primary/20 text-primary"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {ETAPA_LABEL[e]}
          </span>
        );
      })}
    </span>
  );
}

function TaskDetail({
  t,
  agents,
  filtrando,
  onFiltrar,
  onDecidir,
  onDesbloquear,
  onCancelar,
}: {
  t: Task;
  agents: Agent[];
  filtrando: boolean;
  onFiltrar: () => void;
  onDecidir: (id: string, d: Decisao, motivo?: string) => void;
  onDesbloquear: (id: string, nota: string) => void;
  onCancelar: (id: string) => void;
}) {
  const [nota, setNota] = useState("");
  const b = blocoAtivo(t);
  return (
    <div className="space-y-4 border-t border-border p-3 text-sm">
      {t.descricao && <p className="text-muted-foreground">{t.descricao}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onFiltrar}>
          {filtrando ? "Mostrar todos no escritório" : "Destacar no escritório"}
        </Button>
      </div>

      {b && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <p className="font-semibold text-destructive">
            Bloqueada com {nomeDe(agents, b.agenteId)}
          </p>
          <p className="mt-1">
            <strong>Motivo:</strong> {b.motivo}
          </p>
          <p className="mt-1">
            <strong>O que você precisa fazer:</strong> {b.acaoEsperada}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id={`esc-nota-${t.id}`}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Fonte alternativa ou observação"
              className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-1.5"
            />
            <Button onClick={() => onDesbloquear(t.id, nota)}>Retomar</Button>
            <Button variant="danger" onClick={() => onCancelar(t.id)}>
              Cancelar tarefa
            </Button>
          </div>
        </div>
      )}

      {t.estado === "aguardando_aprovacao" && (
        <div className="rounded-lg border border-warning/60 bg-warning/10 p-3">
          <p className="font-semibold">Sala de Direção: sua aprovação é obrigatória</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button onClick={() => onDecidir(t.id, "aprovada")}>Aprovar</Button>
            <Button variant="outline" onClick={() => onDecidir(t.id, "ajustes", nota || undefined)}>
              Pedir ajustes
            </Button>
            <Button variant="danger" onClick={() => onDecidir(t.id, "rejeitada")}>
              Rejeitar
            </Button>
          </div>
          <input
            id={`esc-ajuste-${t.id}`}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ajuste pedido (opcional)"
            className="mt-2 w-full rounded-lg border border-border bg-card px-3 py-1.5"
          />
        </div>
      )}

      {t.erro && <p className="text-destructive">{t.erro}</p>}

      {t.resultado && (
        <div className="rounded-lg border border-success/40 bg-success/5 p-3">
          <p className="font-semibold">
            Resultado{t.resultado.decisao === "rejeitada" ? " (rejeitada)" : ""}
          </p>
          <p className="mt-1">{t.resultado.resumo}</p>
          {!!t.resultado.arquivos.length && (
            <ul className="mt-2 list-disc pl-5">
              {t.resultado.arquivos.map((a) => (
                <li key={a.nome}>
                  {a.url ? (
                    <a className="underline" href={a.url} target="_blank" rel="noreferrer">
                      {a.nome}
                    </a>
                  ) : (
                    a.nome
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Encaminhamentos
        </p>
        {!t.encaminhamentos.length && (
          <p className="mt-1 text-muted-foreground">Ainda na Recepção.</p>
        )}
        <ol className="mt-1 space-y-1">
          {t.encaminhamentos.map((e, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-16 shrink-0 tabular-nums text-muted-foreground">{hora(e.em)}</span>
              <span>
                <strong>{nomeDe(agents, e.de)}</strong> → <strong>{nomeDe(agents, e.para)}</strong>
                {e.devolucao && <Badge tone="alerta">devolução</Badge>}{" "}
                <span className="text-muted-foreground">{e.resumo}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      {t.bloqueios.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Bloqueios
          </p>
          <ul className="mt-1 space-y-1">
            {t.bloqueios.map((x, i) => (
              <li key={i}>
                {hora(x.em)} · {nomeDe(agents, x.agenteId)}: {x.motivo}{" "}
                {x.resolvidoEm ? (
                  <span className="text-success">(resolvido {hora(x.resolvidoEm)})</span>
                ) : (
                  <span className="text-destructive">(em aberto)</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Agente selecionado ---------------------------- */
export function AgentCard({
  id,
  config,
  state,
  onSala,
  onClose,
}: {
  id: string;
  config: OfficeConfig;
  state: OfficeState;
  onSala: (agenteId: string, salaId: string) => void;
  onClose: () => void;
}) {
  const a = config.agents.find((x) => x.id === id);
  const act = state.atividade[id];
  const tarefaAtual = Object.values(state.tarefas).find(
    (t) => t.responsavelId === id && t.estado !== "concluido",
  );
  const nome = id === DIRECAO_ID ? "Você (Sala de Direção)" : (a?.nome ?? id);
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold">{nome}</h2>
          {a && (
            <p className="text-xs text-muted-foreground">
              {a.id} · {a.especialidade}
            </p>
          )}
        </div>
        <button className="text-xs text-muted-foreground underline" onClick={onClose}>
          Fechar
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        {a && (
          <>
            <dt className="text-muted-foreground">Skills</dt>
            <dd className="flex flex-wrap gap-1">
              {a.skills.map((s) => (
                <span key={s} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                  {s}
                </span>
              ))}
            </dd>
            <dt className="text-muted-foreground">Sala</dt>
            <dd>
              <select
                id={`esc-sala-${a.id}`}
                value={a.salaId}
                onChange={(e) => onSala(a.id, e.target.value)}
                className="rounded border border-border bg-card px-2 py-0.5"
              >
                {config.rooms
                  .filter((r) => r.tipo === "trabalho")
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
              </select>
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">Tarefa atual</dt>
        <dd>
          {tarefaAtual ? (
            <>
              {tarefaAtual.titulo} <StateBadge s={tarefaAtual.estado} />
            </>
          ) : (
            "Nenhuma"
          )}
        </dd>
        <dt className="text-muted-foreground">Etapa</dt>
        <dd>{tarefaAtual ? ETAPA_LABEL[tarefaAtual.etapa] : "—"}</dd>
        <dt className="text-muted-foreground">Última atualização</dt>
        <dd>{hora(act?.ultimaAtualizacao)}</dd>
      </dl>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Histórico recente
      </p>
      {!act?.historico.length && (
        <p className="mt-1 text-sm text-muted-foreground">Sem registros nesta sessão.</p>
      )}
      <ul className="mt-1 space-y-1 text-sm">
        {act?.historico.map((h, i) => (
          <li key={i} className="flex gap-2">
            <span className="w-16 shrink-0 tabular-nums text-muted-foreground">{hora(h.em)}</span>
            <span>
              {h.texto}{" "}
              <span className="text-muted-foreground">· {state.tarefas[h.tarefaId]?.titulo}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------------------------- Cadastro ---------------------------- */
const CORES: string[] = [
  "#e07a5f",
  "#3d85c6",
  "#8e6cc9",
  "#2a9d8f",
  "#f4a261",
  "#e76f51",
  "#457b9d",
  "#6a994e",
  "#c9a227",
  "#b5838d",
];

export function Registry({
  config,
  onChange,
  onClose,
}: {
  config: OfficeConfig;
  onChange: (c: OfficeConfig) => void;
  onClose: () => void;
}) {
  const salas = config.rooms.filter((r) => r.tipo === "trabalho");
  const vazio = {
    nome: "",
    especialidade: "",
    skills: "",
    salaId: salas[0]?.id ?? "",
    cor: CORES[config.agents.length % CORES.length] ?? "#e07a5f",
  };
  const [novo, setNovo] = useState(vazio);
  const [novaSala, setNovaSala] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const skillsDe = (s: string) => [
    ...new Set(
      s
        .split(",")
        .map((x) => slug(x))
        .filter(Boolean),
    ),
  ];

  function salvarAgente() {
    if (!novo.nome.trim()) return;
    const dados = {
      nome: novo.nome.trim(),
      especialidade: novo.especialidade.trim(),
      skills: skillsDe(novo.skills),
      salaId: novo.salaId,
      cor: novo.cor,
    };
    const agents = editando
      ? config.agents.map((a) => (a.id === editando ? { ...a, ...dados } : a))
      : [...config.agents, { id: nextAgentId(config.agents), ...dados }];
    onChange({ ...config, agents });
    setNovo({ ...vazio, cor: CORES[(config.agents.length + 1) % CORES.length] ?? "#e07a5f" });
    setEditando(null);
  }

  return (
    <Card className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Agentes e salas</h2>
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        O cadastro fica salvo neste navegador. As skills decidem quem assume cada etapa: pesquisa,
        roteiro, design, edicao-video, revisao e distribuicao.
      </p>

      <section>
        <h3 className="font-semibold">Salas de trabalho</h3>
        <ul className="mt-2 space-y-2">
          {salas.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2">
              <input
                id={`esc-room-${r.id}`}
                value={r.nome}
                onChange={(e) =>
                  onChange({
                    ...config,
                    rooms: config.rooms.map((x) =>
                      x.id === r.id ? { ...x, nome: e.target.value } : x,
                    ),
                  })
                }
                className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
                aria-label="Nome da sala"
              />
              <span className="text-xs text-muted-foreground">
                {config.agents.filter((a) => a.salaId === r.id).length} agente(s)
              </span>
              <Button
                variant="danger"
                disabled={salas.length <= 1}
                onClick={() =>
                  onChange({ ...config, rooms: config.rooms.filter((x) => x.id !== r.id) })
                }
              >
                Remover
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input
            id="esc-nova-sala"
            value={novaSala}
            onChange={(e) => setNovaSala(e.target.value)}
            placeholder="Nova sala (ex.: Distribuição)"
            className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          />
          <Button
            variant="outline"
            disabled={!novaSala.trim() || salas.length >= 6}
            onClick={() => {
              let id = slug(novaSala) || "sala";
              while (config.rooms.some((r) => r.id === id)) id += "-2";
              const dir = config.rooms.filter((r) => r.tipo === "direcao");
              onChange({
                ...config,
                rooms: [
                  ...config.rooms.filter((r) => r.tipo !== "direcao"),
                  { id, nome: novaSala.trim(), tipo: "trabalho" },
                  ...dir,
                ],
              });
              setNovaSala("");
            }}
          >
            Adicionar sala
          </Button>
        </div>
      </section>

      <section>
        <h3 className="font-semibold">Agentes</h3>
        <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
          {config.agents.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 p-2 text-sm">
              <span className="h-3 w-3 rounded-full" style={{ background: a.cor }} />
              <span className="font-semibold">{a.id}</span>
              <span className="min-w-0 flex-1">{a.nome}</span>
              <span className="font-mono text-xs text-muted-foreground">{a.skills.join(", ")}</span>
              <button
                className="text-xs underline"
                onClick={() => {
                  setEditando(a.id);
                  setNovo({
                    nome: a.nome,
                    especialidade: a.especialidade,
                    skills: a.skills.join(", "),
                    salaId: a.salaId,
                    cor: a.cor,
                  });
                }}
              >
                Editar
              </button>
              <button
                className="text-xs text-destructive underline"
                onClick={() =>
                  onChange({ ...config, agents: config.agents.filter((x) => x.id !== a.id) })
                }
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            id="esc-ag-nome"
            value={novo.nome}
            onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
            placeholder="Nome"
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          />
          <input
            id="esc-ag-esp"
            value={novo.especialidade}
            onChange={(e) => setNovo({ ...novo, especialidade: e.target.value })}
            placeholder="Especialidade"
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          />
          <input
            id="esc-ag-skills"
            value={novo.skills}
            onChange={(e) => setNovo({ ...novo, skills: e.target.value })}
            placeholder="Skills separadas por vírgula"
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          />
          <select
            id="esc-ag-sala"
            value={novo.salaId}
            onChange={(e) => setNovo({ ...novo, salaId: e.target.value })}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
          >
            {salas.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 sm:col-span-2">
            {CORES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                onClick={() => setNovo({ ...novo, cor: c })}
                className={cn(
                  "h-6 w-6 rounded-full border-2",
                  novo.cor === c ? "border-foreground" : "border-transparent",
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <div className="mt-2 flex gap-2">
          <Button onClick={salvarAgente}>
            {editando ? "Salvar alterações" : "Cadastrar agente"}
          </Button>
          {editando && (
            <Button
              variant="outline"
              onClick={() => {
                setEditando(null);
                setNovo(vazio);
              }}
            >
              Cancelar edição
            </Button>
          )}
        </div>
      </section>
    </Card>
  );
}
