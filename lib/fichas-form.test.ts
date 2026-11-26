import { describe, it, expect } from "vitest";
import { dataParaCampo, lerJaFezCenaculo, opcoesCom, textoJaFezCenaculo } from "./fichas-form";

describe("já fez Cenáculo (texto gravado)", () => {
  it("lê os dois formatos do formulário público", () => {
    expect(lerJaFezCenaculo("Não fez")).toEqual({ modo: "NAO", numero: "" });
    expect(lerJaFezCenaculo("Fez o 82º")).toEqual({ modo: "SIM", numero: "82" });
    expect(lerJaFezCenaculo("Fez o 7º")).toEqual({ modo: "SIM", numero: "7" });
  });

  it("valor em outro formato (ficha antiga) ou vazio vira ORIGINAL, para não ser trocado sem querer", () => {
    for (const estranho of ["Sim, no ano passado", "fez o 80", "", null, undefined]) {
      expect(lerJaFezCenaculo(estranho).modo).toBe("ORIGINAL");
    }
  });

  it("monta o texto no mesmo formato que o formulário público grava", () => {
    expect(textoJaFezCenaculo("NAO", "", "qualquer")).toBe("Não fez");
    expect(textoJaFezCenaculo("SIM", " 83 ", "qualquer")).toBe("Fez o 83º");
    expect(textoJaFezCenaculo("ORIGINAL", "", "Sim, no ano passado")).toBe("Sim, no ano passado");
    expect(textoJaFezCenaculo("ORIGINAL", "", null)).toBe("");
  });

  it("ler e montar de volta devolve o mesmo texto", () => {
    for (const texto of ["Não fez", "Fez o 82º", "Fez o 1º"]) {
      const { modo, numero } = lerJaFezCenaculo(texto);
      expect(textoJaFezCenaculo(modo, numero, texto)).toBe(texto);
    }
  });
});

describe("opcoesCom", () => {
  it("devolve a lista; se o valor atual não está nela, acrescenta no fim (não perde o dado)", () => {
    expect(opcoesCom("A", ["A", "B"])).toEqual(["A", "B"]);
    expect(opcoesCom("Z", ["A", "B"])).toEqual(["A", "B", "Z"]);
    expect(opcoesCom(null, ["A", "B"])).toEqual(["A", "B"]);
    expect(opcoesCom("", ["A", "B"])).toEqual(["A", "B"]);
  });
});

describe("dataParaCampo", () => {
  it("devolve yyyy-mm-dd da data em UTC, sem escorregar um dia pelo fuso", () => {
    expect(dataParaCampo(new Date("1990-05-20T00:00:00.000Z"))).toBe("1990-05-20");
    expect(dataParaCampo("2017-03-10T00:00:00.000Z")).toBe("2017-03-10");
  });
});
