export function mensagemErroAcesso(erro: unknown): string {
  const mensagem = erro instanceof Error ? erro.message : "";

  if (erro instanceof SyntaxError || /not valid JSON|Unexpected token/i.test(mensagem)) {
    return "O serviço de acesso respondeu de forma inesperada. Atualize a prévia e tente novamente.";
  }

  if (typeof erro === "object" && erro !== null && "status" in erro && erro.status === 401) {
    return "A prévia bloqueou o acesso ao serviço de contas. Abra a prévia pelo editor e tente novamente.";
  }

  return mensagem || "Não foi possível concluir";
}
