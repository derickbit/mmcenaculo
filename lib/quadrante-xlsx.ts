import writeExcelFile from "write-excel-file/node";
import type { SheetData } from "write-excel-file/node";
import { textoSobre, type ModeloExportacao } from "./quadrante-export";

// Quadrante em Excel: uma aba com o quadrante (faixas coloridas por seção, como no PDF) e, se pedido, uma aba com os grupos do ano.
// Todo texto é gravado como TEXTO (nunca como fórmula), como nas outras planilhas do painel.

const LARGURA_POR_COLUNA: Record<string, number> = { nome: 38, telefone: 18, cidade: 18, email: 32, aniversario: 13, cenaculo: 11 };

export type AbaXlsx = { nome: string; linhas: SheetData; larguras: number[] };

export function abasDoQuadrante(modelo: ModeloExportacao): AbaXlsx[] {
  const n = modelo.colunas.length + 1; // +1: coluna da função
  const vazias = (qtd: number) => Array.from({ length: qtd }, () => null);

  const linhas: SheetData = [
    [{ value: modelo.titulo, fontWeight: "bold", fontSize: 14, columnSpan: n }, ...vazias(n - 1)],
    [{ value: `Quadrante · ${modelo.subtitulo}`, textColor: "#666666", columnSpan: n }, ...vazias(n - 1)],
    [],
    [...modelo.colunas.map((c) => ({ value: c.rotulo.toLocaleUpperCase("pt-BR"), fontWeight: "bold" as const, textColor: "#444444" })), { value: "FUNÇÃO", fontWeight: "bold" as const, textColor: "#444444" }],
  ];

  for (const bloco of modelo.blocos) {
    if (bloco.titulo) {
      linhas.push([], [{ value: bloco.titulo, fontWeight: "bold", fontSize: 12, columnSpan: n }, ...vazias(n - 1)]);
    }
    for (const secao of bloco.secoes) {
      linhas.push([{ value: secao.titulo, fontWeight: "bold", backgroundColor: secao.cor, textColor: textoSobre(secao.cor), columnSpan: n }, ...vazias(n - 1)]);
      for (const l of secao.linhas) {
        linhas.push([...l.celulas.map((value) => ({ value, type: String })), { value: l.funcao ?? "", type: String }]);
      }
    }
  }

  const abas: AbaXlsx[] = [{ nome: "Quadrante", linhas, larguras: [...modelo.colunas.map((c) => LARGURA_POR_COLUNA[c.id] ?? 18), 20] }];

  if (modelo.grupos) {
    const cab = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#1a1d7a", textColor: "#ffffff" });
    abas.push({
      nome: `Grupos ${modelo.grupos.ano}`,
      linhas: [
        [{ value: `GRUPOS – ${modelo.grupos.ano}`, fontWeight: "bold", fontSize: 14, columnSpan: 6 }, null, null, null, null, null],
        [],
        [cab("GRUPO"), cab("DIA"), cab("LOCAL"), cab("COORD."), cab("FONES"), cab("E-MAIL")],
        // uma linha por coordenador (grupo sem coordenador sai com uma linha só)
        ...modelo.grupos.lista.flatMap((g) =>
          (g.coordenadores.length > 0 ? g.coordenadores : [{ nome: "A definir", fone: "", email: "" }]).map((c, i) =>
            [i === 0 ? g.nome : "", i === 0 ? g.quando : "", i === 0 ? g.local : "", c.nome, c.fone, c.email].map((value) => ({ value, type: String }))
          )
        ),
      ],
      larguras: [26, 24, 34, 34, 18, 36],
    });
  }
  return abas;
}

export async function gerarXlsxDoQuadrante(modelo: ModeloExportacao): Promise<Buffer> {
  const abas = abasDoQuadrante(modelo);
  return writeExcelFile(abas.map((a) => ({ data: a.linhas, sheet: a.nome, columns: a.larguras.map((width) => ({ width })) }))).toBuffer();
}
