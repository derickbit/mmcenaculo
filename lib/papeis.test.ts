import { describe, it, expect } from "vitest";
import { PAPEIS, PAPEIS_DE_CONTA, ehPapelDeConta, podeEditarFichas, rotuloDoPapel } from "./papeis";

describe("papéis", () => {
  it("são três, e só coordenação e secretaria podem ser dadas a uma conta (ADMIN nunca)", () => {
    expect([...PAPEIS]).toEqual(["ADMIN", "SECRETARIA", "COORDENACAO"]);
    expect([...PAPEIS_DE_CONTA]).toEqual(["COORDENACAO", "SECRETARIA"]);
  });

  it("ehPapelDeConta aceita só os cargos atribuíveis", () => {
    expect(ehPapelDeConta("COORDENACAO")).toBe(true);
    expect(ehPapelDeConta("SECRETARIA")).toBe(true);
    for (const ruim of ["ADMIN", "admin", "", "OUTRO", null, undefined, 3]) expect(ehPapelDeConta(ruim)).toBe(false);
  });

  it("só ADMIN e SECRETARIA editam fichas e montam quadrantes", () => {
    expect(podeEditarFichas("ADMIN")).toBe(true);
    expect(podeEditarFichas("SECRETARIA")).toBe(true);
    for (const sem of ["COORDENACAO", "", "OUTRO", null, undefined]) expect(podeEditarFichas(sem)).toBe(false);
  });

  it("o rótulo é por extenso, e um cargo desconhecido cai no de menos poder", () => {
    expect(rotuloDoPapel("ADMIN")).toBe("Administrador");
    expect(rotuloDoPapel("SECRETARIA")).toBe("Secretaria");
    expect(rotuloDoPapel("COORDENACAO")).toBe("Coordenação");
    expect(rotuloDoPapel("QUALQUER")).toBe("Coordenação");
    expect(rotuloDoPapel(null)).toBe("Coordenação");
  });
});
