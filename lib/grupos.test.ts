import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { GRUPOS_INICIAIS, chaveDoNome } from "./grupos-regras";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  // Trava de segurança: nunca rodar testes em um banco que não seja de testes.
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("grupos pós-cenáculo e coordenadores (banco de testes)", () => {
  const sufixo = Date.now().toString(36);
  let prisma: PrismaClient;
  let grupos: typeof import("./grupos");
  let n = 0;
  const nomeGrupo = () => `G${sufixo} Grupo ${++n}`;

  const novoGrupo = async (extra: { nome?: string; ativo?: boolean } = {}) =>
    prisma.grupo.create({ data: { nome: extra.nome ?? nomeGrupo(), ativo: extra.ativo ?? true } });
  const novoMembro = (nome: string) => prisma.membro.create({ data: { nome: `M${sufixo} ${nome}` } });

  beforeAll(async () => {
    // O lib/prisma lê DATABASE_URL ao ser importado, então apontamos para o banco de testes antes.
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    grupos = await import("./grupos");
  });

  afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { nome: { startsWith: `G${sufixo}` } } });
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.$disconnect();
  });

  describe("criar", () => {
    it("cadastra o grupo com dia, horário e local, e devolve o id", async () => {
      const nome = nomeGrupo();
      const r = await grupos.criarGrupo({ nome: `  ${nome}  `, dia: "Quarta-feira", horario: "19h30", local: "Casa da Zilda" });
      expect(r.ok).toBe(true);
      const g = await prisma.grupo.findUniqueOrThrow({ where: { id: r.ok ? r.id! : "" } });
      expect(g).toMatchObject({ nome, dia: "Quarta-feira", horario: "19h30", local: "Casa da Zilda", ativo: true });
    });

    it("recusa nome repetido, sem diferenciar maiúsculas, acentos nem espaços", async () => {
      const base = `G${sufixo} São Gabriel ${++n}`;
      await grupos.criarGrupo({ nome: base });
      for (const parecido of [base.toLowerCase(), base.replace("ã", "a"), `  ${base.toUpperCase().replace("Ã", "A")}  `, base.replace("São ", "São  ")]) {
        const r = await grupos.criarGrupo({ nome: parecido });
        expect(r.ok, parecido).toBe(false);
      }
      expect(await prisma.grupo.count({ where: { nome: { contains: `São Gabriel ${n}`, mode: "insensitive" } } })).toBe(1);
    });

    it("dado inválido volta com a mensagem e não grava nada", async () => {
      // (conta só o nome usado aqui: outros arquivos de teste mexem na mesma tabela ao mesmo tempo)
      const nome = `G${sufixo} ${"x".repeat(80)}`; // maior que o limite de 60 caracteres
      const r = await grupos.criarGrupo({ nome });
      expect(r.ok).toBe(false);
      expect(await prisma.grupo.count({ where: { nome } })).toBe(0);
      expect((await grupos.criarGrupo({ nome: `G${sufixo} dia inválido`, dia: "Feriado" })).ok).toBe(false);
      expect(await prisma.grupo.count({ where: { nome: `G${sufixo} dia inválido` } })).toBe(0);
    });

    it("dois cliques ao mesmo tempo criam no máximo um grupo", async () => {
      const nome = nomeGrupo();
      const respostas = await Promise.all([grupos.criarGrupo({ nome }), grupos.criarGrupo({ nome }), grupos.criarGrupo({ nome })]);
      expect(respostas.filter((r) => r.ok)).toHaveLength(1);
      expect(await prisma.grupo.count({ where: { nome } })).toBe(1);
    });
  });

  describe("editar, ativar e excluir", () => {
    it("muda nome, dia, horário e local; mudar só as maiúsculas do próprio nome é permitido", async () => {
      const g = await novoGrupo({ nome: `G${sufixo} Gabaon ${++n}` });
      expect((await grupos.editarGrupo(g.id, { nome: g.nome.toUpperCase(), dia: "Sexta-feira", horario: "12h", local: "Santuário" })).ok).toBe(true);
      const depois = await prisma.grupo.findUniqueOrThrow({ where: { id: g.id } });
      expect(depois).toMatchObject({ nome: g.nome.toUpperCase(), dia: "Sexta-feira", horario: "12h", local: "Santuário" });
    });

    it("recusa o nome de OUTRO grupo e nome inválido, sem alterar nada", async () => {
      const a = await novoGrupo();
      const b = await novoGrupo();
      const r = await grupos.editarGrupo(b.id, { nome: a.nome.toLowerCase() });
      expect(r.ok === false && r.mensagem).toMatch(/Já existe um grupo/);
      expect((await grupos.editarGrupo(b.id, { nome: "" })).ok).toBe(false);
      expect((await prisma.grupo.findUniqueOrThrow({ where: { id: b.id } })).nome).toBe(b.nome);
    });

    it("grupo que não existe (ou foi excluído com a tela aberta) volta com aviso", async () => {
      const inexistente = "00000000-0000-0000-0000-000000000000";
      for (const r of [await grupos.editarGrupo(inexistente, { nome: "Qualquer" }), await grupos.definirAtivo(inexistente, false), await grupos.excluirGrupo(inexistente)]) {
        expect(r.ok === false && r.mensagem).toMatch(/não encontrado/i);
      }
    });

    it("desativar e reativar mantêm membros e coordenadores", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Ativa");
      await prisma.membroGrupo.create({ data: { membroId: m.id, grupoId: g.id } });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });

      expect((await grupos.definirAtivo(g.id, false)).ok).toBe(true);
      expect((await prisma.grupo.findUniqueOrThrow({ where: { id: g.id } })).ativo).toBe(false);
      expect(await prisma.membroGrupo.count({ where: { grupoId: g.id } })).toBe(1);
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id } })).toBe(1);

      expect((await grupos.definirAtivo(g.id, true)).ok).toBe(true);
      expect((await prisma.grupo.findUniqueOrThrow({ where: { id: g.id } })).ativo).toBe(true);
    });

    it("excluir apaga o grupo e as ligações, mas NÃO as pessoas nem as presenças delas", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Fica");
      await prisma.membroGrupo.create({ data: { membroId: m.id, grupoId: g.id } });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2025 });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });
      const atividade = await prisma.atividade.create({ data: { nome: `Missa ${sufixo} ${n}`, data: new Date() } });
      await prisma.presenca.create({ data: { membroId: m.id, atividadeId: atividade.id } });

      expect((await grupos.excluirGrupo(g.id)).ok).toBe(true);

      expect(await prisma.grupo.count({ where: { id: g.id } })).toBe(0);
      expect(await prisma.membroGrupo.count({ where: { grupoId: g.id } })).toBe(0);
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id } })).toBe(0);
      expect(await prisma.membro.count({ where: { id: m.id } })).toBe(1);
      expect(await prisma.presenca.count({ where: { membroId: m.id } })).toBe(1);
      await prisma.atividade.delete({ where: { id: atividade.id } });
    });
  });

  describe("coordenadores por ano", () => {
    it("adiciona e remove; o mesmo membro pode coordenar em outro ano e em outro grupo", async () => {
      const g1 = await novoGrupo();
      const g2 = await novoGrupo();
      const m = await novoMembro("Coord");

      expect((await grupos.adicionarCoordenador({ grupoId: g1.id, membroId: m.id, ano: 2026 })).ok).toBe(true);
      expect((await grupos.adicionarCoordenador({ grupoId: g1.id, membroId: m.id, ano: 2027 })).ok).toBe(true);
      expect((await grupos.adicionarCoordenador({ grupoId: g2.id, membroId: m.id, ano: 2026 })).ok).toBe(true);
      expect(await prisma.coordenadorGrupo.count({ where: { membroId: m.id } })).toBe(3);

      const c = await prisma.coordenadorGrupo.findFirstOrThrow({ where: { membroId: m.id, grupoId: g1.id, ano: 2026 } });
      expect((await grupos.removerCoordenador(c.id)).ok).toBe(true);
      expect(await prisma.coordenadorGrupo.count({ where: { membroId: m.id } })).toBe(2);
    });

    it("o mesmo membro duas vezes no mesmo grupo e ano é recusado, dizendo quem e quando", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Repetida");
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });
      const r = await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });
      expect(r.ok === false && r.mensagem).toContain("Repetida");
      expect(r.ok === false && r.mensagem).toContain("2026");
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id } })).toBe(1);
    });

    it("um grupo pode ter vários coordenadores no mesmo ano", async () => {
      const g = await novoGrupo();
      for (const nome of ["Um", "Dois", "Três"]) {
        const m = await novoMembro(nome);
        expect((await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 })).ok).toBe(true);
      }
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id, ano: 2026 } })).toBe(3);
    });

    it("ano inválido, grupo ou membro que não existem: recusa e não grava nada", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Inválido");
      const inexistente = "00000000-0000-0000-0000-000000000000";
      expect((await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 1999 })).ok).toBe(false);
      expect((await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: "abc" })).ok).toBe(false);
      expect((await grupos.adicionarCoordenador({ grupoId: inexistente, membroId: m.id, ano: 2026 })).ok).toBe(false);
      expect((await grupos.adicionarCoordenador({ grupoId: g.id, membroId: inexistente, ano: 2026 })).ok).toBe(false);
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id } })).toBe(0);
    });

    it("remover duas vezes avisa que já foi removido", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Duas");
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });
      const c = await prisma.coordenadorGrupo.findFirstOrThrow({ where: { grupoId: g.id } });
      expect((await grupos.removerCoordenador(c.id)).ok).toBe(true);
      expect((await grupos.removerCoordenador(c.id)).ok).toBe(false);
    });

    it("excluir o MEMBRO tira ele da coordenação (nada fica apontando para uma pessoa que não existe)", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Sai");
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2026 });
      await prisma.membro.delete({ where: { id: m.id } });
      expect(await prisma.coordenadorGrupo.count({ where: { grupoId: g.id } })).toBe(0);
      expect(await prisma.grupo.count({ where: { id: g.id } })).toBe(1);
    });
  });

  describe("listas da tela", () => {
    it("listarGrupos traz os coordenadores só do ano pedido, em ordem alfabética, e o total de membros", async () => {
      const g = await novoGrupo({ nome: `G${sufixo} Lista ${++n}` });
      const [bia, ana, caio] = [await novoMembro("Bia"), await novoMembro("Ana"), await novoMembro("Caio")];
      await prisma.membroGrupo.createMany({ data: [bia, ana, caio].map((m) => ({ membroId: m.id, grupoId: g.id })) });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: bia.id, ano: 2026 });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: ana.id, ano: 2026 });
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: caio.id, ano: 2025 });

      const linha = (await grupos.listarGrupos(2026)).find((l) => l.id === g.id)!;
      expect(linha.totalMembros).toBe(3);
      expect(linha.coordenadores.map((c) => c.nome)).toEqual([`M${sufixo} Ana`, `M${sufixo} Bia`]); // Caio é de 2025
      expect((await grupos.listarGrupos(2025)).find((l) => l.id === g.id)!.coordenadores.map((c) => c.nome)).toEqual([`M${sufixo} Caio`]);
      expect((await grupos.listarGrupos(2030)).find((l) => l.id === g.id)!.coordenadores).toEqual([]);
    });

    it("listarGrupos inclui os desativados (a tela mostra com o aviso)", async () => {
      const g = await novoGrupo({ ativo: false });
      expect((await grupos.listarGrupos(2026)).some((l) => l.id === g.id && !l.ativo)).toBe(true);
    });

    it("anosDisponiveis mistura os anos com coordenadores, o atual e o próximo, do mais novo para o mais antigo, sem repetir", async () => {
      const g = await novoGrupo();
      const m = await novoMembro("Anos");
      await grupos.adicionarCoordenador({ grupoId: g.id, membroId: m.id, ano: 2019 });
      const anos = await grupos.anosDisponiveis(new Date("2026-07-15T12:00:00Z"));
      expect(anos).toEqual(expect.arrayContaining([2019, 2026, 2027]));
      expect(anos).toEqual([...new Set(anos)].sort((a, b) => b - a));
    });

    it("listarMembrosParaCoordenar traz todos, em ordem alfabética, só com id e nome", async () => {
      await novoMembro("Zeca");
      await novoMembro("Abel");
      const lista = (await grupos.listarMembrosParaCoordenar()).filter((m) => m.nome.startsWith(`M${sufixo}`));
      expect(lista.map((m) => m.nome)).toEqual([...lista.map((m) => m.nome)].sort((a, b) => a.localeCompare(b)));
      expect(Object.keys(lista[0]).sort()).toEqual(["id", "nome"]);
    });
  });

  describe("grupos da página Sobre", () => {
    // Limpa só os nomes do documento (e variações de acento/caixa) para o teste ser repetível; é o banco de testes.
    const limpar = async () => {
      const chaves = new Set(GRUPOS_INICIAIS.map((g) => chaveDoNome(g.nome)));
      const todos = await prisma.grupo.findMany();
      await prisma.grupo.deleteMany({ where: { id: { in: todos.filter((g) => chaves.has(chaveDoNome(g.nome))).map((g) => g.id) } } });
    };
    const doDocumento = async () => {
      const chaves = new Set(GRUPOS_INICIAIS.map((g) => chaveDoNome(g.nome)));
      return (await prisma.grupo.findMany()).filter((g) => chaves.has(chaveDoNome(g.nome)));
    };

    it("cadastra os 6, com dia, horário e local; repetir não duplica nem altera nada", async () => {
      await limpar();
      expect(await grupos.cadastrarGruposIniciais()).toEqual({ criados: 6, completados: 0 });
      const salve = (await doDocumento()).find((g) => g.nome === "Salve Maria")!;
      expect(salve).toMatchObject({ dia: "Quarta-feira", horario: "19h30", local: "Igreja Nossa Senhora de Fátima (R. Frederico Trebbi, 68)", ativo: true });

      expect(await grupos.cadastrarGruposIniciais()).toEqual({ criados: 0, completados: 0 });
      expect(await doDocumento()).toHaveLength(6);
      await limpar();
    });

    it("um grupo que já existe (mesmo com outro acento ou caixa) não é duplicado; só completa o que estava vazio, sem sobrescrever", async () => {
      await limpar();
      const existente = await prisma.grupo.create({ data: { nome: "sao gabriel", local: "Salão da paróquia" } }); // sem dia nem horário
      expect(await grupos.cadastrarGruposIniciais()).toEqual({ criados: 5, completados: 1 });

      const doGrupo = (await doDocumento()).filter((g) => chaveDoNome(g.nome) === "sao gabriel");
      expect(doGrupo).toHaveLength(1);
      expect(doGrupo[0]).toMatchObject({ id: existente.id, nome: "sao gabriel", dia: "Sexta-feira", horario: "19h30", local: "Salão da paróquia" });
      await limpar();
    });

    it("não mexe nos membros que já estavam no grupo", async () => {
      await limpar();
      const existente = await prisma.grupo.create({ data: { nome: "Gabaon" } });
      const m = await novoMembro("Antigo");
      await prisma.membroGrupo.create({ data: { membroId: m.id, grupoId: existente.id } });
      await grupos.cadastrarGruposIniciais();
      expect(await prisma.membroGrupo.count({ where: { membroId: m.id, grupoId: existente.id } })).toBe(1);
      await limpar();
    });
  });
});
