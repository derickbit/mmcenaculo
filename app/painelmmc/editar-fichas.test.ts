import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  // Trava de segurança: nunca rodar testes em um banco que não seja de testes.
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

// Quem está logado em cada teste. Que os exigirSessao e exigirGestao de verdade fazem o que dizem é testado em lib/auth.test.ts;
// aqui o foco é: cada ação CHAMA a exigência certa antes de qualquer coisa, e só faz o que diz quando ela passa.
//   editar ficha ......... os três cargos (basta estar logado)
//   notas e excluir ...... só ADMIN e COORDENACAO (a secretaria é barrada)
type Quem = { sub: string; papel: string } | null;
const { login } = vi.hoisted(() => ({ login: { atual: null as Quem } }));
vi.mock("@/lib/auth", () => ({
  exigirSessao: async () => {
    if (!login.atual) throw new Error("Não autorizado");
    return { sub: login.atual.sub, nome: "x", papel: login.atual.papel };
  },
  exigirGestao: async () => {
    if (!login.atual || !["ADMIN", "COORDENACAO"].includes(login.atual.papel)) throw new Error("Não autorizado");
    return { sub: login.atual.sub, nome: "x", papel: login.atual.papel };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe.skipIf(!urlTeste)("permissões e edição de fichas (banco de testes)", () => {
  const sufixo = Date.now().toString(36);
  let prisma: PrismaClient;
  let acoes: typeof import("./actions");
  let contaId: string;
  let eventoId: string;
  let eventoKidsId: string;
  let inscricaoId: string;
  let kidsId: string;

  const como = (papel: string) => {
    login.atual = { sub: contaId, papel };
  };
  const texto = (t: string) => {
    const f = new FormData();
    f.set("texto", t);
    return f;
  };
  const entrada = (mudar: Record<string, unknown> = {}) => ({
    nomeCompleto: "Pessoa de Teste",
    email: `pessoa.${sufixo}@teste.com`,
    telefone: "(53) 99999-9999",
    cidade: "Pelotas",
    dataNascimento: "1990-01-01",
    ...mudar,
  });
  const entradaKids = (mudar: Record<string, unknown> = {}) => ({
    criancaNome: "Pedro",
    criancaNascimento: "2017-03-10",
    saudeComEquipe: false,
    saudeObservacao: "",
    responsavelNome: "Ana Souza",
    responsavelTelefone: "(53) 98888-7777",
    responsavelEmail: `pedro.${sufixo}@teste.com`, // o mesmo que novaKids("Pedro") grava
    parentesco: "MAE",
    ...mudar,
  });
  const novaKids = (nome: string) =>
    prisma.inscricaoKids.create({
      data: {
        eventoId: eventoKidsId, criancaNome: nome, criancaNascimento: new Date("2017-03-10T00:00:00Z"), responsavelNome: "Ana Souza",
        responsavelTelefone: "(53) 98888-7777", responsavelEmail: `${nome.toLowerCase()}.${sufixo}@teste.com`, parentesco: "MAE", consentimentoEm: new Date(),
      },
    });

  beforeEach(() => {
    login.atual = null;
  });

  beforeAll(async () => {
    // O lib/prisma lê DATABASE_URL ao ser importado, então apontamos para o banco de testes antes.
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    acoes = await import("./actions");

    contaId = (await prisma.usuario.create({ data: { nome: `edita-${sufixo}`, senha: "x" } })).id;
    eventoId = (await prisma.evento.create({ data: { nome: `Edita ${sufixo}`, tipo: "CENACULO", dataInicio: new Date("2027-05-30T12:00:00Z") } })).id;
    eventoKidsId = (await prisma.evento.create({ data: { nome: `Edita Kids ${sufixo}`, tipo: "KIDS", dataInicio: new Date("2027-05-30T12:00:00Z") } })).id;

    inscricaoId = (
      await prisma.inscricao.create({
        data: { eventoId, nomeCompleto: "Pessoa de Teste", email: `pessoa.${sufixo}@teste.com`, telefone: "(53) 99999-9999", cidade: "Pelotas", dataNascimento: new Date("1990-01-01T00:00:00Z") },
      })
    ).id;
    kidsId = (await novaKids("Pedro")).id;
  });

  afterAll(async () => {
    await prisma.evento.deleteMany({ where: { id: { in: [eventoId, eventoKidsId] } } });
    await prisma.usuario.delete({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  describe("editar ficha: os três cargos", () => {
    it("sem login, nenhuma das duas ações funciona e nada muda no banco", async () => {
      login.atual = null;
      await expect(acoes.editarInscricao(inscricaoId, entrada({ cidade: "Hackeada" }))).rejects.toThrow("Não autorizado");
      await expect(acoes.editarInscricaoKids(kidsId, entradaKids({ criancaNome: "Hackeada" }))).rejects.toThrow("Não autorizado");
      expect((await prisma.inscricao.findUniqueOrThrow({ where: { id: inscricaoId } })).cidade).toBe("Pelotas");
      expect((await prisma.inscricaoKids.findUniqueOrThrow({ where: { id: kidsId } })).criancaNome).toBe("Pedro");
      expect(await prisma.observacao.count({ where: { OR: [{ inscricaoId }, { inscricaoKidsId: kidsId }] } })).toBe(0);
    });

    it("SECRETARIA edita a ficha de adulto, e a nota automática fica no nome dela", async () => {
      como("SECRETARIA");
      const r = await acoes.editarInscricao(inscricaoId, entrada({ cidade: "Capão do Leão" }));
      expect(r).toEqual({ ok: true, alterados: ["Cidade"] });
      expect((await prisma.inscricao.findUniqueOrThrow({ where: { id: inscricaoId } })).cidade).toBe("Capão do Leão");

      const [nota] = await prisma.observacao.findMany({ where: { inscricaoId } });
      expect(nota.usuarioId).toBe(contaId);
      expect(nota.texto).toBe("Ficha editada: Cidade.");
    });

    it("COORDENACAO e ADMIN também editam; SECRETARIA e ADMIN editam a ficha Kids", async () => {
      como("COORDENACAO");
      expect((await acoes.editarInscricao(inscricaoId, entrada({ cidade: "Jaguarão" }))).ok).toBe(true);
      como("ADMIN");
      expect((await acoes.editarInscricao(inscricaoId, entrada({ cidade: "Pelotas" }))).ok).toBe(true);

      como("SECRETARIA");
      expect(await acoes.editarInscricaoKids(kidsId, entradaKids({ parentesco: "AVO" }))).toEqual({ ok: true, alterados: ["Parentesco"] });
      como("ADMIN");
      expect((await acoes.editarInscricaoKids(kidsId, entradaKids({ parentesco: "MAE" }))).ok).toBe(true);
    });

    it("dado inválido volta como erro de campo (não lança), para a tela mostrar ao lado do campo", async () => {
      como("SECRETARIA");
      const r = await acoes.editarInscricao(inscricaoId, entrada({ telefone: "1" }));
      expect(r.ok === false && r.erros.telefone).toMatch(/Telefone inválido/);
    });
  });

  describe("notas e exclusão: só ADMIN e COORDENACAO", () => {
    it("a SECRETARIA é barrada em todas, e nada muda no banco", async () => {
      como("SECRETARIA");
      const notasAntes = await prisma.observacao.count({ where: { OR: [{ inscricaoId }, { inscricaoKidsId: kidsId }] } });
      const dados = new FormData();
      dados.set("id", kidsId);

      await expect(acoes.adicionarNota(inscricaoId, texto("nota da secretaria"))).rejects.toThrow("Não autorizado");
      await expect(acoes.adicionarNotaKids(kidsId, texto("nota da secretaria"))).rejects.toThrow("Não autorizado");
      await expect(acoes.excluirInscricaoKids(dados)).rejects.toThrow("Não autorizado");

      expect(await prisma.observacao.count({ where: { OR: [{ inscricaoId }, { inscricaoKidsId: kidsId }] } })).toBe(notasAntes);
      expect(await prisma.inscricaoKids.count({ where: { id: kidsId } })).toBe(1);
    });

    it("sem login, também são barradas", async () => {
      login.atual = null;
      await expect(acoes.adicionarNota(inscricaoId, texto("sem login"))).rejects.toThrow("Não autorizado");
      await expect(acoes.adicionarNotaKids(kidsId, texto("sem login"))).rejects.toThrow("Não autorizado");
    });

    it("COORDENACAO e ADMIN escrevem notas e excluem a ficha Kids", async () => {
      como("COORDENACAO");
      await acoes.adicionarNota(inscricaoId, texto("nota da coordenação"));
      como("ADMIN");
      await acoes.adicionarNotaKids(kidsId, texto("nota do admin"));
      expect(await prisma.observacao.count({ where: { inscricaoId, texto: "nota da coordenação" } })).toBe(1);
      expect(await prisma.observacao.count({ where: { inscricaoKidsId: kidsId, texto: "nota do admin" } })).toBe(1);

      const outra = await novaKids("Davi");
      const dados = new FormData();
      dados.set("id", outra.id);
      como("COORDENACAO");
      await acoes.excluirInscricaoKids(dados);
      expect(await prisma.inscricaoKids.count({ where: { id: outra.id } })).toBe(0);
    });
  });
});
