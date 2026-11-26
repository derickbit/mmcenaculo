import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  // Trava de segurança: nunca rodar testes em um banco que não seja de testes.
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("edição de fichas (banco de testes)", () => {
  const sufixo = Date.now().toString(36);
  const CONSENTIMENTO = new Date("2027-01-15T12:00:00Z");
  let prisma: PrismaClient;
  let fichas: typeof import("./fichas");
  let usuarioId: string;
  let eventoId: string;
  let outroEventoId: string;
  let eventoKidsId: string;
  let n = 0;

  const nova = (extra: Partial<{ email: string; eventoId: string }> = {}) =>
    prisma.inscricao.create({
      data: {
        eventoId: extra.eventoId ?? eventoId,
        nomeCompleto: "Maria da Silva",
        email: extra.email ?? `maria${++n}.${sufixo}@teste.com`,
        telefone: "(53) 99999-9999",
        cidade: "Pelotas",
        dataNascimento: new Date("1990-05-20T00:00:00Z"),
        instagram: "@maria",
        jaFezCenaculo: "Não fez",
        problemaSaude: "Asma leve",
        consentimentoEm: CONSENTIMENTO,
      },
    });

  // O que o formulário de edição manda, igual à ficha acima (tudo como texto).
  const entradaDe = (i: Awaited<ReturnType<typeof nova>>, mudar: Record<string, unknown> = {}) => ({
    nomeCompleto: i.nomeCompleto,
    email: i.email,
    telefone: i.telefone,
    cidade: i.cidade,
    dataNascimento: "1990-05-20",
    instagram: i.instagram ?? "",
    jaFezCenaculo: i.jaFezCenaculo ?? "",
    paroquiaAtuante: i.paroquiaAtuante ?? "",
    problemaSaude: i.problemaSaude ?? "",
    medicacaoControlada: i.medicacaoControlada ?? "",
    restricaoAlimentar: i.restricaoAlimentar ?? "",
    atendimentoEspecial: i.atendimentoEspecial ?? "",
    comoConheceu: i.comoConheceu ?? "",
    ...mudar,
  });

  const novaKids = (extra: Partial<{ criancaNome: string; email: string }> = {}) =>
    prisma.inscricaoKids.create({
      data: {
        eventoId: eventoKidsId,
        criancaNome: extra.criancaNome ?? "Pedro",
        criancaNascimento: new Date("2017-03-10T00:00:00Z"),
        saudeObservacao: "Alergia a amendoim",
        saudeComEquipe: false,
        responsavelNome: "Ana Souza",
        responsavelTelefone: "(53) 98888-7777",
        responsavelEmail: extra.email ?? `ana${++n}.${sufixo}@teste.com`,
        parentesco: "MAE",
        consentimentoEm: CONSENTIMENTO,
      },
    });

  const entradaKids = (i: Awaited<ReturnType<typeof novaKids>>, mudar: Record<string, unknown> = {}) => ({
    criancaNome: i.criancaNome,
    criancaNascimento: "2017-03-10",
    saudeComEquipe: i.saudeComEquipe,
    saudeObservacao: i.saudeObservacao ?? "",
    responsavelNome: i.responsavelNome,
    responsavelTelefone: i.responsavelTelefone,
    responsavelEmail: i.responsavelEmail,
    parentesco: i.parentesco,
    ...mudar,
  });

  const notasDe = (filtro: { inscricaoId?: string; inscricaoKidsId?: string }) => prisma.observacao.findMany({ where: filtro });

  beforeAll(async () => {
    // O lib/prisma lê DATABASE_URL ao ser importado, então apontamos para o banco de testes antes.
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    fichas = await import("./fichas");

    usuarioId = (await prisma.usuario.create({ data: { nome: `fichas-${sufixo}`, senha: "x", papel: "SECRETARIA" } })).id;
    const evento = (nome: string, tipo: string) => prisma.evento.create({ data: { nome: `${nome} ${sufixo}`, tipo, dataInicio: new Date("2027-05-30T12:00:00Z") } });
    eventoId = (await evento("Fichas A", "CENACULO")).id;
    outroEventoId = (await evento("Fichas B", "CENACULO")).id;
    eventoKidsId = (await evento("Fichas Kids", "KIDS")).id;
  });

  afterAll(async () => {
    // Apagar os eventos leva junto as inscrições e as notas (cascata); depois o usuário.
    await prisma.evento.deleteMany({ where: { id: { in: [eventoId, outroEventoId, eventoKidsId] } } });
    await prisma.usuario.delete({ where: { id: usuarioId } });
    await prisma.$disconnect();
  });

  describe("adulto", () => {
    it("grava os campos mudados e mantém evento, consentimento e data de criação", async () => {
      const ficha = await nova();
      const r = await fichas.editarFichaAdulto({
        id: ficha.id,
        usuarioId,
        entrada: entradaDe(ficha, { nomeCompleto: "Maria Souza", telefone: "(53) 98888-1111", cidade: "Capão do Leão" }),
      });
      expect(r).toEqual({ ok: true, alterados: ["Nome", "Telefone", "Cidade"] });

      const depois = await prisma.inscricao.findUniqueOrThrow({ where: { id: ficha.id } });
      expect(depois.nomeCompleto).toBe("Maria Souza");
      expect(depois.telefone).toBe("(53) 98888-1111");
      expect(depois.cidade).toBe("Capão do Leão");
      expect(depois.eventoId).toBe(eventoId);
      expect(depois.consentimentoEm?.toISOString()).toBe(CONSENTIMENTO.toISOString());
      expect(depois.criadoEm.toISOString()).toBe(ficha.criadoEm.toISOString());
      expect(depois.email).toBe(ficha.email); // o que não mudou, não mudou
    });

    it("deixa uma nota automática, com o autor e SÓ os nomes dos campos (nunca os valores)", async () => {
      const ficha = await nova();
      await fichas.editarFichaAdulto({
        id: ficha.id,
        usuarioId,
        entrada: entradaDe(ficha, { telefone: "(53) 97777-2222", problemaSaude: "Diabetes tipo 2" }),
      });

      const notas = await notasDe({ inscricaoId: ficha.id });
      expect(notas).toHaveLength(1);
      expect(notas[0].usuarioId).toBe(usuarioId);
      expect(notas[0].texto).toBe("Ficha editada: Telefone, Problema de saúde.");
      expect(notas[0].texto).not.toContain("97777");
      expect(notas[0].texto).not.toContain("Diabetes");
    });

    it("campo opcional esvaziado é APAGADO (vira null), e não ignorado", async () => {
      const ficha = await nova();
      const r = await fichas.editarFichaAdulto({ id: ficha.id, usuarioId, entrada: entradaDe(ficha, { instagram: "", problemaSaude: "  " }) });
      expect(r).toEqual({ ok: true, alterados: ["Instagram", "Problema de saúde"] });

      const depois = await prisma.inscricao.findUniqueOrThrow({ where: { id: ficha.id } });
      expect(depois.instagram).toBeNull();
      expect(depois.problemaSaude).toBeNull();
    });

    it("sem nenhuma mudança (inclusive e-mail em maiúsculas e espaços), não grava nem deixa nota", async () => {
      const ficha = await nova();
      const r = await fichas.editarFichaAdulto({
        id: ficha.id,
        usuarioId,
        entrada: entradaDe(ficha, { email: `  ${ficha.email.toUpperCase()} `, nomeCompleto: "  Maria   da Silva " }),
      });
      expect(r).toEqual({ ok: true, alterados: [] });
      expect(await notasDe({ inscricaoId: ficha.id })).toHaveLength(0);
    });

    it("e-mail de outra ficha do MESMO evento é recusado, sem alterar nada e sem nota", async () => {
      const a = await nova();
      const b = await nova();
      const r = await fichas.editarFichaAdulto({ id: b.id, usuarioId, entrada: entradaDe(b, { email: a.email, cidade: "Outra cidade" }) });
      expect(r.ok === false && r.erros.email).toMatch(/Já existe outra inscrição/);

      const depois = await prisma.inscricao.findUniqueOrThrow({ where: { id: b.id } });
      expect(depois.email).toBe(b.email);
      expect(depois.cidade).toBe("Pelotas"); // a transação foi desfeita por inteiro
      expect(await notasDe({ inscricaoId: b.id })).toHaveLength(0);
    });

    it("o mesmo e-mail em OUTRO evento é permitido", async () => {
      const a = await nova({ eventoId: outroEventoId });
      const b = await nova();
      const r = await fichas.editarFichaAdulto({ id: b.id, usuarioId, entrada: entradaDe(b, { email: a.email }) });
      expect(r).toEqual({ ok: true, alterados: ["E-mail"] });
    });

    it("dado inválido volta com o erro do campo e não muda nada", async () => {
      const ficha = await nova();
      const r = await fichas.editarFichaAdulto({ id: ficha.id, usuarioId, entrada: entradaDe(ficha, { telefone: "123", email: "sem-arroba" }) });
      expect(r.ok).toBe(false);
      expect(!r.ok && Object.keys(r.erros).sort()).toEqual(["email", "telefone"]);
      expect((await prisma.inscricao.findUniqueOrThrow({ where: { id: ficha.id } })).telefone).toBe("(53) 99999-9999");
      expect(await notasDe({ inscricaoId: ficha.id })).toHaveLength(0);
    });

    it("não troca o evento nem o consentimento, mesmo que venham no pedido", async () => {
      const ficha = await nova();
      const r = await fichas.editarFichaAdulto({
        id: ficha.id,
        usuarioId,
        entrada: entradaDe(ficha, { cidade: "Jaguarão", eventoId: outroEventoId, consentimentoEm: "2000-01-01" }),
      });
      expect(r.ok).toBe(true);
      const depois = await prisma.inscricao.findUniqueOrThrow({ where: { id: ficha.id } });
      expect(depois.eventoId).toBe(eventoId);
      expect(depois.consentimentoEm?.toISOString()).toBe(CONSENTIMENTO.toISOString());
    });

    it("ficha que não existe (ou foi excluída) volta com aviso, sem erro", async () => {
      const r = await fichas.editarFichaAdulto({ id: "00000000-0000-0000-0000-000000000000", usuarioId, entrada: {} });
      expect(r.ok === false && r.erros._geral).toMatch(/não encontrada/i);
    });
  });

  describe("Kids", () => {
    it("grava os campos mudados, mantém o evento e o consentimento do responsável, e deixa a nota", async () => {
      const ficha = await novaKids();
      const r = await fichas.editarFichaKids({
        id: ficha.id,
        usuarioId,
        entrada: entradaKids(ficha, { criancaNome: "pedrinho", responsavelTelefone: "(53) 97777-0000", parentesco: "PAI" }),
      });
      expect(r).toEqual({ ok: true, alterados: ["Nome da criança", "Telefone do responsável", "Parentesco"] });

      const depois = await prisma.inscricaoKids.findUniqueOrThrow({ where: { id: ficha.id } });
      expect(depois.criancaNome).toBe("Pedrinho"); // a validação capitaliza, como na inscrição
      expect(depois.parentesco).toBe("PAI");
      expect(depois.eventoId).toBe(eventoKidsId);
      expect(depois.consentimentoEm.toISOString()).toBe(CONSENTIMENTO.toISOString());

      const notas = await notasDe({ inscricaoKidsId: ficha.id });
      expect(notas).toHaveLength(1);
      expect(notas[0].inscricaoId).toBeNull(); // a nota fica só na ficha Kids
      expect(notas[0].texto).toBe("Ficha editada: Nome da criança, Telefone do responsável, Parentesco.");
      expect(notas[0].usuarioId).toBe(usuarioId);
    });

    it("marcar 'falar com a equipe' apaga o texto de saúde, como na inscrição", async () => {
      const ficha = await novaKids();
      const r = await fichas.editarFichaKids({ id: ficha.id, usuarioId, entrada: entradaKids(ficha, { saudeComEquipe: true }) });
      expect(r.ok && r.alterados).toEqual(["Saúde", "Saúde: falar com a equipe"]);

      const depois = await prisma.inscricaoKids.findUniqueOrThrow({ where: { id: ficha.id } });
      expect(depois.saudeComEquipe).toBe(true);
      expect(depois.saudeObservacao).toBeNull();
      expect((await notasDe({ inscricaoKidsId: ficha.id }))[0].texto).not.toContain("amendoim");
    });

    it("sem mudança, não grava nem deixa nota", async () => {
      const ficha = await novaKids();
      const r = await fichas.editarFichaKids({ id: ficha.id, usuarioId, entrada: entradaKids(ficha) });
      expect(r).toEqual({ ok: true, alterados: [] });
      expect(await notasDe({ inscricaoKidsId: ficha.id })).toHaveLength(0);
    });

    it("ficha igual a outra (mesma criança, responsável e nascimento no evento) é recusada, sem alterar nada", async () => {
      const a = await novaKids({ criancaNome: "Davi" });
      const b = await novaKids({ criancaNome: "Lucas", email: a.responsavelEmail });
      const r = await fichas.editarFichaKids({ id: b.id, usuarioId, entrada: entradaKids(b, { criancaNome: "Davi", responsavelNome: "Outro nome" }) });
      expect(r.ok === false && r.erros._geral).toMatch(/Já existe uma inscrição igual/);

      const depois = await prisma.inscricaoKids.findUniqueOrThrow({ where: { id: b.id } });
      expect(depois.criancaNome).toBe("Lucas");
      expect(depois.responsavelNome).toBe("Ana Souza");
      expect(await notasDe({ inscricaoKidsId: b.id })).toHaveLength(0);
    });

    it("campo extra (a criança só tem dados simples) é rejeitado", async () => {
      const ficha = await novaKids();
      const r = await fichas.editarFichaKids({ id: ficha.id, usuarioId, entrada: entradaKids(ficha, { sobrenome: "Souza" }) });
      expect(r.ok === false && r.erros._geral).toMatch(/sobrenome/);
    });

    it("ficha que não existe volta com aviso", async () => {
      const r = await fichas.editarFichaKids({ id: "00000000-0000-0000-0000-000000000000", usuarioId, entrada: {} });
      expect(r.ok === false && r.erros._geral).toMatch(/não encontrada/i);
    });
  });
});
