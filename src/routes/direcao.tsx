import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { PageHeader, Card, Badge, Button } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { aprovacoes } from "@/data/mock";
import {
  type Decisao,
  type ProdutoId,
  type StatusConteudo,
  exigeOrientacoes,
  formatarDataHora,
  nomeProduto,
  produtoNomes,
  rotuloDecisao,
  rotuloStatus,
  statusRotulos,
  statusTons,
} from "@/lib/direcao";

export const Route = createFileRoute("/direcao")({
  head: () => ({
    meta: [
      { title: "Sala de Direção — Agência de IA V2" },
      { name: "description", content: "Aprovação humana obrigatória de conteúdos." },
      { property: "og:title", content: "Sala de Direção — Agência de IA V2" },
      { property: "og:description", content: "Aprovação humana obrigatória de conteúdos." },
    ],
  }),
  component: Page,
});

const selectCls =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Page() {
  const { session, loading } = useSession();
  const uid = session?.user.id;
  const papel = useQuery({
    queryKey: ["direcao", "papel", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("role", "diretor");
      if (error) throw error;
      return data.length > 0;
    },
  });

  async function sair() {
    await supabase.auth.signOut();
  }

  return (
    <>
      <PageHeader
        title="Sala de Direção"
        subtitle="Nenhum conteúdo avança sem aprovação humana"
        actions={
          session ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">{session.user.email}</span>
              <Button variant="outline" onClick={sair}>
                Sair
              </Button>
            </div>
          ) : undefined
        }
      />
      {loading || (uid && papel.isLoading) ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : !session ? (
        <Card>
          <p className="text-sm">Entre com sua conta para acessar a Sala de Direção.</p>
          <Link
            to="/entrar"
            className="mt-3 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Ir para Entrar
          </Link>
        </Card>
      ) : papel.isError ? (
        <Card>
          <p className="text-sm text-destructive">Não foi possível verificar suas permissões.</p>
        </Card>
      ) : !papel.data ? (
        <Card>
          <p className="text-sm">Sua conta ainda não tem permissão de diretor</p>
        </Card>
      ) : (
        <PainelDiretor userId={session.user.id} />
      )}
    </>
  );
}

function PainelDiretor({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<StatusConteudo | "todos">("todos");
  const [formAberto, setFormAberto] = useState(false);

  const conteudos = useQuery({
    queryKey: ["direcao", "conteudos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conteudos")
        .select("*")
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const decisoes = useQuery({
    queryKey: ["direcao", "decisoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("decisoes")
        .select("*, conteudos(titulo)")
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["direcao"] });

  const reenviar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("reenviar_para_revisao", { _conteudo_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Conteúdo reenviado para revisão");
      void recarregar();
    },
    onError: (e) => toast.error(e.message),
  });

  const lista = conteudos.data ?? [];
  const pendentes = lista.filter((c) => c.status === "em_revisao");
  const filtrados = filtro === "todos" ? lista : lista.filter((c) => c.status === filtro);

  return (
    <>
      <div className="mb-6 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm text-success">
        Dados reais: decisões gravadas no banco
      </div>
      <p className="mb-6 text-sm font-medium">
        Nenhuma publicação é feita por esta tela. Aprovar não publica.
      </p>

      <div className="mb-6">
        <Button onClick={() => setFormAberto((v) => !v)} aria-expanded={formAberto}>
          Registrar conteúdo para aprovação
        </Button>
        {formAberto && (
          <NovoConteudo
            userId={userId}
            onDone={() => {
              setFormAberto(false);
              void recarregar();
            }}
          />
        )}
      </div>

      <section aria-labelledby="sec-pend" className="mb-8">
        <h2 id="sec-pend" className="mb-3 text-lg font-semibold">
          Aguardando decisão
        </h2>
        {conteudos.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : conteudos.isError ? (
          <p className="text-sm text-destructive">Erro ao carregar conteúdos.</p>
        ) : pendentes.length === 0 ? (
          <Card>
            <p className="text-sm text-muted-foreground">
              Nenhum conteúdo aguardando decisão. Os agentes ainda não geram conteúdo
              automaticamente; use Registrar conteúdo para testar.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {pendentes.map((c) => (
              <ItemPendente key={c.id} c={c} onDone={recarregar} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="sec-todos" className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="sec-todos" className="text-lg font-semibold">
            Todos os conteúdos
          </h2>
          <div className="flex items-center gap-2">
            <Label htmlFor="filtro" className="text-sm">
              Status
            </Label>
            <select
              id="filtro"
              className={selectCls + " w-44"}
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as StatusConteudo | "todos")}
            >
              <option value="todos">Todos</option>
              {(Object.keys(statusRotulos) as StatusConteudo[]).map((s) => (
                <option key={s} value={s}>
                  {statusRotulos[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {filtrados.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum conteúdo neste filtro.</p>
        ) : (
          <div className="space-y-2">
            {filtrados.map((c) => (
              <Card key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{c.titulo}</p>
                  <p className="text-xs text-muted-foreground">
                    {nomeProduto(c.produto_id)} · {c.tipo} · {c.agente ?? "registro manual"} ·{" "}
                    {formatarDataHora(c.criado_em)}
                  </p>
                </div>
                <Badge tone={statusTons[c.status]}>{rotuloStatus(c.status)}</Badge>
                {c.status === "rascunho" && (
                  <Button
                    variant="outline"
                    disabled={reenviar.isPending}
                    onClick={() => reenviar.mutate(c.id)}
                  >
                    Reenviar para revisão
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="sec-hist" className="mb-8">
        <h2 id="sec-hist" className="mb-3 text-lg font-semibold">
          Histórico de decisões
        </h2>
        {(decisoes.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma decisão registrada.</p>
        ) : (
          <ul className="space-y-2">
            {(decisoes.data ?? []).map((d) => (
              <li key={d.id}>
                <Card className="p-4 text-sm">
                  <p className="font-semibold">{d.conteudos?.titulo ?? "Conteúdo"}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatarDataHora(d.criado_em)} · {d.decidido_por_email ?? "—"} ·{" "}
                    {rotuloDecisao(d.decisao)} · {rotuloStatus(d.status_anterior)} →{" "}
                    {rotuloStatus(d.status_novo)}
                  </p>
                  {d.orientacoes && <p className="mt-1">Orientações: {d.orientacoes}</p>}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExemplosSimulados />
    </>
  );
}

type Conteudo = {
  id: string;
  titulo: string;
  produto_id: string;
  tipo: string;
  agente: string | null;
  criado_em: string;
  resumo: string | null;
};

function ItemPendente({ c, onDone }: { c: Conteudo; onDone: () => unknown }) {
  const [modo, setModo] = useState<Decisao | null>(null);
  const [ori, setOri] = useState("");
  const m = useMutation({
    mutationFn: async (d: Decisao) => {
      const { error } = await supabase.rpc("registrar_decisao", {
        _conteudo_id: c.id,
        _decisao: d,
        _orientacoes: ori.trim(),
      });
      if (error) throw error;
      return d;
    },
    onSuccess: (d) => {
      toast.success(`Decisão registrada: ${rotuloDecisao(d)}`);
      void onDone();
    },
    onError: (e) => toast.error(e.message),
  });
  const oriId = `ori-${c.id}`;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{c.titulo}</p>
          <p className="text-xs text-muted-foreground">
            {nomeProduto(c.produto_id)} · {c.tipo} · {c.agente ?? "registro manual"} ·{" "}
            {formatarDataHora(c.criado_em)}
          </p>
          {c.resumo && <p className="mt-1 text-sm">{c.resumo}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={m.isPending} onClick={() => m.mutate("aprovar")}>
            Aprovar
          </Button>
          <Button variant="outline" disabled={m.isPending} onClick={() => setModo("ajustes")}>
            Pedir ajustes
          </Button>
          <Button variant="danger" disabled={m.isPending} onClick={() => setModo("rejeitar")}>
            Rejeitar
          </Button>
        </div>
      </div>
      {modo && exigeOrientacoes(modo) && (
        <form
          className="mt-4 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ori.trim()) {
              toast.error("Informe as orientações");
              return;
            }
            m.mutate(modo);
          }}
        >
          <Label htmlFor={oriId}>
            Orientações ({modo === "ajustes" ? "ajustes" : "motivo da rejeição"}) — obrigatório
          </Label>
          <Textarea
            id={oriId}
            required
            autoFocus
            value={ori}
            onChange={(e) => setOri(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              variant={modo === "rejeitar" ? "danger" : "primary"}
              disabled={m.isPending}
            >
              Confirmar {modo === "ajustes" ? "pedido de ajustes" : "rejeição"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setModo(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function NovoConteudo({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [produto, setProduto] = useState<ProdutoId>("ia-na-pratica");
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState("Roteiro");
  const [agente, setAgente] = useState("");
  const [resumo, setResumo] = useState("");
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("conteudos").insert({
        produto_id: produto,
        titulo: titulo.trim(),
        tipo: tipo.trim(),
        agente: agente || null,
        resumo: resumo.trim() || null,
        status: "em_revisao",
        origem: "manual",
        criado_por: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Conteúdo registrado para aprovação");
      onDone();
    },
    onError: (e) => toast.error(e.message),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    m.mutate();
  }
  return (
    <Card className="mt-3">
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="nc-produto">Produto</Label>
          <select
            id="nc-produto"
            className={selectCls}
            value={produto}
            onChange={(e) => setProduto(e.target.value as ProdutoId)}
          >
            {(Object.keys(produtoNomes) as ProdutoId[]).map((p) => (
              <option key={p} value={p}>
                {produtoNomes[p]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nc-tipo">Tipo</Label>
          <select
            id="nc-tipo"
            className={selectCls}
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            {["Roteiro", "Post curto", "Vídeo", "Arte"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="nc-titulo">Título</Label>
          <Input
            id="nc-titulo"
            required
            maxLength={160}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nc-agente">Agente (opcional)</Label>
          <select
            id="nc-agente"
            className={selectCls}
            value={agente}
            onChange={(e) => setAgente(e.target.value)}
          >
            <option value="">Registro manual</option>
            {Array.from({ length: 8 }, (_, i) => `A${i + 1}`).map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="nc-resumo">Resumo</Label>
          <Textarea id="nc-resumo" value={resumo} onChange={(e) => setResumo(e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <Button type="submit" disabled={m.isPending}>
            Registrar
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ExemplosSimulados() {
  const [dec, setDec] = useState<Record<number, string>>({});
  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">
        Exemplos simulados (não gravam no banco)
      </summary>
      <div className="mt-4 space-y-3">
        {aprovacoes.map((a) => (
          <Card key={a.id} className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{a.titulo}</p>
              <p className="text-xs text-muted-foreground">
                {a.produto} · {a.tipo} · gerado por {a.agente}
              </p>
            </div>
            {dec[a.id] ? (
              <Badge tone={dec[a.id] === "Aprovado" ? "Aprovado" : "erro"}>
                {dec[a.id]} (simulado)
              </Badge>
            ) : (
              <div className="flex gap-2">
                <Button onClick={() => setDec({ ...dec, [a.id]: "Aprovado" })}>Aprovar</Button>
                <Button
                  variant="outline"
                  onClick={() => setDec({ ...dec, [a.id]: "Ajustes solicitados" })}
                >
                  Pedir ajustes
                </Button>
                <Button variant="danger" onClick={() => setDec({ ...dec, [a.id]: "Rejeitado" })}>
                  Rejeitar
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </details>
  );
}
