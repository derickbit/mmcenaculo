// Preparo do quadrante para exportar (PDF e Excel): transforma o que a tela mostra em um modelo simples de linhas e faixas.
// Sem banco e sem bibliotecas de arquivo, para ser fácil de testar. O desenho do PDF e do Excel fica em quadrante-pdf.ts e quadrante-xlsx.ts.
import { COLUNAS, ROTULO_COLUNA, ROTULO_TIPO, type Coluna, type Pessoa, type TipoQuadrante } from "./quadrantes-regras";

export type SecaoParaExportar = {
  bloco: string | null;
  nome: string;
  cor: string;
  tipo: string;
  linhas: { funcao: string | null; pessoa: Pessoa }[];
};

export type QuadranteParaExportar = {
  tipo: TipoQuadrante;
  evento: { nome: string; dataInicio: Date };
  secoes: SecaoParaExportar[];
};

export type CoordenadorDaPagina = { nome: string; telefone?: string | null; email?: string | null };
export type GrupoDaPagina = { nome: string; dia: string | null; horario: string | null; local: string | null; coordenadores: CoordenadorDaPagina[] };

export type ModeloExportacao = {
  titulo: string;
  subtitulo: string;
  colunas: { id: Coluna; rotulo: string }[];
  blocos: {
    titulo: string | null;
    secoes: { titulo: string; cor: string; linhas: { celulas: string[]; funcao: string | null }[] }[];
  }[];
  // Página extra com os grupos pós-cenáculo e os coordenadores do ano (opcional).
  grupos: { ano: number; lista: { nome: string; quando: string; local: string; coordenadores: { nome: string; fone: string; email: string }[] }[] } | null;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// "20/mai": só dia e mês, como no quadrante impresso. As datas de nascimento ficam em UTC, à meia-noite.
export function aniversarioCurto(data: Date | null | undefined): string {
  if (!data) return "";
  const iso = data.toISOString();
  return `${Number(iso.slice(8, 10)).toString().padStart(2, "0")}/${MESES[Number(iso.slice(5, 7)) - 1]}`;
}

const maiusculas = (s: string) => s.toLocaleUpperCase("pt-BR");

export function valorDaCelula(coluna: Coluna, p: Pessoa): string {
  switch (coluna) {
    case "nome": return maiusculas(p.nome);
    case "telefone": return p.telefone ?? "";
    case "cidade": return p.cidade ?? "";
    case "email": return p.email ?? "";
    case "aniversario": return aniversarioCurto(p.dataNascimento);
    case "cenaculo": return p.cenaculoFeito ? String(p.cenaculoFeito) : "";
  }
}

// Título da faixa: em maiúsculas, e os grupos do retiro levam "Grupo:" na frente, como no impresso.
export const tituloDaFaixa = (s: { nome: string; tipo: string }) =>
  s.tipo === "GRUPO" && !/^grupo(\s|$)/i.test(s.nome) ? `Grupo: ${maiusculas(s.nome)}` : maiusculas(s.nome);

// "Quarta-feira às 19h30", como no documento dos grupos.
export function quandoDoGrupo(g: { dia: string | null; horario: string | null }): string {
  if (g.dia && g.horario) return `${g.dia} às ${g.horario}`;
  return g.dia || g.horario || "A combinar";
}

export function prepararExportacao(q: QuadranteParaExportar, grupos?: { ano: number; grupos: GrupoDaPagina[] } | null): ModeloExportacao {
  const colunas = COLUNAS[q.tipo].map((id) => ({ id, rotulo: ROTULO_COLUNA[id] }));

  // Seções seguidas do mesmo bloco ficam sob o mesmo título.
  const blocos: ModeloExportacao["blocos"] = [];
  for (const s of q.secoes) {
    const secao = {
      titulo: tituloDaFaixa(s),
      cor: s.cor,
      linhas: s.linhas.map((l) => ({ celulas: colunas.map((c) => valorDaCelula(c.id, l.pessoa)), funcao: l.funcao })),
    };
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && s.bloco !== null && ultimo.titulo === s.bloco) ultimo.secoes.push(secao);
    else blocos.push({ titulo: s.bloco, secoes: [secao] });
  }

  return {
    titulo: q.evento.nome,
    subtitulo: `${ROTULO_TIPO[q.tipo]} · ${q.evento.dataInicio.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
    colunas,
    blocos,
    grupos: grupos
      ? {
          ano: grupos.ano,
          lista: grupos.grupos.map((g) => ({
            nome: g.nome,
            quando: quandoDoGrupo(g),
            local: g.local || "A combinar",
            coordenadores: g.coordenadores.map((c) => ({ nome: c.nome, fone: c.telefone ?? "", email: c.email ?? "" })),
          })),
        }
      : null,
  };
}

// Nome do arquivo: sem acentos nem símbolos (mesma regra das planilhas).
export function nomeDoArquivoDoQuadrante(titulo: string, extensao: "pdf" | "xlsx", agora: Date = new Date()): string {
  const limpo = titulo.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const dia = agora.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return `Quadrante_${limpo || "evento"}_${dia}.${extensao}`;
}

// Texto escuro ou claro sobre a cor da faixa, conforme o brilho dela (amarelo pede letra escura).
export function textoSobre(corHex: string): "#ffffff" | "#1f2937" {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(corHex);
  if (!m) return "#ffffff";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.62 ? "#1f2937" : "#ffffff";
}
