import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { dropPoint, route, type OfficeLayout, type Point } from "../layout";
import type { OfficeState } from "../reducer";
import { DIRECAO_ID, type Agent, type OfficeEvent } from "../types";

interface Walk {
  pts: Point[];
  carry: boolean;
}
interface Bubble {
  key: number;
  text: string;
  kind: "info" | "alerta";
}

const FLOOR: Record<string, [string, string]> = {
  recepcao: ["#efe3cc", "#e7d8bd"],
  direcao: ["#d9e2f5", "#cfd9ef"],
};
const WORK_FLOORS: [string, string][] = [
  ["#e9d6b0", "#e1cca3"],
  ["#d8e8d0", "#cfe0c6"],
  ["#e6e0f2", "#ddd5ec"],
  ["#f2dcd3", "#ebd1c6"],
  ["#d6e6ee", "#cbdde7"],
  ["#efe8c9", "#e7dfbb"],
];

export function Avatar({ cor, pele = "#f1c6a0" }: { cor: string; pele?: string | undefined }) {
  return (
    <svg viewBox="0 0 24 30" className="esc-avatar-svg" aria-hidden="true">
      <ellipse cx="12" cy="28.5" rx="7" ry="1.6" fill="#0003" />
      <rect className="esc-leg-l" x="7.5" y="20" width="3.6" height="7" rx="1.4" fill="#2d3142" />
      <rect className="esc-leg-r" x="12.9" y="20" width="3.6" height="7" rx="1.4" fill="#2d3142" />
      <rect x="5" y="11" width="14" height="11" rx="4.5" fill={cor} />
      <circle cx="12" cy="8" r="6" fill={pele} />
      <path d="M6 7.5a6 6 0 0 1 12 0q-2.5-2.6-6-2.6t-6 2.6z" fill="#2b2b2b" />
      <circle cx="9.8" cy="8.8" r=".9" fill="#222" />
      <circle cx="14.2" cy="8.8" r=".9" fill="#222" />
      <rect
        className="esc-doc"
        x="8"
        y="14"
        width="8"
        height="9"
        rx="1"
        fill="#fff"
        stroke="#9aa4b6"
        strokeWidth=".6"
      />
    </svg>
  );
}

export function OfficeMap({
  layout,
  agents,
  state,
  selectedId,
  onSelect,
  filtroTarefa,
  reduzir,
  velocidade,
}: {
  layout: OfficeLayout;
  agents: Agent[];
  state: OfficeState;
  selectedId: string | null;
  onSelect: (id: string) => void;
  filtroTarefa: string | null;
  reduzir: boolean;
  velocidade: number;
}) {
  const people = useMemo(
    () => [
      ...agents,
      {
        id: DIRECAO_ID,
        nome: "Você",
        especialidade: "Sala de Direção",
        skills: [],
        salaId: "direcao",
        cor: "#22344a",
      } as Agent,
    ],
    [agents],
  );
  const pos = useRef<Record<string, Point>>({});
  const queue = useRef<Record<string, Walk[]>>({});
  const els = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastIdx = useRef<number | null>(null);
  const [bubbles, setBubbles] = useState<Record<string, Bubble>>({});
  const bubbleSeq = useRef(0);
  const cfg = useRef({ reduzir, velocidade, layout });
  cfg.current = { reduzir, velocidade, layout };

  // posição inicial / após mudar a planta: quem não está andando volta à própria mesa
  useEffect(() => {
    for (const p of people) {
      const seat = layout.seats[p.id];
      if (!seat) continue;
      if (!queue.current[p.id]?.length || !pos.current[p.id]) {
        queue.current[p.id] = [];
        pos.current[p.id] = { ...seat };
      }
      place(p.id);
    }
  }, [layout, people]);

  function place(id: string) {
    const el = els.current[id];
    const p = pos.current[id];
    if (!el || !p) return;
    const fx = p.x / cfg.current.layout.w;
    el.dataset["edge"] = fx > 0.8 ? "r" : fx < 0.2 ? "l" : "";
    el.style.left = `${fx * 100}%`;
    el.style.top = `${(p.y / cfg.current.layout.h) * 100}%`;
  }

  function walk(id: string, alvo: Point | null, carregaIda: boolean, carregaVolta: boolean) {
    const L = cfg.current.layout;
    const seat = L.seats[id];
    if (!alvo || !seat || cfg.current.reduzir) return;
    const q = (queue.current[id] ??= []);
    const ultimo = q.at(-1)?.pts.at(-1) ?? pos.current[id] ?? seat;
    q.push(
      { pts: route(L, ultimo, alvo), carry: carregaIda },
      { pts: route(L, alvo, seat), carry: carregaVolta },
    );
  }

  function say(id: string, text: string | undefined, kind: Bubble["kind"]) {
    if (!text) return;
    const key = ++bubbleSeq.current;
    setBubbles((b) => ({ ...b, [id]: { key, text, kind } }));
    const dur = kind === "alerta" ? 7000 : 4500;
    setTimeout(
      () => setBubbles((b) => (b[id]?.key === key ? (({ [id]: _, ...rest }) => rest)(b) : b)),
      dur,
    );
  }

  // cada evento novo gera, no máximo, um deslocamento e um balão
  useEffect(() => {
    const evs = state.eventos;
    if (lastIdx.current === null || lastIdx.current > evs.length) lastIdx.current = evs.length;
    const L = cfg.current.layout;
    for (let i = lastIdx.current; i < evs.length; i++) {
      const ev = evs[i] as OfficeEvent;
      switch (ev.tipo) {
        case "tarefa_iniciada": {
          const primeira = !evs
            .slice(0, i)
            .some((e) => e.tarefaId === ev.tarefaId && e.tipo === "tarefa_iniciada");
          if (primeira) walk(ev.agenteId, L.reception, false, true);
          say(ev.agenteId, ev.resumo, "info");
          break;
        }
        case "tarefa_transferida":
        case "revisao_devolvida":
          walk(ev.agenteId, dropPoint(L, ev.paraAgenteId), true, false);
          say(ev.agenteId, ev.resumo, ev.tipo === "revisao_devolvida" ? "alerta" : "info");
          break;
        case "aprovacao_solicitada":
          walk(ev.agenteId, L.inbox, true, false);
          say(ev.agenteId, ev.resumo, "info");
          break;
        case "aprovacao_decidida":
          if (ev.decisao === "ajustes" && ev.paraAgenteId)
            walk(DIRECAO_ID, dropPoint(L, ev.paraAgenteId), true, false);
          say(DIRECAO_ID, ev.resumo, ev.decisao === "aprovada" ? "info" : "alerta");
          break;
        case "tarefa_bloqueada":
        case "tarefa_erro":
          say(ev.agenteId, ev.resumo, "alerta");
          break;
        case "tarefa_retomada":
        case "tarefa_concluida":
          say(ev.agenteId, ev.resumo, "info");
          break;
      }
    }
    lastIdx.current = evs.length;
  }, [state.eventos]);

  // laço de animação: só mexe no DOM dos avatares que estão andando
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const id of Object.keys(queue.current)) {
        const q = queue.current[id] ?? [];
        const el = els.current[id];
        const w = q[0];
        if (!w) {
          if (el?.dataset["walking"]) {
            delete el.dataset["walking"];
            delete el.dataset["carry"];
          }
          continue;
        }
        const p = (pos.current[id] ??= { ...(w.pts[0] ?? { x: 0, y: 0 }) });
        let step = 170 * cfg.current.velocidade * dt;
        while (step > 0 && w.pts.length) {
          const t = w.pts[0]!;
          const dx = t.x - p.x,
            dy = t.y - p.y,
            d = Math.hypot(dx, dy);
          if (d <= step) {
            p.x = t.x;
            p.y = t.y;
            w.pts.shift();
            step -= d;
          } else {
            p.x += (dx / d) * step;
            p.y += (dy / d) * step;
            if (el && Math.abs(dx) > 0.5) el.dataset["face"] = dx < 0 ? "left" : "right";
            step = 0;
          }
        }
        if (!w.pts.length) q.shift();
        if (el) {
          el.dataset["walking"] = "1";
          if (w.carry) el.dataset["carry"] = "1";
          else delete el.dataset["carry"];
        }
        place(id);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // reduzir animações: todos vão direto para a mesa
  useEffect(() => {
    if (!reduzir) return;
    for (const p of people) {
      queue.current[p.id] = [];
      const s = layout.seats[p.id];
      if (s) pos.current[p.id] = { ...s };
      const el = els.current[p.id];
      if (el) {
        delete el.dataset["walking"];
        delete el.dataset["carry"];
      }
      place(p.id);
    }
  }, [reduzir, layout, people]);

  const tarefas = Object.values(state.tarefas);
  const filtro = filtroTarefa ? state.tarefas[filtroTarefa] : null;
  const envolvidos = new Set(filtro ? [...filtro.participantes, filtro.responsavelId ?? ""] : []);
  const dim = (id: string) => (filtro ? !envolvidos.has(id) : false);
  const trabalhando = (id: string) =>
    tarefas.some(
      (t) =>
        t.responsavelId === id && t.estado === "em_execucao" && (!filtro || t.id === filtro.id),
    );
  const bloqueado = (id: string) =>
    tarefas.some(
      (t) => t.estado === "com_erro" && t.responsavelId === id && (!filtro || t.id === filtro.id),
    );
  const naRecepcao = tarefas.filter(
    (t) => t.etapa === "recepcao" && t.estado === "aguardando",
  ).length;
  const paraAprovar = tarefas.filter((t) => t.estado === "aguardando_aprovacao").length;
  let wi = 0;

  return (
    <div
      className="esc-map"
      style={
        {
          aspectRatio: `${layout.w} / ${layout.h}`,
          ["--u" as string]: `calc(100cqw / ${layout.w})`,
        } as CSSProperties
      }
    >
      <svg
        viewBox={`0 0 ${layout.w} ${layout.h}`}
        className="esc-map-svg"
        role="img"
        aria-label="Planta do escritório"
      >
        <defs>
          {layout.rooms.map((b) => {
            const [c1, c2] = FLOOR[b.room.tipo] ??
              WORK_FLOORS[wi++ % WORK_FLOORS.length] ?? ["#eee", "#ddd"];
            return (
              <pattern
                key={b.room.id}
                id={`fl-${b.room.id}`}
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <rect width="20" height="20" fill={c1} />
                <rect width="10" height="10" fill={c2} />
                <rect x="10" y="10" width="10" height="10" fill={c2} />
              </pattern>
            );
          })}
        </defs>
        <rect width={layout.w} height={layout.h} fill="#6a9f55" rx="10" />
        <rect
          x={layout.corridor.x}
          y={layout.corridor.y}
          width={layout.corridor.w}
          height={layout.corridor.h}
          fill="#c4c7cf"
        />
        {layout.rooms.map((b) => (
          <g key={b.room.id}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill={`url(#fl-${b.room.id})`}
              stroke="#3a3f5c"
              strokeWidth="6"
            />
            <rect x={b.door.x - 18} y={b.door.y - 4} width="36" height="8" fill="#c4c7cf" />
            <rect
              x={b.x + 10}
              y={b.top ? b.y + 10 : b.y + b.h - 26}
              width={b.room.nome.length * 6.4 + 14}
              height="16"
              rx="4"
              fill="#1d2033"
            />
            <text x={b.x + 17} y={b.top ? b.y + 22 : b.y + b.h - 14} className="esc-room-label">
              {b.room.nome}
            </text>
          </g>
        ))}
        {/* recepção: balcão e bandeja de entrada */}
        <rect
          x={layout.reception.x - 50}
          y={layout.reception.y - 34}
          width="100"
          height="16"
          rx="3"
          fill="#8c6239"
        />
        <rect
          x={layout.reception.x - 10}
          y={layout.reception.y - 40}
          width="20"
          height="10"
          rx="2"
          fill="#fff"
          stroke="#8c6239"
        />
        <text
          x={layout.reception.x}
          y={layout.reception.y - 46}
          textAnchor="middle"
          className="esc-count"
        >
          {naRecepcao ? `${naRecepcao} chegando` : "Entrada de tarefas"}
        </text>
        {/* direção: bandeja de aprovação */}
        <rect
          x={layout.inbox.x - 12}
          y={layout.inbox.y - 7}
          width="24"
          height="14"
          rx="2"
          fill={paraAprovar ? "#ffcd4d" : "#fff"}
          stroke="#6b4a2b"
        />
        <text x={layout.inbox.x} y={layout.inbox.y + 24} textAnchor="middle" className="esc-count">
          {paraAprovar ? `${paraAprovar} para aprovar` : "Aprovações"}
        </text>
        {/* mesas */}
        {people.map((p) => {
          const d = layout.desks[p.id];
          if (!d) return null;
          const on = trabalhando(p.id);
          return (
            <g key={p.id} opacity={dim(p.id) ? 0.25 : 1}>
              <rect x={d.x - 28} y={d.y - 9} width="56" height="18" rx="3" fill="#8c6239" />
              <rect x={d.x - 11} y={d.y - 7} width="22" height="11" rx="2" fill="#2b2b33" />
              <rect
                x={d.x - 9}
                y={d.y - 5}
                width="18"
                height="7"
                rx="1"
                fill={on ? "#7cf0c0" : "#3a4a5a"}
                className={on ? "esc-screen-on" : undefined}
              />
            </g>
          );
        })}
      </svg>

      {people.map((p) => {
        const b = bubbles[p.id];
        return (
          <button
            key={p.id}
            ref={(el) => {
              els.current[p.id] = el;
              if (el) place(p.id);
            }}
            type="button"
            className="esc-agent"
            data-dim={dim(p.id) ? "1" : undefined}
            data-sel={selectedId === p.id ? "1" : undefined}
            data-working={trabalhando(p.id) ? "1" : undefined}
            onClick={() => onSelect(p.id)}
            aria-label={`${p.nome}. Ver detalhes`}
          >
            {b && (
              <span key={b.key} className="esc-bubble" data-kind={b.kind}>
                {b.text}
              </span>
            )}
            {bloqueado(p.id) && (
              <span className="esc-flag" title="Precisa de você">
                !
              </span>
            )}
            {p.id === DIRECAO_ID && paraAprovar > 0 && (
              <span className="esc-flag esc-flag-warn">{paraAprovar}</span>
            )}
            <Avatar cor={p.cor} pele={p.id === DIRECAO_ID ? "#c68a5e" : undefined} />
            <span className="esc-name">{p.id === DIRECAO_ID ? "Você" : curto(p, people)}</span>
          </button>
        );
      })}
    </div>
  );
}

function curto(a: Agent, todos: Agent[]) {
  const partes = a.nome.split(" ");
  const primeiro = partes[0] ?? a.nome;
  const repetido = todos.some((o) => o.id !== a.id && o.nome.split(" ")[0] === primeiro);
  return repetido && partes.length > 1 ? `${primeiro} ${partes.at(-1)}` : primeiro;
}
