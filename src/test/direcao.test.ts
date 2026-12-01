import { describe, expect, it } from "vitest";
import {
  exigeOrientacoes,
  nomeProduto,
  rotuloStatus,
  statusAposDecisao,
  statusRotulos,
} from "@/lib/direcao";

describe("Sala de Direção", () => {
  it("mapeia decisões para o novo status", () => {
    expect(statusAposDecisao).toEqual({
      aprovar: "aprovado",
      ajustes: "rascunho",
      rejeitar: "cancelado",
    });
  });
  it("exige orientações para ajustes e rejeição, não para aprovação", () => {
    expect(exigeOrientacoes("aprovar")).toBe(false);
    expect(exigeOrientacoes("ajustes")).toBe(true);
    expect(exigeOrientacoes("rejeitar")).toBe(true);
  });
  it("traz rótulos em português para todos os status", () => {
    expect(Object.values(statusRotulos)).toEqual([
      "Rascunho",
      "Em revisão",
      "Aprovado",
      "Agendado",
      "Publicado",
      "Falhou",
      "Cancelado",
    ]);
    expect(rotuloStatus("em_revisao")).toBe("Em revisão");
  });
  it("mostra o nome legível dos produtos", () => {
    expect(nomeProduto("ia-na-pratica")).toBe("IA na Prática");
    expect(nomeProduto("voce-sabia")).toBe("Você Sabia?");
    expect(nomeProduto("poder-50")).toBe("Poder 50+");
  });
});
