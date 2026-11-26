import { describe, it, expect } from "vitest";
import { DIAS_DA_SEMANA, GRUPOS_INICIAIS, anoAtualNoBrasil, chaveDoNome, lerAno, limparTexto, validarDadosGrupo } from "./grupos-regras";

describe("nomes de grupo", () => {
  it("limparTexto apara as pontas e junta espaços repetidos", () => {
    expect(limparTexto("  Salve   Maria ")).toBe("Salve Maria");
  });

  it("chaveDoNome ignora acentos, maiúsculas e espaços: é assim que se descobre que dois nomes são o mesmo grupo", () => {
    const mesmo = ["São Gabriel", "sao gabriel", " SÃO  GABRIEL ", "Sao Gabriel"];
    for (const nome of mesmo) expect(chaveDoNome(nome)).toBe("sao gabriel");
    expect(chaveDoNome("Salve Maria")).not.toBe(chaveDoNome("Marta e Maria"));
    expect(chaveDoNome("Coração Andarilho")).toBe(chaveDoNome("coracao andarilho"));
  });
});

describe("validarDadosGrupo", () => {
  it("aceita um grupo completo e devolve os textos limpos", () => {
    const r = validarDadosGrupo({ nome: "  Salve   Maria ", dia: "Terça-feira", horario: " 20h ", local: "Paróquia Nª Srª de Fátima" });
    expect(r).toEqual({ ok: true, dados: { nome: "Salve Maria", dia: "Terça-feira", horario: "20h", local: "Paróquia Nª Srª de Fátima", descricao: null, restrito: false } });
  });

  it("dia, horário e local são opcionais: vazio vira nulo", () => {
    const r = validarDadosGrupo({ nome: "Gabaon", dia: "", horario: "   ", local: undefined });
    expect(r).toEqual({ ok: true, dados: { nome: "Gabaon", dia: null, horario: null, local: null, descricao: null, restrito: false } });
  });

  it("recusa nome vazio, curto demais ou longo demais", () => {
    for (const nome of ["", "  ", "A", undefined, null, 12]) {
      const r = validarDadosGrupo({ nome });
      expect(r.ok, String(nome)).toBe(false);
    }
    const longo = validarDadosGrupo({ nome: "x".repeat(61) });
    expect(longo.ok === false && longo.mensagem).toMatch(/60/);
    expect(validarDadosGrupo({ nome: "x".repeat(60) }).ok).toBe(true);
  });

  it("só aceita os dias da semana da lista", () => {
    for (const dia of DIAS_DA_SEMANA) expect(validarDadosGrupo({ nome: "Grupo", dia }).ok, dia).toBe(true);
    for (const ruim of ["Segunda", "segunda-feira", "Feriado", "1"]) {
      const r = validarDadosGrupo({ nome: "Grupo", dia: ruim });
      expect(r.ok === false && r.mensagem, ruim).toMatch(/dia da semana/);
    }
  });

  it("limita o horário (20) e o local (120)", () => {
    expect(validarDadosGrupo({ nome: "Grupo", horario: "x".repeat(21) }).ok).toBe(false);
    expect(validarDadosGrupo({ nome: "Grupo", horario: "12h às 13h" }).ok).toBe(true);
    expect(validarDadosGrupo({ nome: "Grupo", local: "x".repeat(121) }).ok).toBe(false);
    expect(validarDadosGrupo({ nome: "Grupo", local: "x".repeat(120) }).ok).toBe(true);
  });
});

describe("lerAno", () => {
  it("aceita número ou texto de 4 dígitos entre 2000 e 2100", () => {
    expect(lerAno(2026)).toBe(2026);
    expect(lerAno("2026")).toBe(2026);
    expect(lerAno(" 2026 ")).toBe(2026);
    expect(lerAno(2000)).toBe(2000);
    expect(lerAno(2100)).toBe(2100);
  });

  it("recusa o que não é um ano razoável", () => {
    for (const ruim of [1999, 2101, 2026.5, "26", "20260", "abc", "", null, undefined, NaN, {}]) {
      expect(lerAno(ruim as never), String(ruim)).toBeNull();
    }
  });
});

describe("anoAtualNoBrasil", () => {
  it("usa o ano de Brasília, não o de UTC (perto da virada, os dois diferem)", () => {
    // 01/01/2026 02:00 em UTC ainda é 31/12/2025 23:00 em Brasília
    expect(anoAtualNoBrasil(new Date("2026-01-01T02:00:00Z"))).toBe(2025);
    expect(anoAtualNoBrasil(new Date("2026-01-01T03:00:00Z"))).toBe(2026);
    expect(anoAtualNoBrasil(new Date("2026-07-15T12:00:00Z"))).toBe(2026);
  });
});

describe("texto da página pública (descrição e restrito)", () => {
  it("descrição: opcional, limpa os espaços e vai até 200 caracteres", () => {
    expect(validarDadosGrupo({ nome: "Gabaon", descricao: "  Adoração   ao Santíssimo " })).toMatchObject({ ok: true, dados: { descricao: "Adoração ao Santíssimo" } });
    expect(validarDadosGrupo({ nome: "Gabaon", descricao: "   " })).toMatchObject({ ok: true, dados: { descricao: null } });
    expect(validarDadosGrupo({ nome: "Gabaon", descricao: "a".repeat(201) })).toMatchObject({ ok: false });
    expect(validarDadosGrupo({ nome: "Gabaon", descricao: "a".repeat(200) }).ok).toBe(true);
  });

  it("restrito só vale quando vem exatamente true", () => {
    expect(validarDadosGrupo({ nome: "Gabaon", restrito: true })).toMatchObject({ ok: true, dados: { restrito: true } });
    for (const outro of [false, "true", 1, undefined, null]) {
      expect(validarDadosGrupo({ nome: "Gabaon", restrito: outro })).toMatchObject({ ok: true, dados: { restrito: false } });
    }
  });

  it("os 6 grupos iniciais trazem descrição, imagem e o aviso de restrito (só Salve Maria e Marta e Maria)", () => {
    for (const g of GRUPOS_INICIAIS) {
      expect(g.descricao.length, g.nome).toBeGreaterThan(5);
      expect(g.imagem, g.nome).toMatch(/^\/images\/card/);
      expect(validarDadosGrupo(g).ok, g.nome).toBe(true);
    }
    expect(GRUPOS_INICIAIS.filter((g) => g.restrito).map((g) => g.nome)).toEqual(["Salve Maria", "Marta e Maria"]);
  });
});

describe("grupos da página Sobre", () => {
  it("são 6, sem nomes repetidos, e todos passam na validação de um grupo novo", () => {
    expect(GRUPOS_INICIAIS).toHaveLength(6);
    expect(new Set(GRUPOS_INICIAIS.map((g) => chaveDoNome(g.nome))).size).toBe(6);
    for (const g of GRUPOS_INICIAIS) expect(validarDadosGrupo(g).ok, g.nome).toBe(true);
  });

  it("incluem os nomes que a frequência já usava (para os membros antigos continuarem ligados ao mesmo grupo)", () => {
    const chaves = new Set(GRUPOS_INICIAIS.map((g) => chaveDoNome(g.nome)));
    for (const antigo of ["Salve Maria", "Marta e Maria", "Coração Andarilho", "Cenáculo Online", "São Gabriel", "Gabaon"]) {
      expect(chaves.has(chaveDoNome(antigo)), antigo).toBe(true);
    }
  });
});
