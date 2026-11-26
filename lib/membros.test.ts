import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("membros: cadastro e edição (banco de testes)", () => {
  const sufixo = `mb${Date.now().toString(36)}`;
  let prisma: PrismaClient;
  let membros: typeof import("./membros");
  let n = 0;
  const nome = (base = "Pessoa") => `M${sufixo} ${base} ${++n}`;
  const novoGrupo = (ativo = true) => prisma.grupo.create({ data: { nome: `G${sufixo} ${++n}`, ativo } });
  const doBanco = (id: string) => prisma.membro.findUniqueOrThrow({ where: { id }, include: { grupos: true } });

  beforeAll(async () => {
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    membros = await import("./membros");
  });

  afterAll(async () => {
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.grupo.deleteMany({ where: { nome: { startsWith: `G${sufixo}` } } });
    await prisma.$disconnect();
  });

  describe("criar", () => {
    it("grava todos os dados e liga os grupos", async () => {
      const [g1, g2] = [await novoGrupo(), await novoGrupo()];
      const r = await membros.criarMembro(
        { nome: nome("Completo"), telefone: "53999998888", email: "Ana@X.com", cidade: "Pelotas", dataNascimento: "1990-05-20", instagram: "@ana", cenaculoFeito: "83" },
        [g1.id, g2.id, g1.id]
      );
      expect(r.ok).toBe(true);
      const m = await doBanco(r.ok ? r.id : "");
      expect(m).toMatchObject({ telefone: "(53) 99999-8888", email: "ana@x.com", cidade: "Pelotas", instagram: "ana", cenaculoFeito: 83 });
      expect(m.dataNascimento?.toISOString()).toBe("1990-05-20T00:00:00.000Z");
      expect(m.grupos.map((g) => g.grupoId).sort()).toEqual([g1.id, g2.id].sort());
    });

    it("só com o nome e um grupo já basta", async () => {
      const g = await novoGrupo();
      const r = await membros.criarMembro({ nome: nome() }, [g.id]);
      expect(r.ok).toBe(true);
    });

    it("recusa dado inválido, sem grupo, grupo inexistente ou desativado — sem gravar nada", async () => {
      const g = await novoGrupo();
      const inativo = await novoGrupo(false);
      const n1 = nome("Recusado");
      const antes = await prisma.membro.count({ where: { nome: { startsWith: `M${sufixo}` } } });

      const invalido = await membros.criarMembro({ nome: n1, email: "x" }, [g.id]);
      expect(invalido).toMatchObject({ ok: false, erros: { email: expect.any(String) } });
      expect(await membros.criarMembro({ nome: n1 }, [])).toMatchObject({ ok: false, mensagem: expect.stringMatching(/pelo menos um grupo/) });
      expect(await membros.criarMembro({ nome: n1 }, ["nao-existe"])).toMatchObject({ ok: false });
      expect(await membros.criarMembro({ nome: n1 }, [inativo.id])).toMatchObject({ ok: false });
      expect(await prisma.membro.count({ where: { nome: { startsWith: `M${sufixo}` } } })).toBe(antes);
    });

    it("recusa nome repetido ou parecido (acento, caixa, espaços)", async () => {
      const g = await novoGrupo();
      const base = `M${sufixo} José Çá ${++n}`;
      expect((await membros.criarMembro({ nome: base }, [g.id])).ok).toBe(true);
      for (const parecido of [base.toUpperCase(), base.replace("é", "e").replace("Ç", "C"), `  ${base}  `]) {
        const r = await membros.criarMembro({ nome: parecido }, [g.id]);
        expect(r.ok, parecido).toBe(false);
      }
    });
  });

  describe("editar", () => {
    it("muda os dados e troca os grupos (sai um, entra outro, um continua)", async () => {
      const [a, b, c] = [await novoGrupo(), await novoGrupo(), await novoGrupo()];
      const criado = await membros.criarMembro({ nome: nome("Edita") }, [a.id, b.id]);
      const id = criado.ok ? criado.id : "";

      const r = await membros.editarMembro(id, { nome: nome("Editado"), telefone: "5333334444", cidade: "Canguçu", cenaculoFeito: "12" }, [b.id, c.id]);
      expect(r.ok).toBe(true);
      const m = await doBanco(id);
      expect(m).toMatchObject({ telefone: "(53) 3333-4444", cidade: "Canguçu", cenaculoFeito: 12, email: null });
      expect(m.grupos.map((g) => g.grupoId).sort()).toEqual([b.id, c.id].sort());
    });

    it("campo apagado na tela fica vazio no banco", async () => {
      const g = await novoGrupo();
      const base = nome("Apaga");
      const criado = await membros.criarMembro({ nome: base, email: "a@b.com", cidade: "X", cenaculoFeito: "5" }, [g.id]);
      const id = criado.ok ? criado.id : "";
      await membros.editarMembro(id, { nome: base, email: "", cidade: "", cenaculoFeito: "" }, [g.id]);
      expect(await doBanco(id)).toMatchObject({ email: null, cidade: null, cenaculoFeito: null });
    });

    it("não perde presenças nem coordenações ao trocar os grupos", async () => {
      const [a, b] = [await novoGrupo(), await novoGrupo()];
      const criado = await membros.criarMembro({ nome: nome("Historia") }, [a.id]);
      const id = criado.ok ? criado.id : "";
      const atividade = await prisma.atividade.create({ data: { nome: `A${sufixo}`, data: new Date() } });
      await prisma.presenca.create({ data: { membroId: id, atividadeId: atividade.id } });
      await prisma.coordenadorGrupo.create({ data: { membroId: id, grupoId: a.id, ano: 2026 } });

      await membros.editarMembro(id, { nome: (await doBanco(id)).nome }, [b.id]); // saiu do grupo A

      expect(await prisma.presenca.count({ where: { membroId: id } })).toBe(1);
      expect(await prisma.coordenadorGrupo.count({ where: { membroId: id } })).toBe(1);
      await prisma.atividade.delete({ where: { id: atividade.id } });
    });

    it("mantém um grupo já desativado em que a pessoa estava, mas não deixa entrar em outro desativado", async () => {
      const antigo = await novoGrupo();
      const criado = await membros.criarMembro({ nome: nome("Antiga") }, [antigo.id]);
      const id = criado.ok ? criado.id : "";
      await prisma.grupo.update({ where: { id: antigo.id }, data: { ativo: false } });
      const outroInativo = await novoGrupo(false);
      const base = (await doBanco(id)).nome;

      expect((await membros.editarMembro(id, { nome: base, cidade: "Nova" }, [antigo.id])).ok).toBe(true);
      expect((await membros.editarMembro(id, { nome: base }, [antigo.id, outroInativo.id])).ok).toBe(false);
      expect((await doBanco(id)).grupos.map((g) => g.grupoId)).toEqual([antigo.id]);
    });

    it("um membro antigo pode ficar sem grupo", async () => {
      const g = await novoGrupo();
      const criado = await membros.criarMembro({ nome: nome("Sem") }, [g.id]);
      const id = criado.ok ? criado.id : "";
      expect((await membros.editarMembro(id, { nome: (await doBanco(id)).nome }, [])).ok).toBe(true);
      expect((await doBanco(id)).grupos).toHaveLength(0);
    });

    it("aceita mudar só a caixa do próprio nome, mas não o nome de outra pessoa", async () => {
      const g = await novoGrupo();
      const base = nome("Dupla");
      const a = await membros.criarMembro({ nome: base }, [g.id]);
      const b = await membros.criarMembro({ nome: nome("Outra") }, [g.id]);
      const idA = a.ok ? a.id : "";
      const idB = b.ok ? b.id : "";

      expect((await membros.editarMembro(idA, { nome: base.toUpperCase() }, [g.id])).ok).toBe(true);
      const r = await membros.editarMembro(idB, { nome: base.toLowerCase() }, [g.id]);
      expect(r.ok).toBe(false);
    });

    it("dado inválido ou membro/grupo inexistente: recusa e nada muda", async () => {
      const g = await novoGrupo();
      const base = nome("Intacto");
      const criado = await membros.criarMembro({ nome: base, cidade: "Original" }, [g.id]);
      const id = criado.ok ? criado.id : "";

      expect(await membros.editarMembro(id, { nome: base, telefone: "1", cidade: "Mudou" }, [g.id])).toMatchObject({ ok: false });
      expect(await membros.editarMembro(id, { nome: base, cidade: "Mudou" }, ["nao-existe"])).toMatchObject({ ok: false });
      expect(await membros.editarMembro("nao-existe", { nome: "x" }, [])).toMatchObject({ ok: false, mensagem: expect.stringMatching(/não encontrado/) });
      expect(await doBanco(id)).toMatchObject({ cidade: "Original" });
    });
  });
});
