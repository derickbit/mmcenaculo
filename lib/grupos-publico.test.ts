import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { GRUPOS_INICIAIS } from "./grupos-regras";
import { coordenadorPublico, linkWhatsapp, montarGruposPublicos, primeiroNome, type GrupoDoBanco } from "./grupos-publico";

const grupo = (nome: string, extra: Partial<GrupoDoBanco> = {}): GrupoDoBanco => ({
  id: `id-${nome}`, nome, descricao: null, restrito: false, dia: null, horario: null, local: null, imagem: null, coordenadores: [], ...extra,
});

describe("coordenação na página pública", () => {
  it("só o primeiro nome (o sobrenome do membro não sai dali)", () => {
    expect(primeiroNome("Daiane de Carvalho Madruga")).toBe("Daiane");
    expect(primeiroNome("  Silvinha ")).toBe("Silvinha");
    expect(primeiroNome("")).toBe("");
  });

  it("o link do WhatsApp vem do telefone (DDD + número, com o 55 na frente); telefone inválido ou ausente não gera link", () => {
    expect(linkWhatsapp("(53) 99999-8888")).toBe("https://wa.me/5553999998888");
    expect(linkWhatsapp("5553999998888")).toBe("https://wa.me/5553999998888"); // já com o 55
    expect(linkWhatsapp("(53) 3333-4444")).toBe("https://wa.me/555333334444"); // fixo também
    expect(linkWhatsapp("9999")).toBeNull();
    expect(linkWhatsapp(null)).toBeNull();
    expect(linkWhatsapp("")).toBeNull();
  });

  it("o contato sai do cadastro do membro; o que falta fica nulo", () => {
    expect(coordenadorPublico({ nome: "Daiane de Carvalho Madruga", telefone: "(53) 99999-8888", email: "d@x.com" })).toEqual({
      nome: "Daiane", telefone: "(53) 99999-8888", whatsapp: "https://wa.me/5553999998888", email: "d@x.com",
    });
    expect(coordenadorPublico({ nome: "Silvinha" })).toEqual({ nome: "Silvinha", telefone: null, whatsapp: null, email: null });
  });
});

describe("montagem da lista da página", () => {
  it("sem nenhum grupo no banco, mostra os 6 de fábrica (a página nunca fica vazia), sem coordenação", () => {
    const lista = montarGruposPublicos([]);
    expect(lista.map((g) => g.nome)).toEqual(GRUPOS_INICIAIS.map((g) => g.nome));
    expect(lista.every((g) => g.coordenadores.length === 0 && g.descricao && g.imagem)).toBe(true);
    expect(lista.find((g) => g.nome === "Salve Maria")).toMatchObject({ restrito: true, dia: "Quarta-feira", horario: "19h30" });
  });

  it("com grupos no banco, mostra os do banco (nada dos de fábrica) com os dados deles", () => {
    const lista = montarGruposPublicos([grupo("Grupo Novo", { descricao: "Texto", dia: "Domingo", horario: "10h", local: "Salão", restrito: true })]);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nome: "Grupo Novo", descricao: "Texto", dia: "Domingo", horario: "10h", local: "Salão", restrito: true, coordenadores: [] });
  });

  it("ordem: os de fábrica na ordem de sempre (mesmo com outro acento/caixa), depois os outros por nome", () => {
    const nomes = montarGruposPublicos([grupo("Zeta"), grupo("gabaon"), grupo("Alfa"), grupo("SÃO GABRIEL"), grupo("Salve Maria")]).map((g) => g.nome);
    expect(nomes).toEqual(["Salve Maria", "SÃO GABRIEL", "gabaon", "Alfa", "Zeta"]);
  });

  it("coordenação: primeiros nomes com o contato, em ordem alfabética", () => {
    const [g] = montarGruposPublicos([
      grupo("Gabaon", { coordenadores: [{ membro: { nome: "Silvinha Costa", telefone: "(53) 98124-1617" } }, { membro: { nome: "Ana Virginia Giordani Bordin", telefone: "(53) 98133-3388", email: "ana@x.com" } }] }),
    ]);
    expect(g.coordenadores).toEqual([
      { nome: "Ana", telefone: "(53) 98133-3388", whatsapp: "https://wa.me/5553981333388", email: "ana@x.com" },
      { nome: "Silvinha", telefone: "(53) 98124-1617", whatsapp: "https://wa.me/5553981241617", email: null },
    ]);
  });
});

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;
if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("grupos da página pública, com o banco de testes", () => {
  const sufixo = `gp${Date.now().toString(36)}`;
  let prisma: PrismaClient;
  let publico: typeof import("./grupos-publico");
  const ANO = new Date().getFullYear();

  beforeAll(async () => {
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    publico = await import("./grupos-publico");
  });

  afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { nome: { startsWith: `G${sufixo}` } } });
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.$disconnect();
  });

  it("lê do banco: só grupos ativos, com descrição, restrito, imagem e a coordenação do ANO ATUAL (primeiro nome)", async () => {
    const ativo = await prisma.grupo.create({ data: { nome: `G${sufixo} Ativo`, dia: "Sexta-feira", horario: "12h", local: "Santuário", descricao: "Adoração", restrito: true, imagem: "/images/cardGabaon.jpg" } });
    await prisma.grupo.create({ data: { nome: `G${sufixo} Desativado`, ativo: false } });
    const atual = await prisma.membro.create({ data: { nome: `M${sufixo} Atual Sobrenome`, telefone: "(53) 99999-8888", email: "atual@x.com" } });
    const velho = await prisma.membro.create({ data: { nome: `M${sufixo} Velho Sobrenome` } });
    await prisma.coordenadorGrupo.createMany({ data: [{ grupoId: ativo.id, membroId: atual.id, ano: ANO }, { grupoId: ativo.id, membroId: velho.id, ano: ANO - 1 }] });

    const lista = await publico.listarGruposPublicos();
    const nossa = lista.find((g) => g.nome === `G${sufixo} Ativo`)!;
    expect(nossa).toMatchObject({ descricao: "Adoração", restrito: true, dia: "Sexta-feira", horario: "12h", local: "Santuário", imagem: "/images/cardGabaon.jpg" });
    expect(nossa.coordenadores).toEqual([{ nome: `M${sufixo}`, telefone: "(53) 99999-8888", whatsapp: "https://wa.me/5553999998888", email: "atual@x.com" }]); // só a do ano atual, pelo primeiro nome
    expect(lista.some((g) => g.nome === `G${sufixo} Desativado`)).toBe(false);
  });

  it("mudar o grupo no banco muda o que a página mostra (uma fonte só)", async () => {
    const g = await prisma.grupo.create({ data: { nome: `G${sufixo} Muda`, horario: "19h" } });
    expect((await publico.listarGruposPublicos()).find((x) => x.nome === `G${sufixo} Muda`)?.horario).toBe("19h");
    await prisma.grupo.update({ where: { id: g.id }, data: { horario: "20h30" } });
    expect((await publico.listarGruposPublicos()).find((x) => x.nome === `G${sufixo} Muda`)?.horario).toBe("20h30");
    await prisma.grupo.update({ where: { id: g.id }, data: { ativo: false } });
    expect((await publico.listarGruposPublicos()).some((x) => x.nome === `G${sufixo} Muda`)).toBe(false);
  });
});
