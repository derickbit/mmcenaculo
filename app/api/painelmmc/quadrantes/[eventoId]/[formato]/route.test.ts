import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { PDFDocument } from "pdf-lib";
import { lerZip } from "@/lib/lerZipParaTestes";

// Estes testes usam um banco de verdade (DATABASE_URL_TESTE). Sem a variável, são pulados.
const urlTeste = process.env.DATABASE_URL_TESTE;

if (urlTeste && !new URL(urlTeste).pathname.slice(1).endsWith("_test")) {
  throw new Error("DATABASE_URL_TESTE precisa apontar para um banco cujo nome termina em _test.");
}

type SessaoDeTeste = { sub: string; exp: number; papel?: string } | null;
const { login } = vi.hoisted(() => ({ login: { atual: null as SessaoDeTeste } }));
vi.mock("@/lib/auth", () => ({ lerSessao: async () => login.atual }));

describe.skipIf(!urlTeste)("exportação do quadrante (banco de testes)", () => {
  const sufixo = `ex${Date.now().toString(36)}`;
  let prisma: PrismaClient;
  let GET: (request: Request, contexto: { params: Promise<{ eventoId: string; formato: string }> }) => Promise<Response>;
  let eventoId: string;
  let semQuadranteId: string;

  const logado = (papel: string | null = "COORDENACAO") => {
    login.atual = { sub: `teste-${sufixo}`, exp: 9_999_999_999, papel: papel ?? undefined };
  };
  const pedir = (id: string, formato: string, consulta = "") =>
    GET(new Request(`http://localhost/api/painelmmc/quadrantes/${id}/${formato}${consulta}`), { params: Promise.resolve({ eventoId: id, formato }) });

  beforeAll(async () => {
    process.env.DATABASE_URL = urlTeste;
    prisma = (await import("@/lib/prisma")).default;
    ({ GET } = await import("./route"));

    const evento = await prisma.evento.create({ data: { nome: `Cenaculão ${sufixo}`, tipo: "CENACULAO", dataInicio: new Date("2027-12-12T12:00:00Z") } });
    eventoId = evento.id;
    semQuadranteId = (await prisma.evento.create({ data: { nome: `Sem quadrante ${sufixo}`, tipo: "CENACULAO", dataInicio: new Date("2027-12-12T12:00:00Z") } })).id;
    const membro = await prisma.membro.create({ data: { nome: `M${sufixo} Ana Exportada`, telefone: "(53) 99999-8888", dataNascimento: new Date("1990-05-20T00:00:00Z"), cenaculoFeito: 83 } });
    await prisma.quadrante.create({
      data: {
        eventoId,
        tipo: "CENACULAO",
        secoes: {
          create: [
            { nome: "Conselho Gestor", cor: "#4b5563", tipo: "EQUIPE", ordem: 0, linhas: { create: [{ membroId: membro.id, ordem: 0, funcao: "Coordenação" }] } },
            { nome: `Luz do Céu ${sufixo}`, cor: "#dc2626", tipo: "GRUPO", ordem: 1, linhas: { create: [{ nome: "Pessoa de Fora", ordem: 0 }] } },
          ],
        },
      },
    });
    // coordenação de 2027 de um grupo só nosso: aparece na página de grupos
    const grupo = await prisma.grupo.create({ data: { nome: `G${sufixo} Gabaon`, dia: "Sexta-feira", horario: "12h" } });
    await prisma.coordenadorGrupo.create({ data: { grupoId: grupo.id, membroId: membro.id, ano: 2027 } });
  });

  afterAll(async () => {
    await prisma.evento.deleteMany({ where: { nome: { endsWith: sufixo } } });
    await prisma.membro.deleteMany({ where: { nome: { startsWith: `M${sufixo}` } } });
    await prisma.grupo.deleteMany({ where: { nome: { startsWith: `G${sufixo}` } } });
    await prisma.$disconnect();
  });

  it("sem login: 401 e nada é gerado", async () => {
    login.atual = null;
    expect((await pedir(eventoId, "pdf")).status).toBe(401);
    expect((await pedir(eventoId, "xlsx")).status).toBe(401);
  });

  it("os três cargos baixam o PDF e o Excel (a secretaria também usa quadrantes)", async () => {
    for (const papel of ["ADMIN", "COORDENACAO", "SECRETARIA"]) {
      logado(papel);
      expect((await pedir(eventoId, "pdf")).status, papel).toBe(200);
      expect((await pedir(eventoId, "xlsx")).status, papel).toBe(200);
    }
  });

  it("PDF: tipo certo, baixa por padrão e abre no navegador com ?ver=1, com a página de grupos do ano do evento", async () => {
    logado();
    const baixar = await pedir(eventoId, "pdf");
    expect(baixar.headers.get("content-type")).toBe("application/pdf");
    expect(baixar.headers.get("content-disposition")).toMatch(/^attachment; filename="Quadrante_Cenaculao_\w+_\d{4}-\d{2}-\d{2}\.pdf"$/);
    expect(baixar.headers.get("cache-control")).toBe("no-store");
    const pdf = await PDFDocument.load(new Uint8Array(await baixar.arrayBuffer()));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(2); // quadrante + "Grupos – 2027" (o banco de testes tem muitos grupos de outros testes)

    const ver = await pedir(eventoId, "pdf", "?ver=1");
    expect(ver.headers.get("content-disposition")).toMatch(/^inline;/);

    const semGrupos = await pedir(eventoId, "pdf", "?grupos=0");
    expect((await PDFDocument.load(new Uint8Array(await semGrupos.arrayBuffer()))).getPageCount()).toBe(1);
  });

  it("Excel: tipo certo, aba do quadrante e aba dos grupos de 2027 com a coordenação; ?grupos=0 tira a aba", async () => {
    logado();
    const r = await pedir(eventoId, "xlsx");
    expect(r.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(r.headers.get("content-disposition")).toMatch(/\.xlsx"$/);
    const arquivos = lerZip(Buffer.from(await r.arrayBuffer()));
    expect(arquivos["xl/workbook.xml"]).toContain("Quadrante");
    expect(arquivos["xl/workbook.xml"]).toContain("Grupos 2027");
    expect(arquivos["xl/sharedStrings.xml"]).toContain(`M${sufixo} Ana Exportada`.toUpperCase());
    expect(arquivos["xl/sharedStrings.xml"]).toContain(`G${sufixo} Gabaon`);

    const sem = lerZip(Buffer.from(await (await pedir(eventoId, "xlsx", "?grupos=0")).arrayBuffer()));
    expect(sem["xl/workbook.xml"]).not.toContain("Grupos 2027");
  });

  it("evento sem quadrante, evento inexistente e formato desconhecido: 404", async () => {
    logado();
    expect((await pedir(semQuadranteId, "pdf")).status).toBe(404);
    expect((await pedir("nao-existe", "xlsx")).status).toBe(404);
    expect((await pedir(eventoId, "docx")).status).toBe(404);
  });
});
