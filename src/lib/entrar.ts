export const CHAVE_DESTINO_ACESSO = "agencia-ia:destino-acesso";

export function destinoAposEntrar(destino: unknown): string {
  if (
    typeof destino !== "string" ||
    !destino.startsWith("/") ||
    destino.startsWith("//") ||
    destino.includes("\\") ||
    /[\r\n]/.test(destino)
  ) {
    return "/";
  }

  const caminho = destino.split(/[?#]/, 1)[0];
  return caminho === "/auth" || caminho === "/entrar" ? "/" : destino;
}

export function mensagemErroAcesso(erro: unknown): string {
  const mensagem =
    erro instanceof Error
      ? erro.message
      : typeof erro === "object" &&
          erro !== null &&
          "message" in erro &&
          typeof erro.message === "string"
        ? erro.message
        : "";

  if (erro instanceof SyntaxError || /not valid JSON|Unexpected token/i.test(mensagem)) {
    return "O serviço de acesso respondeu de forma inesperada. Atualize a prévia e tente novamente.";
  }

  if (/email logins are disabled/i.test(mensagem)) {
    return "O acesso por e-mail está indisponível no momento. Use Google ou Lovable.";
  }

  if (/invalid login credentials/i.test(mensagem)) {
    return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
  }

  if (/email not confirmed/i.test(mensagem)) {
    return "Confirme seu e-mail pelo link recebido antes de entrar.";
  }

  if (/user already registered/i.test(mensagem)) {
    return "Este e-mail já tem uma conta. Entre com sua senha.";
  }

  if (
    typeof erro === "object" &&
    erro !== null &&
    "status" in erro &&
    erro.status === 401 &&
    /unauthorized/i.test(mensagem)
  ) {
    return "A prévia bloqueou o acesso ao serviço de contas. Abra a prévia pelo editor e tente novamente.";
  }

  return mensagem || "Não foi possível concluir";
}
