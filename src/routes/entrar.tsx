import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { PageHeader, Card, Button } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mensagemErroAcesso } from "@/lib/entrar";

export const Route = createFileRoute("/entrar")({
  head: () => ({
    meta: [
      { title: "Entrar — Agência de IA V2" },
      { name: "description", content: "Acesso por e-mail e senha à Sala de Direção." },
      { property: "og:title", content: "Entrar — Agência de IA V2" },
      { property: "og:description", content: "Acesso por e-mail e senha à Sala de Direção." },
    ],
  }),
  component: Page,
});

function Page() {
  const { session, loading } = useSession();
  const navigate = useNavigate();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    try {
      if (modo === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        toast.success("Login realizado");
        void navigate({ to: "/direcao" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: { emailRedirectTo: window.location.origin + "/direcao" },
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Conta criada");
          void navigate({ to: "/direcao" });
        } else toast.success("Conta criada. Confirme pelo link enviado ao seu e-mail.");
      }
    } catch (err) {
      toast.error(mensagemErroAcesso(err));
    } finally {
      setEnviando(false);
    }
  }

  async function sair() {
    await supabase.auth.signOut();
    toast.success("Você saiu");
  }

  return (
    <>
      <PageHeader title="Entrar" subtitle="Acesso por e-mail e senha" />
      <Card className="max-w-md">
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : session ? (
          <div className="space-y-4">
            <p className="text-sm">
              Conectado como <strong>{session.user.email}</strong>.
            </p>
            <div className="flex gap-2">
              <Link
                to="/direcao"
                className="inline-flex items-center rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground"
              >
                Ir para a Sala de Direção
              </Link>
              <Button variant="outline" onClick={sair}>
                Sair
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha</Label>
              <Input
                id="senha"
                type="password"
                required
                minLength={6}
                autoComplete={modo === "entrar" ? "current-password" : "new-password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={enviando} className="w-full justify-center">
              {modo === "entrar" ? "Entrar" : "Criar conta"}
            </Button>
            <button
              type="button"
              className="text-sm text-primary underline-offset-4 hover:underline"
              onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}
            >
              {modo === "entrar" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
            </button>
          </form>
        )}
      </Card>
    </>
  );
}
