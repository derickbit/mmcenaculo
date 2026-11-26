import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { aniversarioCurto, nomeDoArquivoDoQuadrante, prepararExportacao, textoSobre, tituloDaFaixa, type QuadranteParaExportar } from "./quadrante-export";
import { gerarPdfDoQuadrante } from "./quadrante-pdf";
import { abasDoQuadrante, gerarXlsxDoQuadrante } from "./quadrante-xlsx";
import { lerZip } from "./lerZipParaTestes";
import type { Pessoa } from "./quadrantes-regras";

const pessoa = (nome: string, extra: Partial<Pessoa> = {}): Pessoa => ({
  nome, telefone: "(53) 99999-8888", email: "a@x.com", cidade: "Pelotas", dataNascimento: new Date("1990-05-20T00:00:00Z"), cenaculoFeito: 83, origem: "MEMBRO", ...extra,
});

const quadrante = (tipo: "CENACULO" | "CENACULAO" = "CENACULAO", extra: Partial<QuadranteParaExportar> = {}): QuadranteParaExportar => ({
  tipo,
  evento: { nome: "Cenaculão 2026", dataInicio: new Date("2026-12-12T12:00:00Z") },
  secoes: [
    { bloco: null, nome: "Orientador Espiritual", cor: "#4b5563", tipo: "ORIENTADOR", linhas: [{ funcao: null, pessoa: pessoa("Pe. Marcelo", { origem: "MANUAL" }) }] },
    { bloco: null, nome: "Conselho Gestor", cor: "#4b5563", tipo: "EQUIPE", linhas: [{ funcao: "Coordenação", pessoa: pessoa("Ana da Silva") }, { funcao: null, pessoa: pessoa("Bia", { telefone: null, cenaculoFeito: null, dataNascimento: null }) }] },
    { bloco: null, nome: "Luz do Céu", cor: "#dc2626", tipo: "GRUPO", linhas: [] },
  ],
  ...extra,
});

describe("preparo da exportação", () => {
  it("colunas do Cenaculão: nome, telefone, aniversário, Cenáculo; nome em maiúsculas, aniversário dia/mês", () => {
    const m = prepararExportacao(quadrante());
    expect(m.colunas.map((c) => c.rotulo)).toEqual(["Nome", "Telefone", "Aniversário", "Cenáculo"]);
    expect(m.blocos[1].secoes[0].linhas[0].celulas).toEqual(["ANA DA SILVA", "(53) 99999-8888", "20/mai", "83"]);
    expect(m.blocos[1].secoes[0].linhas[1].celulas).toEqual(["BIA", "", "", ""]); // sem dado: vazio
    expect(m.blocos[1].secoes[0].linhas[0].funcao).toBe("Coordenação");
    expect(m.titulo).toBe("Cenaculão 2026");
    expect(m.subtitulo).toBe("Cenaculão · 12/12/2026");
  });

  it("colunas do Cenáculo: nome, telefone, cidade, e-mail, aniversário", () => {
    const m = prepararExportacao(quadrante("CENACULO"));
    expect(m.colunas.map((c) => c.rotulo)).toEqual(["Nome", "Telefone", "Cidade", "E-mail", "Aniversário"]);
    expect(m.blocos[1].secoes[0].linhas[0].celulas).toEqual(["ANA DA SILVA", "(53) 99999-8888", "Pelotas", "a@x.com", "20/mai"]);
  });

  it("faixas: maiúsculas, e os grupos do retiro levam 'Grupo:' (sem repetir quando o nome já começa com Grupo)", () => {
    expect(tituloDaFaixa({ nome: "Luz do Céu", tipo: "GRUPO" })).toBe("Grupo: LUZ DO CÉU");
    expect(tituloDaFaixa({ nome: "Grupo 1", tipo: "GRUPO" })).toBe("GRUPO 1");
    expect(tituloDaFaixa({ nome: "Conselho Gestor", tipo: "EQUIPE" })).toBe("CONSELHO GESTOR");
  });

  it("seções seguidas do mesmo bloco ficam sob um título só", () => {
    const m = prepararExportacao(
      quadrante("CENACULO", {
        secoes: [
          { bloco: "Equipe II – Contato", nome: "Coordenação", cor: "#0f766e", tipo: "EQUIPE", linhas: [] },
          { bloco: "Equipe II – Contato", nome: "Sineteira", cor: "#0f766e", tipo: "EQUIPE", linhas: [] },
          { bloco: "Grupos", nome: "Grupo 1", cor: "#7c3aed", tipo: "GRUPO", linhas: [] },
        ],
      })
    );
    expect(m.blocos.map((b) => [b.titulo, b.secoes.length])).toEqual([["Equipe II – Contato", 2], ["Grupos", 1]]);
  });

  it("página de grupos: dia/horário, local e coordenadores com fone e e-mail, com 'A combinar' quando falta", () => {
    const m = prepararExportacao(quadrante(), {
      ano: 2026,
      grupos: [
        { nome: "Salve Maria", dia: "Quarta-feira", horario: "19h30", local: "Igreja", coordenadores: [{ nome: "Daiane", telefone: "(53) 98114-9831", email: "d@x.com" }, { nome: "Francisco" }] },
        { nome: "Gabaon", dia: null, horario: null, local: null, coordenadores: [] },
      ],
    });
    expect(m.grupos).toEqual({
      ano: 2026,
      lista: [
        { nome: "Salve Maria", quando: "Quarta-feira às 19h30", local: "Igreja", coordenadores: [{ nome: "Daiane", fone: "(53) 98114-9831", email: "d@x.com" }, { nome: "Francisco", fone: "", email: "" }] },
        { nome: "Gabaon", quando: "A combinar", local: "A combinar", coordenadores: [] },
      ],
    });
    expect(prepararExportacao(quadrante()).grupos).toBeNull();
  });

  it("aniversário curto, nome do arquivo e cor do texto", () => {
    expect(aniversarioCurto(new Date("1990-01-05T00:00:00Z"))).toBe("05/jan");
    expect(aniversarioCurto(new Date("2000-12-31T00:00:00Z"))).toBe("31/dez");
    expect(aniversarioCurto(null)).toBe("");
    expect(nomeDoArquivoDoQuadrante("Cenaculão 2026 / São José", "pdf", new Date("2026-10-22T02:30:00Z"))).toBe("Quadrante_Cenaculao_2026_Sao_Jose_2026-10-21.pdf");
    expect(textoSobre("#facc15")).toBe("#1f2937"); // amarelo pede letra escura
    expect(textoSobre("#1e3a8a")).toBe("#ffffff");
    expect(textoSobre("invalida")).toBe("#ffffff");
  });
});

describe("PDF do quadrante", () => {
  it("gera um PDF válido de A4 com o título e a página de grupos", async () => {
    const modelo = prepararExportacao(quadrante(), { ano: 2026, grupos: [{ nome: "Gabaon", dia: null, horario: null, local: null, coordenadores: [] }] });
    const bytes = await gerarPdfDoQuadrante(modelo);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getTitle()).toBe("Quadrante – Cenaculão 2026");
    expect(pdf.getPageCount()).toBe(2); // o quadrante + a página de grupos
    const { width, height } = pdf.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);
  });

  it("sem a página de grupos, fica só o quadrante", async () => {
    const pdf = await PDFDocument.load(await gerarPdfDoQuadrante(prepararExportacao(quadrante())));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("lista longa continua nas páginas seguintes", async () => {
    const muitas = Array.from({ length: 120 }, (_, i) => ({ funcao: null, pessoa: pessoa(`Pessoa ${i}`) }));
    const q = quadrante("CENACULAO", { secoes: [{ bloco: null, nome: "Grupo grande", cor: "#2f80c9", tipo: "GRUPO", linhas: muitas }] });
    const pdf = await PDFDocument.load(await gerarPdfDoQuadrante(prepararExportacao(q)));
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(3);
  });

  it("não quebra com letras que a fonte padrão não tem (emoji, outros alfabetos) nem com nomes enormes", async () => {
    const q = quadrante("CENACULO", {
      secoes: [{ bloco: "Equipe", nome: "Teste", cor: "#123456", tipo: "EQUIPE", linhas: [{ funcao: "Função muito longa ".repeat(5), pessoa: pessoa("Ana 😀 Ωmega " + "Sobrenome ".repeat(20), { email: "e".repeat(200) + "@x.com" }) }] }],
    });
    const bytes = await gerarPdfDoQuadrante(prepararExportacao(q));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it("logo inválido não derruba a geração", async () => {
    const bytes = await gerarPdfDoQuadrante(prepararExportacao(quadrante()), new Uint8Array([1, 2, 3]));
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("quadrante sem ninguém também sai (faixas vazias)", async () => {
    const q = quadrante("CENACULO", { secoes: [{ bloco: "Equipe", nome: "Vaga", cor: "#123456", tipo: "EQUIPE", linhas: [] }] });
    expect((await PDFDocument.load(await gerarPdfDoQuadrante(prepararExportacao(q)))).getPageCount()).toBe(1);
  });
});

describe("Excel do quadrante", () => {
  it("uma aba com as faixas coloridas e uma aba de grupos (se pedida)", async () => {
    const modelo = prepararExportacao(quadrante(), { ano: 2026, grupos: [{ nome: "Gabaon", dia: "Sexta-feira", horario: "12h", local: "Santuário", coordenadores: [{ nome: "Ana", telefone: "(53) 99999-1111", email: "ana@x.com" }] }] });
    expect(abasDoQuadrante(modelo).map((a) => a.nome)).toEqual(["Quadrante", "Grupos 2026"]);
    expect(abasDoQuadrante(prepararExportacao(quadrante())).map((a) => a.nome)).toEqual(["Quadrante"]);

    const arquivos = lerZip(await gerarXlsxDoQuadrante(modelo));
    const estilos = arquivos["xl/styles.xml"];
    expect(estilos).toContain("FFDC2626"); // a cor da faixa do grupo Luz do Céu
    expect(estilos).toContain("FF4B5563"); // e a cinza das seções básicas
    expect(arquivos["xl/sharedStrings.xml"]).toContain("GRUPO: LUZ DO CÉU".replace("GRUPO", "Grupo"));
    expect(arquivos["xl/sharedStrings.xml"]).toContain("ANA DA SILVA");
    expect(arquivos["xl/sharedStrings.xml"]).toContain("Santuário");
  });

  it("nome vindo do cadastro nunca vira fórmula", async () => {
    const q = quadrante("CENACULAO", { secoes: [{ bloco: null, nome: "Serviçais", cor: "#4b5563", tipo: "SERVICAIS", linhas: [{ funcao: "=1+1", pessoa: pessoa("=HYPERLINK(\"http://x\")", { telefone: "+55 53 99999-9999" }) }] }] });
    const arquivos = lerZip(await gerarXlsxDoQuadrante(prepararExportacao(q)));
    expect(arquivos["xl/worksheets/sheet1.xml"]).not.toContain("<f");
    expect(arquivos["xl/sharedStrings.xml"]).toContain("=HYPERLINK");
  });
});
