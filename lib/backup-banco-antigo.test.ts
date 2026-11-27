import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import type { PrismaClient } from "@prisma/client";

// O caso real que importa antes de uma migration: fazer o backup de um banco MAIS ANTIGO que o código (a produção, antes de aplicar as
// migrations novas). Aqui um banco temporário recebe só as duas primeiras migrations (0 e 1), com dados "de produção", e o backup tem
// de funcionar mesmo faltando colunas e tabelas que o código novo conhece. Sem DATABASE_URL_TESTE, o teste é pulado.
const urlTeste = process.env.DATABASE_URL_TESTE;
if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

describe.skipIf(!urlTeste)("backup de um banco anterior às migrations novas", () => {
  const nomeBanco = `cenaculodb_antigo${Date.now().toString(36)}_test`;
  const administrativa = () => {
    const u = new URL(urlTeste!);
    u.pathname = "/postgres";
    return u.toString();
  };
  const urlAntigo = () => {
    const u = new URL(urlTeste!);
    u.pathname = `/${nomeBanco}`;
    return u.toString();
  };
  let prisma: PrismaClient;

  beforeAll(async () => {
    const adm = new Client({ connectionString: administrativa() });
    await adm.connect();
    await adm.query(`CREATE DATABASE "${nomeBanco}"`);
    await adm.end();

    const c = new Client({ connectionString: urlAntigo() });
    await c.connect();
    for (const m of ["0_init", "1_consentimento_adulto"]) await c.query(readFileSync(`prisma/migrations/${m}/migration.sql`, "utf8"));
    // dados como os da produção antes das migrations: grupo em texto, Cenáculo em texto livre
    await c.query(`INSERT INTO "Membro"(id,nome,grupo,"cenaculoFeito") VALUES ('m1','Ana Antiga','Salve Maria, Gabaon','83'),('m2','Bia','Gabaon',NULL)`);
    await c.query(`INSERT INTO "Atividade"(id,nome,data) VALUES ('a1','Missa','2026-05-01T12:00:00Z')`);
    await c.query(`INSERT INTO "Presenca"(id,"membroId","atividadeId") VALUES ('p1','m1','a1')`);
    await c.query(`INSERT INTO "Evento"(id,nome,tipo,status,"dataInicio") VALUES ('e1','83 Cenáculo','CENACULO','ABERTO','2026-08-20T12:00:00Z')`);
    await c.end();

    process.env.DATABASE_URL = urlAntigo(); // o lib/prisma lê isto ao ser importado
    prisma = (await import("@/lib/prisma")).default;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    const adm = new Client({ connectionString: administrativa() });
    await adm.connect();
    // espera as conexões do Prisma fecharem de verdade antes de apagar o banco temporário (sem derrubá-las à força, o que gera erro solto)
    for (let tentativa = 0; tentativa < 20; tentativa++) {
      try {
        await adm.query(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    await adm.end();
  }, 60_000); // dá tempo de fechar as conexões e apagar o banco temporário

  it("copia o que existe no banco antigo, com as colunas antigas, sem inventar tabelas nem colunas novas", async () => {
    const { fazerBackup } = await import("./backup");
    const backup = await fazerBackup(prisma);

    const tabelas = Object.keys(backup.tabelas);
    expect(tabelas).toEqual(expect.arrayContaining(["Atividade", "Evento", "Inscricao", "Membro", "Presenca", "Usuario"]));
    // as tabelas das migrations novas ainda não existem lá (e nem o LimiteTentativa nem o histórico do Prisma entram)
    for (const nova of ["Grupo", "MembroGrupo", "CoordenadorGrupo", "Quadrante", "QuadranteSecao", "QuadranteLinha", "LimiteTentativa", "_prisma_migrations"]) {
      expect(tabelas, nova).not.toContain(nova);
    }

    // as colunas são as do banco antigo: o grupo ainda é um texto e o Cenáculo ainda é texto
    expect(backup.tabelas.Membro.map((m) => ({ nome: m.nome, grupo: m.grupo, cenaculoFeito: m.cenaculoFeito })).sort((a, b) => String(a.nome).localeCompare(String(b.nome)))).toEqual([
      { nome: "Ana Antiga", grupo: "Salve Maria, Gabaon", cenaculoFeito: "83" },
      { nome: "Bia", grupo: "Gabaon", cenaculoFeito: null },
    ]);
    expect(backup.tabelas.Membro[0]).not.toHaveProperty("telefone"); // coluna das migrations novas
    expect(backup.tabelas.Evento[0]).not.toHaveProperty("metaInscritos"); // a coluna que fez o primeiro backup real falhar
    expect(backup.tabelas.Presenca).toHaveLength(1);
  });

  it("as datas vão como texto ISO e o arquivo é JSON puro (pronto para gravar)", async () => {
    const { fazerBackup } = await import("./backup");
    const backup = await fazerBackup(prisma);
    expect(backup.tabelas.Atividade[0].data).toBe("2026-05-01T12:00:00.000Z");
    expect(JSON.parse(JSON.stringify(backup))).toEqual(backup);
  });

  it("a ordem das tabelas respeita as chaves estrangeiras (pais antes das filhas)", async () => {
    const { fazerBackup } = await import("./backup");
    const ordem = Object.keys((await fazerBackup(prisma)).tabelas);
    expect(ordem.indexOf("Membro")).toBeLessThan(ordem.indexOf("Presenca"));
    expect(ordem.indexOf("Atividade")).toBeLessThan(ordem.indexOf("Presenca"));
    expect(ordem.indexOf("Evento")).toBeLessThan(ordem.indexOf("Inscricao"));
  });
});
