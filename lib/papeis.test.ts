import { describe, it, expect } from "vitest";
import { PAPEIS, PAPEIS_DE_CONTA, ehPapelDeConta, podeGerir, rotuloDoPapel } from "./papeis";

describe("papéis", () => {
  it("são três, e só coordenação e secretaria podem ser dadas a uma conta (ADMIN nunca)", () => {
    expect([...PAPEIS]).toEqual(["ADMIN", "COORDENACAO", "SECRETARIA"]);
    expect([...PAPEIS_DE_CONTA]).toEqual(["COORDENACAO", "SECRETARIA"]);
  });

  it("ehPapelDeConta aceita só os cargos atribuíveis", () => {
    expect(ehPapelDeConta("COORDENACAO")).toBe(true);
    expect(ehPapelDeConta("SECRETARIA")).toBe(true);
    for (const ruim of ["ADMIN", "admin", "", "OUTRO", null, undefined, 3]) expect(ehPapelDeConta(ruim)).toBe(false);
  });

  it("a gestão do painel é só de ADMIN e COORDENACAO: a secretaria e qualquer outro valor ficam de fora", () => {
    expect(podeGerir("ADMIN")).toBe(true);
    expect(podeGerir("COORDENACAO")).toBe(true);
    for (const sem of ["SECRETARIA", "", "OUTRO", "admin", null, undefined]) expect(podeGerir(sem)).toBe(false);
  });

  it("o rótulo é por extenso, e um cargo desconhecido mostra o de menos poder", () => {
    expect(rotuloDoPapel("ADMIN")).toBe("Administrador");
    expect(rotuloDoPapel("COORDENACAO")).toBe("Coordenação");
    expect(rotuloDoPapel("SECRETARIA")).toBe("Secretaria");
    expect(rotuloDoPapel("QUALQUER")).toBe("Secretaria");
    expect(rotuloDoPapel(null)).toBe("Secretaria");
  });
});
