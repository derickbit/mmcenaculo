import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  // Trava de segurança: nunca rodar testes em um banco que não seja de testes.
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

// Quem está logado em cada teste. Que o exigirGestao de verdade barra a secretaria é testado em lib/auth.test.ts;
// aqui o foco é: TODA ação de grupos chama o exigirGestao antes de qualquer coisa, e faz o que diz quando ele passa.
type Quem = { sub: string; papel: string } | null;
const { login, revalidar } = vi.hoisted(() => ({ login: { atual: null as Quem }, revalidar: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  exigirGestao: async () => {
    if (!login.atual || !["ADMIN", "COORDENACAO"].includes(login.atual.papel)) throw new Error("Não autorizado");
    return { sub: login.atual.sub, nome: "x", papel: login.atual.papel };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidar }));

describe.skipIf(!urlTeste)("ações da tela de grupos (banco de testes)", () => {
  const sufixo = Date.now().toString(36);
  let prisma: PrismaClient;
  let acoes: typeof import("./actions");
  let grupoId: string;
  let membroId: string;
  let coordenadorId: string;
  let n = 0;
  const dados = () => ({ nome: `G${sufixo} Acao ${++n}`, dia: "Sexta-feira", horario: "19h", local: "Igreja" });
  const como = (papel: string) => {
    login.atual = { sub: "conta-de-teste", papel };
  };

  beforeEach(() => {
    login.atual = null;
    revalidar.mockClear();
  });

  beforeAll(async () => {
    // O lib/prisma lê DATABASE_URL ao ser importado, então apontamos para o banco de testes antes.
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    acoes = await import("./actions");

    grupoId = (await prisma.grupo.create({ data: { nome: `G${sufixo} Base` } })).id;
    membroId = (await prisma.membro.create({ data: { nome: `M${sufixo} Base` } })).id;
    coordenadorId = (await prisma.coordenadorGrupo.create({ data: { grupoId, membroId, ano: 2026 } })).id;
  });

  afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { nome: { startsWith: `G${sufixo}` } } });
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.$disconnect();
  });

  it("sem login ou como SECRETARIA, NENHUMA ação funciona e nada muda no banco", async () => {
    // Conta só o que é DESTE teste: outros arquivos de teste usam as mesmas tabelas ao mesmo tempo.
    const meusGrupos = () => prisma.grupo.count({ where: { nome: { startsWith: `G${sufixo}` } } });
    const gruposAntes = await meusGrupos();
    const coordsAntes = await prisma.coordenadorGrupo.count({ where: { grupoId } });
    const outro = await prisma.membro.create({ data: { nome: `M${sufixo} Outro` } });

    for (const quem of [null, { sub: "conta-de-teste", papel: "SECRETARIA" }] as Quem[]) {
      login.atual = quem;
      await expect(acoes.criar(dados())).rejects.toThrow("Não autorizado");
      await expect(acoes.editar(grupoId, dados())).rejects.toThrow("Não autorizado");
      await expect(acoes.alternarAtivo(grupoId, false)).rejects.toThrow("Não autorizado");
      await expect(acoes.excluir(grupoId)).rejects.toThrow("Não autorizado");
      await expect(acoes.adicionarCoord(grupoId, outro.id, 2026)).rejects.toThrow("Não autorizado");
      await expect(acoes.removerCoord(coordenadorId)).rejects.toThrow("Não autorizado");
      await expect(acoes.cadastrarIniciais()).rejects.toThrow("Não autorizado");
    }

    expect(await meusGrupos()).toBe(gruposAntes);
    expect(await prisma.coordenadorGrupo.count({ where: { grupoId } })).toBe(coordsAntes);
    const g = await prisma.grupo.findUniqueOrThrow({ where: { id: grupoId } });
    expect(g).toMatchObject({ nome: `G${sufixo} Base`, ativo: true });
    expect(revalidar).not.toHaveBeenCalled();
  });

  it("como COORDENACAO, faz o ciclo todo: criar, editar, desativar, coordenador, remover e excluir", async () => {
    como("COORDENACAO");
    const d = dados();
    const criado = await acoes.criar(d);
    expect(criado.ok).toBe(true);
    const g = await prisma.grupo.findFirstOrThrow({ where: { nome: d.nome } });

    const novoNome = `${d.nome} editado`;
    expect((await acoes.editar(g.id, { ...d, nome: novoNome })).ok).toBe(true);
    expect((await prisma.grupo.findUniqueOrThrow({ where: { id: g.id } })).nome).toBe(novoNome);

    expect((await acoes.alternarAtivo(g.id, false)).ok).toBe(true);
    expect((await prisma.grupo.findUniqueOrThrow({ where: { id: g.id } })).ativo).toBe(false);

    expect((await acoes.adicionarCoord(g.id, membroId, 2027)).ok).toBe(true);
    const c = await prisma.coordenadorGrupo.findFirstOrThrow({ where: { grupoId: g.id } });
    expect((await acoes.removerCoord(c.id)).ok).toBe(true);

    expect((await acoes.excluir(g.id)).ok).toBe(true);
    expect(await prisma.grupo.count({ where: { id: g.id } })).toBe(0);
  });

  it("como ADMIN também funciona, e o que foi recusado pela regra volta como mensagem (não lança)", async () => {
    como("ADMIN");
    const repetido = await acoes.criar({ nome: `G${sufixo} Base`, dia: "", horario: "", local: "" });
    expect(repetido.ok === false && repetido.mensagem).toMatch(/Já existe um grupo/);
    const semNome = await acoes.criar({ nome: "", dia: "", horario: "", local: "" });
    expect(semNome.ok).toBe(false);
  });

  it("cada ação que muda dados avisa o Next para atualizar as telas de grupos e de frequência", async () => {
    como("COORDENACAO");
    await acoes.criar(dados());
    const caminhos = revalidar.mock.calls.map((c) => c[0]);
    expect(caminhos).toContain("/painelmmc/grupos");
    expect(caminhos).toContain("/painelmmc/frequencia"); // a chamada e o cadastro de membros usam os grupos
  });
});
