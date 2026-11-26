import { describe, it, expect } from "vitest";
import { aniversario, entradaDoFormulario, normalizarInstagram, validarMembro } from "./membros-regras";

const ok = (entrada: Parameters<typeof validarMembro>[0]) => {
  const r = validarMembro(entrada);
  if (!r.ok) throw new Error(JSON.stringify(r.erros));
  return r.dados;
};
const erros = (entrada: Parameters<typeof validarMembro>[0]) => {
  const r = validarMembro(entrada);
  return r.ok ? {} : r.erros;
};

describe("validarMembro", () => {
  it("só o nome é obrigatório: o resto vazio vira nulo", () => {
    expect(ok({ nome: "  Ana   Maria " })).toEqual({
      nome: "Ana Maria",
      telefone: null,
      email: null,
      cidade: null,
      dataNascimento: null,
      instagram: null,
      cenaculoFeito: null,
    });
    expect(erros({ nome: "   " }).nome).toMatch(/obrigatório/);
    expect(erros({}).nome).toMatch(/obrigatório/);
  });

  it("nome: máximo de 100 caracteres", () => {
    expect(erros({ nome: "a".repeat(101) }).nome).toMatch(/100/);
    expect(erros({ nome: "a".repeat(100) }).nome).toBeUndefined();
  });

  it("telefone: precisa de DDD; é guardado formatado", () => {
    expect(ok({ nome: "A", telefone: "53999998888" }).telefone).toBe("(53) 99999-8888");
    expect(ok({ nome: "A", telefone: "(53) 3333-4444" }).telefone).toBe("(53) 3333-4444");
    expect(erros({ nome: "A", telefone: "9999" }).telefone).toMatch(/inválido/);
  });

  it("e-mail: formato válido, guardado em minúsculas", () => {
    expect(ok({ nome: "A", email: "  Ana@Exemplo.COM " }).email).toBe("ana@exemplo.com");
    for (const ruim of ["ana", "ana@", "ana@x", "a na@x.com"]) expect(erros({ nome: "A", email: ruim }).email, ruim).toMatch(/inválido/);
  });

  it("cidade: máximo de 80", () => {
    expect(ok({ nome: "A", cidade: " Pelotas " }).cidade).toBe("Pelotas");
    expect(erros({ nome: "A", cidade: "x".repeat(81) }).cidade).toMatch(/80/);
  });

  it("nascimento: data real, depois de 1900 e não no futuro; vira meia-noite UTC", () => {
    expect(ok({ nome: "A", dataNascimento: "1990-05-20" }).dataNascimento?.toISOString()).toBe("1990-05-20T00:00:00.000Z");
    for (const ruim of ["20/05/1990", "1990-02-30", "1899-12-31", "2999-01-01"]) {
      expect(erros({ nome: "A", dataNascimento: ruim }).dataNascimento, ruim).toBeTruthy();
    }
  });

  it("instagram: aceita @usuario, usuario e o endereço do perfil; recusa o que não é usuário", () => {
    expect(ok({ nome: "A", instagram: "@cenaculo.mmc" }).instagram).toBe("cenaculo.mmc");
    expect(ok({ nome: "A", instagram: "cenaculo_mmc" }).instagram).toBe("cenaculo_mmc");
    expect(ok({ nome: "A", instagram: "https://www.instagram.com/cenaculo.mmc/?hl=pt" }).instagram).toBe("cenaculo.mmc");
    expect(erros({ nome: "A", instagram: "meu perfil" }).instagram).toMatch(/inválido/);
    expect(normalizarInstagram("@@x")).toBe("x");
  });

  it("número do Cenáculo: inteiro de 1 a 999", () => {
    expect(ok({ nome: "A", cenaculoFeito: "83" }).cenaculoFeito).toBe(83);
    expect(ok({ nome: "A", cenaculoFeito: 7 as unknown as string }).cenaculoFeito).toBeNull(); // só texto vindo do formulário vale
    for (const ruim of ["0", "1000", "8.5", "83º", "-1", "abc"]) expect(erros({ nome: "A", cenaculoFeito: ruim }).cenaculoFeito, ruim).toBeTruthy();
  });

  it("junta todos os erros de uma vez", () => {
    const e = erros({ nome: "", telefone: "1", email: "x", cenaculoFeito: "0" });
    expect(Object.keys(e).sort()).toEqual(["cenaculoFeito", "email", "nome", "telefone"]);
  });
});

describe("entradaDoFormulario e aniversario", () => {
  it("lê os campos do formulário (ausentes viram vazio)", () => {
    const f = new FormData();
    f.set("nome", "Ana");
    f.set("cidade", "Pelotas");
    expect(entradaDoFormulario(f)).toMatchObject({ nome: "Ana", cidade: "Pelotas", telefone: "", cenaculoFeito: "" });
  });

  it("aniversario mostra dia/mês, sem o ano e sem depender do fuso", () => {
    expect(aniversario(new Date("1990-05-20T00:00:00Z"))).toBe("20/05");
    expect(aniversario("2001-01-01T00:00:00.000Z")).toBe("01/01");
    expect(aniversario(null)).toBe("");
  });
});
