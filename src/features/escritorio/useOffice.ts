import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createHttpSource, type ConnStatus, type RealSource } from "./adapter";
import { DemoEngine, type Cenario, type Decisao } from "./demo";
import { applyEvent, initialOfficeState, type OfficeState } from "./reducer";
import { loadConfig, normalize, saveConfig, type OfficeConfig } from "./registry";
import type { OfficeEvent } from "./types";

export type Modo = "demo" | "real";

type Action = { type: "evento"; ev: OfficeEvent } | { type: "reset" };
function reducer(s: OfficeState, a: Action): OfficeState {
  return a.type === "reset" ? initialOfficeState : applyEvent(s, a.ev);
}

const PREFS = "escritorio:prefs:v1";
interface Prefs {
  modo: Modo;
  url: string;
  reduzir: boolean;
  velocidade: number;
}
function loadPrefs(): Prefs {
  const reduz =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const base: Prefs = {
    modo: "demo",
    url: "http://127.0.0.1:4321/api/escritorio",
    reduzir: reduz,
    velocidade: 1,
  };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(PREFS) || "{}") };
  } catch {
    return base;
  }
}

export function useOffice() {
  const [config, setConfigState] = useState<OfficeConfig | null>(null);
  const [prefs, setPrefsState] = useState<Prefs | null>(null);
  const [state, dispatch] = useReducer(reducer, initialOfficeState);
  const [conn, setConn] = useState<ConnStatus>({ estado: "desconectado" });
  const [avisos, setAvisos] = useState<string[]>([]);
  const engineRef = useRef<DemoEngine | null>(null);
  const sourceRef = useRef<RealSource | null>(null);
  const cfgRef = useRef<OfficeConfig | null>(null);
  const speedRef = useRef(1);

  // carrega só no navegador (SSR não tem localStorage)
  useEffect(() => {
    const c = loadConfig();
    cfgRef.current = c;
    setConfigState(c);
    setPrefsState(loadPrefs());
  }, []);

  const aviso = useCallback((m: string) => setAvisos((a) => [m, ...a].slice(0, 5)), []);

  const setConfig = useCallback((c: OfficeConfig) => {
    const n = normalize(c);
    cfgRef.current = n;
    setConfigState(n);
    saveConfig(n);
  }, []);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((old) => {
      const n = { ...(old ?? loadPrefs()), ...p };
      try {
        localStorage.setItem(PREFS, JSON.stringify(n));
      } catch {
        /* sem armazenamento */
      }
      return n;
    });
  }, []);

  useEffect(() => {
    if (prefs) speedRef.current = prefs.velocidade;
  }, [prefs]);

  const modo = prefs?.modo;
  const url = prefs?.url;

  // liga o modo escolhido
  useEffect(() => {
    if (!modo || !cfgRef.current) return;
    dispatch({ type: "reset" });
    setAvisos([]);
    if (modo === "demo") {
      setConn({ estado: "desconectado" });
      const eng = new DemoEngine({
        agents: () => cfgRef.current?.agents ?? [],
        emit: (ev) => dispatch({ type: "evento", ev }),
        speed: () => speedRef.current,
      });
      engineRef.current = eng;
      const timers = [
        setTimeout(
          () =>
            eng.iniciar({
              titulo: "5 atalhos de IA no celular",
              descricao: "Vídeo curto para IA na Prática.",
              cenario: "normal",
            }),
          400,
        ),
        setTimeout(
          () =>
            eng.iniciar({
              titulo: "A origem do código de barras",
              descricao: "Você Sabia?",
              cenario: "devolucao",
            }),
          7000,
        ),
        setTimeout(
          () =>
            eng.iniciar({
              titulo: "Golpes do Pix: como se proteger",
              descricao: "Poder 50+",
              cenario: "bloqueio",
            }),
          14000,
        ),
      ];
      return () => {
        timers.forEach(clearTimeout);
        eng.stop();
        engineRef.current = null;
      };
    }
    const src = createHttpSource(url ?? "");
    sourceRef.current = src;
    const off = src.connect(
      (ev) => dispatch({ type: "evento", ev }),
      setConn,
      (_raw, erro) => aviso(`Evento descartado: ${erro}`),
    );
    return () => {
      off();
      sourceRef.current = null;
    };
  }, [modo, url, aviso]);

  const comando = useCallback(
    async (demo: (e: DemoEngine) => boolean | void, real: (s: RealSource) => Promise<void>) => {
      if (modo === "demo") {
        const e = engineRef.current;
        if (!e) return;
        if (demo(e) === false) aviso("Esta tarefa não está esperando essa ação agora.");
        return;
      }
      const s = sourceRef.current;
      if (!s) return aviso("Não há conexão com o backend.");
      try {
        await real(s);
      } catch (err) {
        aviso(`Comando não entregue: ${(err as Error).message}`);
      }
    },
    [modo, aviso],
  );

  const actions = useMemo(
    () => ({
      enviar: (titulo: string, descricao: string, cenario: Cenario) =>
        comando(
          (e) => void e.iniciar({ titulo, descricao, cenario }),
          (s) => s.criarTarefa({ titulo, descricao }),
        ),
      decidir: (id: string, d: Decisao, motivo?: string) =>
        comando(
          (e) => e.decidir(id, d, motivo),
          (s) => s.decidir(id, d, motivo),
        ),
      desbloquear: (id: string, nota: string) =>
        comando(
          (e) => e.desbloquear(id, nota),
          (s) => s.desbloquear(id, nota),
        ),
      cancelar: (id: string) =>
        comando(
          (e) => e.cancelar(id),
          (s) => s.cancelar(id),
        ),
    }),
    [comando],
  );

  return { config, setConfig, prefs, setPrefs, state, conn, avisos, actions };
}
