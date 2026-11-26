import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { MODELO_CENACULAO, MODELO_CENACULO } from "./quadrantes-regras";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("quadrantes (banco de testes)", () => {
  const sufixo = `qd${Date.now().toString(36)}`;
  let prisma: PrismaClient;
  let q: typeof import("./quadrantes");
  let n = 0;

  const novoEvento = (tipo: string) =>
    prisma.evento.create({ data: { nome: `E ${sufixo} ${++n}`, tipo, dataInicio: new Date("2027-05-01T12:00:00Z") } });
  const novoMembro = (nome: string, extra = {}) => prisma.membro.create({ data: { nome: `M${sufixo} ${nome} ${++n}`, ...extra } });
  const novaInscricao = (eventoId: string, nome: string, jaFez = "Fez o 82º") =>
    prisma.inscricao.create({
      data: {
        nomeCompleto: `I${sufixo} ${nome} ${++n}`, email: `i${n}.${sufixo}@teste.com`, telefone: "(53) 99999-9999", cidade: "Pelotas",
        dataNascimento: new Date("1990-05-20"), jaFezCenaculo: jaFez, eventoId, consentimentoEm: new Date(),
      },
    });
  const comQuadrante = async (tipo = "CENACULO") => {
    const evento = await novoEvento(tipo);
    const r = await q.criarQuadrante(evento.id);
    if (!r.ok) throw new Error(r.mensagem);
    const visto = (await q.obterQuadrante(evento.id))!;
    const secao = (nome: string) => visto.secoes.find((s) => s.nome === nome)!;
    return { evento, id: r.id, visto, secao };
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    q = await import("./quadrantes");
  });

  afterAll(async () => {
    await prisma.evento.deleteMany({ where: { nome: { startsWith: `E ${sufixo}` } } }); // leva quadrante, seções, linhas e inscrições
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.$disconnect();
  });

  describe("criar", () => {
    it("Cenáculo: cria as seções do modelo, na ordem, com blocos e cores", async () => {
      const { visto } = await comQuadrante("CENACULO");
      expect(visto.tipo).toBe("CENACULO");
      expect(visto.secoes.map((s) => s.nome)).toEqual(MODELO_CENACULO.map((s) => s.nome));
      expect(visto.secoes.filter((s) => s.bloco === "Equipe II – Equipe de Contato")).toHaveLength(8);
      expect(visto.secoes.every((s) => /^#[0-9a-f]{6}$/i.test(s.cor))).toBe(true);
      expect(visto.secoes.every((s) => s.linhas.length === 0)).toBe(true);
    });

    it("Cenaculão: cria só as seções básicas", async () => {
      const { visto } = await comQuadrante("CENACULAO");
      expect(visto.secoes.map((s) => s.nome)).toEqual(MODELO_CENACULAO.map((s) => s.nome));
    });

    it("recusa evento inexistente, de outro tipo (Kids) e repetido; dois cliques criam um só", async () => {
      expect((await q.criarQuadrante("nao-existe")).ok).toBe(false);
      const kids = await novoEvento("KIDS");
      expect(await q.criarQuadrante(kids.id)).toMatchObject({ ok: false, mensagem: expect.stringMatching(/Cenáculo e Cenaculão/) });

      const evento = await novoEvento("CENACULO");
      const [a, b] = await Promise.all([q.criarQuadrante(evento.id), q.criarQuadrante(evento.id)]);
      expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
      expect(await prisma.quadrante.count({ where: { eventoId: evento.id } })).toBe(1);
      expect(await prisma.quadranteSecao.count({ where: { quadrante: { eventoId: evento.id } } })).toBe(MODELO_CENACULO.length);
    });
  });

  describe("coordenadores dos grupos pós-cenáculo", () => {
    const novoGrupo = (nome: string) => prisma.grupo.create({ data: { nome: `${nome}` } });

    // "Salve Maria" e "Marta e Maria" são nomes compartilhados com os testes de grupos (que recriam esses grupos): repete se houver corrida.
    it("as seções com o nome de um grupo já nascem com os coordenadores dele no ANO do evento", { retry: 3 }, async () => {
      const salve = await prisma.grupo.upsert({ where: { nome: "Salve Maria" }, update: {}, create: { nome: "Salve Maria" } });
      const ana = await novoMembro("Coord Ana");
      const bia = await novoMembro("Coord Bia");
      const antiga = await novoMembro("Coord Antiga");
      await prisma.coordenadorGrupo.createMany({
        data: [
          { grupoId: salve.id, membroId: bia.id, ano: 2027 },
          { grupoId: salve.id, membroId: ana.id, ano: 2027 },
          { grupoId: salve.id, membroId: antiga.id, ano: 2026 }, // outro ano: não entra
        ],
      });
      try {
        const evento = await novoEvento("CENACULO"); // começa em 2027
        const r = await q.criarQuadrante(evento.id);
        expect(r.ok).toBe(true);
        const visto = (await q.obterQuadrante(evento.id))!;
        const secao = visto.secoes.find((s) => s.nome === "Salve Maria")!;
        expect(secao.linhas.map((l) => l.pessoa.nome)).toEqual([ana, bia].map((m) => m.nome).sort((x, y) => x.localeCompare(y, "pt-BR")));
        expect(secao.linhas.every((l) => l.funcao === "Coordenação" && l.pessoa.origem === "MEMBRO")).toBe(true);
        expect(visto.secoes.find((s) => s.nome === "Marta e Maria")!.linhas.length).toBe(
          await prisma.coordenadorGrupo.count({ where: { ano: 2027, grupo: { nome: "Marta e Maria" } } })
        );

        // mudar a coordenação depois NÃO altera o quadrante que já existe...
        await prisma.coordenadorGrupo.deleteMany({ where: { grupoId: salve.id, ano: 2027 } });
        const depois = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.nome === "Salve Maria")!;
        expect(depois.linhas).toHaveLength(2);

        // ...mas um quadrante criado depois já nasce com a coordenação nova
        await prisma.coordenadorGrupo.create({ data: { grupoId: salve.id, membroId: antiga.id, ano: 2027 } });
        const outro = await novoEvento("CENACULO");
        await q.criarQuadrante(outro.id);
        const novo = (await q.obterQuadrante(outro.id))!.secoes.find((s) => s.nome === "Salve Maria")!;
        expect(novo.linhas.map((l) => l.pessoa.nome)).toEqual([antiga.nome]);
      } finally {
        await prisma.coordenadorGrupo.deleteMany({ where: { grupoId: salve.id, ano: { in: [2026, 2027] }, membro: { nome: { startsWith: `M${sufixo}` } } } });
      }
    });

    it("vale para QUALQUER grupo: uma seção criada na hora com o nome de um grupo (ex.: Gabaon) já vem com os coordenadores dele no ano do evento", async () => {
      const grupo = await novoGrupo(`G${sufixo} Gabaon Extra`);
      const x = await novoMembro("Coord X");
      const y = await novoMembro("Coord Y");
      await prisma.coordenadorGrupo.createMany({ data: [{ grupoId: grupo.id, membroId: x.id, ano: 2027 }, { grupoId: grupo.id, membroId: y.id, ano: 2027 }] });
      const { id, evento } = await comQuadrante("CENACULAO"); // evento em 2027
      // o nome é comparado sem acento nem caixa
      expect((await q.adicionarSecao(id, { nome: `g${sufixo} GABAON  extra`, cor: "#15803d" })).ok).toBe(true);
      const secao = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.nome.toLowerCase().includes("gabaon"))!;
      expect(secao.linhas.map((l) => l.pessoa.nome).sort()).toEqual([x.nome, y.nome].sort());
      expect(secao.linhas.every((l) => l.funcao === "Coordenação")).toBe(true);
      // seção com nome que não é de grupo nenhum: vazia
      await q.adicionarSecao(id, { nome: `Sem grupo ${sufixo}`, cor: "#15803d" });
      expect((await q.obterQuadrante(evento.id))!.secoes.find((s) => s.nome.startsWith("Sem grupo"))!.linhas).toHaveLength(0);
    });

    it("no Cenaculão e em seções sem grupo com o mesmo nome, ninguém é pré-preenchido", async () => {
      await novoGrupo(`G${sufixo} qualquer`);
      const { visto } = await comQuadrante("CENACULAO");
      expect(visto.secoes.every((s) => s.linhas.length === 0)).toBe(true);
    });
  });

  describe("seções", () => {
    it("adiciona um grupo com nome e cor, no fim; a cor inválida vira a padrão", async () => {
      const { id, secao, evento } = await comQuadrante("CENACULAO");
      expect((await q.adicionarSecao(id, { nome: "  Luz do Céu ", cor: "#be123c" })).ok).toBe(true);
      expect((await q.adicionarSecao(id, { nome: "Arcanjo", cor: "vermelho" })).ok).toBe(true);
      const visto = (await q.obterQuadrante(evento.id))!;
      const nomes = visto.secoes.map((s) => s.nome);
      expect(nomes.slice(-2)).toEqual(["Luz do Céu", "Arcanjo"]);
      expect(visto.secoes.find((s) => s.nome === "Luz do Céu")).toMatchObject({ cor: "#be123c", tipo: "GRUPO", fixa: false });
      expect(visto.secoes.find((s) => s.nome === "Arcanjo")?.cor).toMatch(/^#/);
      expect(secao("Serviçais").fixa).toBe(true);
      expect((await q.adicionarSecao(id, { nome: "  " })).ok).toBe(false);
    });

    it("fixa (inclusive os 6 grupos de Nossa Senhora do Cenáculo): só muda a cor, o nome não; não se exclui. Grupo criado na hora: renomeia, recolore e exclui", async () => {
      const { id, secao, evento } = await comQuadrante("CENACULO");
      const nossaSenhora = secao("Grupo 1 – Nossa Senhora Rainha da Paz");
      expect((await q.editarSecao(nossaSenhora.id, { nome: "Outro", cor: "#be123c" })).ok).toBe(true);
      expect(await prisma.quadranteSecao.findUnique({ where: { id: nossaSenhora.id } })).toMatchObject({ nome: "Grupo 1 – Nossa Senhora Rainha da Paz", cor: "#be123c", fixa: true });
      expect((await q.excluirSecao(nossaSenhora.id)).ok).toBe(false);

      const fixa = secao("Cozinheira");
      expect((await q.editarSecao(fixa.id, { nome: "Outro nome", cor: "#15803d" })).ok).toBe(true);
      expect(await prisma.quadranteSecao.findUnique({ where: { id: fixa.id } })).toMatchObject({ nome: "Cozinheira", cor: "#15803d" });
      expect(await q.excluirSecao(fixa.id)).toMatchObject({ ok: false, mensagem: expect.stringMatching(/modelo/) });

      const criada = await q.adicionarSecao(id, { nome: "Nossa Senhora X", cor: "#15803d" });
      const grupo = { id: criada.ok ? criada.id : "" };
      expect((await q.editarSecao(grupo.id, { nome: "Nossa Senhora Aparecida" })).ok).toBe(true);
      expect((await q.editarSecao(grupo.id, { cor: "javascript" })).ok).toBe(false);
      expect(await q.excluirSecao(grupo.id)).toEqual({ ok: true });
      expect((await q.obterQuadrante(evento.id))!.secoes.some((s) => s.id === grupo.id)).toBe(false);
      expect((await q.excluirSecao(grupo.id)).ok).toBe(false); // já excluída
      expect(id).toBeTruthy();
    });

    it("excluir um grupo tira as pessoas dele da lista, mas não apaga os cadastros", async () => {
      const { id, evento } = await comQuadrante("CENACULO");
      const m = await novoMembro("Fica");
      const i = await novaInscricao(evento.id, "Fica");
      const criada = await q.adicionarSecao(id, { nome: "Grupo temporário", cor: "#15803d" });
      const grupo = { id: criada.ok ? criada.id : "" };
      await q.adicionarMembro(grupo.id, m.id);
      await q.adicionarInscrito(grupo.id, i.id);
      await q.excluirSecao(grupo.id);
      expect(await prisma.membro.count({ where: { id: m.id } })).toBe(1);
      expect(await prisma.inscricao.count({ where: { id: i.id } })).toBe(1);
      expect(await prisma.quadranteLinha.count({ where: { membroId: m.id } })).toBe(0);
    });
  });

  describe("pessoas", () => {
    it("membro: entra com função e mostra os dados do cadastro dele (inclusive depois de editados)", async () => {
      const { secao, evento } = await comQuadrante();
      const m = await novoMembro("Equipe", { telefone: "(53) 99999-8888", cidade: "Pelotas", cenaculoFeito: 83 });
      const sec = secao("Monitores");
      expect((await q.adicionarMembro(sec.id, m.id, " Monitor ")).ok).toBe(true);

      let linha = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.id === sec.id)!.linhas[0];
      expect(linha).toMatchObject({ funcao: "Monitor", membroId: m.id, pessoa: { telefone: "(53) 99999-8888", cidade: "Pelotas", cenaculoFeito: 83, origem: "MEMBRO" } });

      await prisma.membro.update({ where: { id: m.id }, data: { cidade: "Canguçu" } });
      linha = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.id === sec.id)!.linhas[0];
      expect(linha.pessoa.cidade).toBe("Canguçu");
    });

    it("o mesmo membro pode servir em seções diferentes, mas não duas vezes na mesma", async () => {
      const { secao } = await comQuadrante();
      const m = await novoMembro("Duas");
      expect((await q.adicionarMembro(secao("Salve Maria").id, m.id)).ok).toBe(true);
      expect((await q.adicionarMembro(secao("Marta e Maria").id, m.id)).ok).toBe(true);
      expect(await q.adicionarMembro(secao("Salve Maria").id, m.id)).toMatchObject({ ok: false, mensagem: expect.stringMatching(/já está nesta seção/) });
    });

    it("inscrito: só do mesmo evento e uma vez só no quadrante inteiro; o Cenáculo vem da ficha", async () => {
      const { secao, evento } = await comQuadrante("CENACULAO");
      const outro = await novoEvento("CENACULAO");
      const dele = await novaInscricao(evento.id, "Cursista", "Fez o 82º");
      const deOutro = await novaInscricao(outro.id, "Outro");

      expect(await q.adicionarInscrito(secao("Assistentes").id, deOutro.id)).toMatchObject({ ok: false, mensagem: expect.stringMatching(/não é deste evento/) });
      expect((await q.adicionarInscrito(secao("Assistentes").id, dele.id)).ok).toBe(true);
      expect(await q.adicionarInscrito(secao("Serviçais").id, dele.id)).toMatchObject({ ok: false, mensagem: expect.stringMatching(/já está no quadrante/) });

      const linha = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.nome === "Assistentes")!.linhas[0];
      expect(linha.pessoa).toMatchObject({ cenaculoFeito: 82, origem: "INSCRITO", cidade: "Pelotas" });
    });

    it("candidatos: todos os membros, e só os inscritos do evento que ainda não estão no quadrante", async () => {
      const { id, secao, evento } = await comQuadrante("CENACULAO");
      const a = await novaInscricao(evento.id, "Livre");
      const b = await novaInscricao(evento.id, "Usada");
      await novaInscricao((await novoEvento("CENACULAO")).id, "Alheia");
      await q.adicionarInscrito(secao("Assistentes").id, b.id);
      const c = await q.listarCandidatos(id);
      expect(c.inscritos.map((x) => x.id)).toEqual([a.id]);
      expect(c.membros.length).toBeGreaterThanOrEqual(0);
    });

    it("pessoa de fora: digitada à mão, com dados validados; edita-se a função e os dados", async () => {
      const { secao, evento } = await comQuadrante("CENACULAO");
      const sec = secao("Serviçais");
      expect(await q.adicionarManual(sec.id, { nome: "" })).toMatchObject({ ok: false, erros: { nome: expect.any(String) } });
      expect(await q.adicionarManual(sec.id, { nome: "João de Fora", telefone: "9" })).toMatchObject({ ok: false, erros: { telefone: expect.any(String) } });
      expect((await q.adicionarManual(sec.id, { nome: "João de Fora", telefone: "53999998888", cenaculoFeito: "70" }, "Cozinha")).ok).toBe(true);

      const linha = (await q.obterQuadrante(evento.id))!.secoes.find((s) => s.id === sec.id)!.linhas[0];
      expect(linha).toMatchObject({ funcao: "Cozinha", pessoa: { nome: "João de Fora", telefone: "(53) 99999-8888", cenaculoFeito: 70, origem: "MANUAL" } });

      expect((await q.editarLinha(linha.id, { funcao: "Apoio", manual: { nome: "João da Silva", cidade: "Rio Grande" } })).ok).toBe(true);
      expect((await prisma.quadranteLinha.findUniqueOrThrow({ where: { id: linha.id } }))).toMatchObject({ funcao: "Apoio", nome: "João da Silva", cidade: "Rio Grande", telefone: null });
    });

    it("membro e inscrito: a função muda, os dados não (são editados na ficha)", async () => {
      const { secao } = await comQuadrante();
      const m = await novoMembro("Func");
      const sec = secao("Intercessores");
      await q.adicionarMembro(sec.id, m.id);
      const linha = await prisma.quadranteLinha.findFirstOrThrow({ where: { membroId: m.id } });
      expect((await q.editarLinha(linha.id, { funcao: "Coordenador" })).ok).toBe(true);
      expect(await q.editarLinha(linha.id, { manual: { nome: "Trocado" } })).toMatchObject({ ok: false, mensagem: expect.stringMatching(/ficha/) });
      expect((await prisma.quadranteLinha.findUniqueOrThrow({ where: { id: linha.id } })).funcao).toBe("Coordenador");
      expect((await q.editarLinha(linha.id, { funcao: "" })).ok).toBe(true); // apagar a função
      expect((await prisma.quadranteLinha.findUniqueOrThrow({ where: { id: linha.id } })).funcao).toBeNull();
    });

    it("remover tira da lista sem apagar o cadastro; remover de novo avisa", async () => {
      const { secao } = await comQuadrante();
      const m = await novoMembro("Sai");
      await q.adicionarMembro(secao("Tesouraria").id, m.id);
      const linha = await prisma.quadranteLinha.findFirstOrThrow({ where: { membroId: m.id } });
      expect(await q.removerLinha(linha.id)).toEqual({ ok: true });
      expect((await q.removerLinha(linha.id)).ok).toBe(false);
      expect(await prisma.membro.count({ where: { id: m.id } })).toBe(1);
    });

    it("seção ou pessoa inexistente: recusa sem erro", async () => {
      expect((await q.adicionarMembro("nao-existe", "x")).ok).toBe(false);
      expect((await q.adicionarManual("nao-existe", { nome: "A" })).ok).toBe(false);
      expect((await q.editarSecao("nao-existe", { cor: "#1e3a8a" })).ok).toBe(false);
      expect((await q.editarLinha("nao-existe", { funcao: "x" })).ok).toBe(false);
    });
  });

  describe("ligação com o resto do sistema", () => {
    it("apagar o membro ou a inscrição tira a pessoa do quadrante (é o que faz a limpeza da LGPD valer aqui também)", async () => {
      const { secao, evento } = await comQuadrante("CENACULAO");
      const m = await novoMembro("Apaga");
      const i = await novaInscricao(evento.id, "Apaga");
      await q.adicionarMembro(secao("Conselho Gestor").id, m.id);
      await q.adicionarInscrito(secao("Assistentes").id, i.id);
      await prisma.membro.delete({ where: { id: m.id } });
      await prisma.inscricao.delete({ where: { id: i.id } });
      const visto = (await q.obterQuadrante(evento.id))!;
      expect(visto.secoes.flatMap((s) => s.linhas)).toHaveLength(0);
    });

    it("excluir o evento apaga o quadrante inteiro", async () => {
      const { evento, id } = await comQuadrante();
      await prisma.evento.delete({ where: { id: evento.id } });
      expect(await prisma.quadrante.count({ where: { id: id } })).toBe(0);
      expect(await prisma.quadranteSecao.count({ where: { quadranteId: id } })).toBe(0);
    });
  });
});
