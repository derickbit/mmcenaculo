import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { progressoMeta, lerMeta, META_PADRAO } from "./contador";

describe("progressoMeta", () => {
  it("meio caminho", () => {
    expect(progressoMeta(25, 50)).toEqual({ total: 25, meta: 50, porcentagem: 50, atingida: false, faltam: 25 });
  });

  it("zero inscritos", () => {
    expect(progressoMeta(0, 50)).toMatchObject({ porcentagem: 0, atingida: false, faltam: 50 });
  });

  it("bateu a meta exatamente", () => {
    expect(progressoMeta(50, 50)).toMatchObject({ porcentagem: 100, atingida: true, faltam: 0 });
  });

  it("passou da meta: a barra não passa de 100% e o total real é mantido", () => {
    expect(progressoMeta(57, 50)).toMatchObject({ total: 57, porcentagem: 100, atingida: true, faltam: 0 });
  });

  it("meta inválida cai no padrão em vez de dividir por zero", () => {
    expect(progressoMeta(10, 0).meta).toBe(META_PADRAO);
    expect(progressoMeta(10, NaN).meta).toBe(META_PADRAO);
    expect(progressoMeta(10, -5).meta).toBe(META_PADRAO);
  });
});

describe("lerMeta", () => {
  it("aceita inteiros de 1 a 9999", () => {
    expect(lerMeta("50")).toBe(50);
    expect(lerMeta(" 80 ")).toBe(80);
    expect(lerMeta("1")).toBe(1);
    expect(lerMeta("9999")).toBe(9999);
  });

  it("recusa vazio, zero, negativo, decimal, texto e valor enorme", () => {
    for (const ruim of ["", "0", "-3", "12.5", "abc", "10000", "1e3", null, undefined]) {
      expect(lerMeta(ruim as string | null | undefined)).toBeNull();
    }
  });
});

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  // Trava de segurança: nunca rodar testes em um banco que não seja de testes.
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("contarInscritos (banco de testes)", () => {
  const sufixo = Date.now().toString(36);
  let prisma: PrismaClient;
  let contarInscritos: typeof import("./contador").contarInscritos;
  const ids: Record<string, string> = {};

  const novoEvento = (chave: string, tipo: string) =>
    prisma.evento
      .create({ data: { nome: `Conta ${chave} ${sufixo}`, tipo, dataInicio: new Date("2027-05-30T12:00:00Z") } })
      .then((e) => (ids[chave] = e.id));

  const novaInscricao = (eventoId: string, n: string) =>
    prisma.inscricao.create({
      data: { eventoId, nomeCompleto: `Pessoa ${n}`, email: `${n}.${sufixo}@teste.com`, telefone: "(53) 99999-9999", cidade: "Pelotas", dataNascimento: new Date("1990-01-01") },
    });

  const novaCrianca = (eventoId: string, n: string) =>
    prisma.inscricaoKids.create({
      data: {
        eventoId, criancaNome: n, criancaNascimento: new Date("2017-01-01"), responsavelNome: "Ana",
        responsavelTelefone: "(53) 98888-7777", responsavelEmail: `kids.${sufixo}@teste.com`, parentesco: "MAE", consentimentoEm: new Date("2027-01-01"),
      },
    });

  beforeAll(async () => {
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    ({ contarInscritos } = await import("./contador"));

    await novoEvento("cenaculo", "CENACULO");
    await novoEvento("outro-cenaculo", "CENACULO");
    await novoEvento("vazio", "CENACULO");
    await novoEvento("kids", "KIDS");

    await novaInscricao(ids["cenaculo"], "a");
    await novaInscricao(ids["cenaculo"], "b");
    await novaInscricao(ids["cenaculo"], "c");
    await novaInscricao(ids["outro-cenaculo"], "d");
    await novaCrianca(ids["kids"], "Pedro");
    await novaCrianca(ids["kids"], "Maria");
  });

  afterAll(async () => {
    // Apagar os eventos leva junto as inscrições (cascata).
    await prisma.evento.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.$disconnect();
  });

  it("conta por evento, sem misturar um evento com o outro", async () => {
    const r = await contarInscritos([
      { id: ids["cenaculo"], tipo: "CENACULO" },
      { id: ids["outro-cenaculo"], tipo: "CENACULO" },
    ]);
    expect(r[ids["cenaculo"]]).toBe(3);
    expect(r[ids["outro-cenaculo"]]).toBe(1);
  });

  it("evento sem inscritos aparece com zero", async () => {
    const r = await contarInscritos([{ id: ids["vazio"], tipo: "CENACULO" }]);
    expect(r[ids["vazio"]]).toBe(0);
  });

  it("Kids conta as crianças, e adulto e Kids na mesma chamada não se misturam", async () => {
    const r = await contarInscritos([
      { id: ids["kids"], tipo: "KIDS" },
      { id: ids["cenaculo"], tipo: "CENACULO" },
    ]);
    expect(r[ids["kids"]]).toBe(2);
    expect(r[ids["cenaculo"]]).toBe(3);
  });

  it("lista vazia não consulta nada e devolve vazio", async () => {
    expect(await contarInscritos([])).toEqual({});
  });

  it("o evento novo nasce com a meta padrão de 50", async () => {
    const e = await prisma.evento.findUniqueOrThrow({ where: { id: ids["vazio"] } });
    expect(e.metaInscritos).toBe(50);
  });
});
