import { describe, expect, it } from "vitest";
import { destinoAposEntrar, mensagemErroAcesso } from "@/lib/entrar";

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

  it("explica credenciais inválidas sem confundir com bloqueio da prévia", () => {
    expect(mensagemErroAcesso({ status: 400, message: "Invalid login credentials" })).toBe(
      "E-mail ou senha incorretos. Confira os dados e tente novamente.",
    );
  });

  it("oferece os outros métodos quando o acesso por e-mail está desativado", () => {
    expect(mensagemErroAcesso({ status: 400, message: "Email logins are disabled" })).toBe(
      "O acesso por e-mail está indisponível no momento. Use Google ou Lovable.",
    );
  });
});

describe("destino após o acesso", () => {
  it("mantém um caminho interno solicitado", () => {
    expect(destinoAposEntrar("/direcao?status=em_revisao")).toBe("/direcao?status=em_revisao");
  });

  it("bloqueia destinos externos ou para a própria tela de acesso", () => {
    expect(destinoAposEntrar("https://example.com")).toBe("/");
    expect(destinoAposEntrar("//example.com")).toBe("/");
    expect(destinoAposEntrar("/auth")).toBe("/");
  });
});
