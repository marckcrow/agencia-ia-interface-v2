import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, Card } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/use-session";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { CHAVE_DESTINO_ACESSO, destinoAposEntrar, mensagemErroAcesso } from "@/lib/entrar";

type Provedor = "google" | "lovable";

export const Route = createFileRoute("/auth")({
  validateSearch: (search): { redirect?: string } => {
    const redirect = search["redirect"];
    return typeof redirect === "string" ? { redirect } : {};
  },
  head: () => ({
    meta: [
      { title: "Acesso — Agência de IA Autônoma" },
      {
        name: "description",
        content: "Entre ou crie sua conta para acessar o painel da Agência de IA Autônoma.",
      },
      { property: "og:title", content: "Acesso — Agência de IA Autônoma" },
      {
        property: "og:description",
        content: "Entre ou crie sua conta para acessar o painel da Agência de IA Autônoma.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { session, loading } = useSession();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [provedor, setProvedor] = useState<Provedor | null>(null);
  const [confirmacao, setConfirmacao] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (loading || !session) return;

    const destinoSalvo = sessionStorage.getItem(CHAVE_DESTINO_ACESSO);
    sessionStorage.removeItem(CHAVE_DESTINO_ACESSO);
    void navigate({
      to: destinoAposEntrar(search.redirect ?? destinoSalvo),
      replace: true,
    });
  }, [loading, navigate, search.redirect, session]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setErro("");
    const emailNormalizado = email.trim();

    try {
      if (modo === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailNormalizado,
          password: senha,
        });
        if (error) throw error;
        toast.success("Login realizado");
      } else {
        const destino = destinoAposEntrar(search.redirect);
        const { data, error } = await supabase.auth.signUp({
          email: emailNormalizado,
          password: senha,
          options: {
            emailRedirectTo: `${window.location.origin}/auth?redirect=${encodeURIComponent(destino)}`,
          },
        });
        if (error) throw error;

        if (data.session) {
          toast.success("Conta criada");
        } else {
          setConfirmacao(emailNormalizado);
        }
      }
    } catch (error) {
      setErro(mensagemErroAcesso(error));
    } finally {
      setEnviando(false);
    }
  }

  async function acessarCom(provedorEscolhido: Provedor) {
    setErro("");
    setProvedor(provedorEscolhido);
    sessionStorage.setItem(CHAVE_DESTINO_ACESSO, destinoAposEntrar(search.redirect));

    try {
      const resultado = await lovable.auth.signInWithOAuth(provedorEscolhido, {
        redirect_uri: `${window.location.origin}/auth`,
      });
      if (resultado.error) throw resultado.error;
      if (resultado.redirected) return;
    } catch (error) {
      sessionStorage.removeItem(CHAVE_DESTINO_ACESSO);
      setErro(mensagemErroAcesso(error));
    } finally {
      setProvedor(null);
    }
  }

  const ocupado = enviando || provedor !== null;

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[1fr_31rem]">
      <section className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <div>
          <p className="font-display text-2xl font-bold">Agência de IA</p>
          <p className="mt-1 text-sm text-sidebar-primary">Autônoma · Interface V2</p>
        </div>
        <div className="max-w-lg">
          <ShieldCheck className="mb-6 h-10 w-10 text-sidebar-primary" />
          <h1 className="font-display text-4xl font-bold leading-tight">
            Sua operação editorial, sob direção humana.
          </h1>
          <p className="mt-5 leading-relaxed text-sidebar-foreground/80">
            Acesse os painéis, acompanhe os agentes e revise cada decisão. Nenhuma publicação
            acontece sem aprovação humana.
          </p>
        </div>
        <p className="text-xs text-sidebar-foreground/60">Ambiente administrativo restrito</p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <p className="font-display text-xl font-bold">Agência de IA</p>
            <p className="text-sm text-primary">Autônoma · Interface V2</p>
          </div>

          {loading || session ? (
            <Card aria-live="polite">
              <p className="text-sm text-muted-foreground">Verificando seu acesso…</p>
            </Card>
          ) : confirmacao ? (
            <Card aria-live="polite">
              <MailCheck className="mb-4 h-9 w-9 text-primary" />
              <h2 className="font-display text-2xl font-bold">Confirme seu e-mail</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Enviamos um link de confirmação para <strong>{confirmacao}</strong>. Abra o link
                para concluir o cadastro e entrar no painel.
              </p>
              <Button
                variant="outline"
                className="mt-6 w-full justify-center"
                onClick={() => {
                  setConfirmacao(null);
                  setModo("entrar");
                  setSenha("");
                }}
              >
                Voltar para entrar
              </Button>
            </Card>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="font-display text-3xl font-bold">
                  {modo === "entrar" ? "Entre na sua conta" : "Crie sua conta"}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {modo === "entrar"
                    ? "Use um dos métodos abaixo para acessar o painel."
                    : "Cadastre-se para acessar o painel administrativo."}
                </p>
              </div>

              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={ocupado}
                  onClick={() => void acessarCom("google")}
                  className="h-11 w-full justify-center px-3 text-sm font-medium leading-5"
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#747775", color: "#1F1F1F" }}
                >
                  <GoogleLogo />
                  {provedor === "google" ? "Conectando…" : "Continuar com Google"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={ocupado}
                  onClick={() => void acessarCom("lovable")}
                  className="h-11 w-full justify-center px-3 text-sm font-medium leading-5"
                >
                  <LovableMark className="h-[18px] w-[18px]" />
                  {provedor === "lovable" ? "Conectando…" : "Continuar com Lovable"}
                </Button>
              </div>

              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                ou use e-mail e senha
                <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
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
                    onChange={(event) => setSenha(event.target.value)}
                  />
                </div>

                {erro && (
                  <p
                    role="alert"
                    className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    {erro}
                  </p>
                )}

                <Button type="submit" disabled={ocupado} className="h-11 w-full justify-center">
                  {enviando ? "Aguarde…" : modo === "entrar" ? "Entrar com e-mail" : "Criar conta"}
                </Button>
                <button
                  type="button"
                  className="w-full text-center text-sm text-primary underline-offset-4 hover:underline"
                  onClick={() => {
                    setModo(modo === "entrar" ? "criar" : "entrar");
                    setErro("");
                    setSenha("");
                  }}
                >
                  {modo === "entrar" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      className="h-[18px] w-[18px]"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
