import { describe, expect, it } from "vitest";
import { mensagemErroAcesso } from "@/lib/entrar";

describe("mensagens de acesso", () => {
  it("substitui o erro técnico de uma resposta que não é JSON", () => {
    const erro = new SyntaxError(`Unexpected token 'U', "Unauthorized" is not valid JSON`);

    expect(mensagemErroAcesso(erro)).toBe(
      "O serviço de acesso respondeu de forma inesperada. Atualize a prévia e tente novamente.",
    );
  });

  it("orienta o usuário quando a prévia bloqueia o serviço de contas", () => {
    expect(mensagemErroAcesso({ status: 401, message: "Unauthorized" })).toBe(
      "A prévia bloqueou o acesso ao serviço de contas. Abra a prévia pelo editor e tente novamente.",
    );
  });
});
