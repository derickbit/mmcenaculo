import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { textoSobre, type ModeloExportacao } from "./quadrante-export";

// Desenho do quadrante em PDF (A4, retrato): faixas coloridas por seção, cabeçalho de colunas repetido em cada página e, no fim, a
// página opcional "Grupos – ANO". Usa só as fontes padrão do PDF (Helvetica), então não depende de arquivos de fonte no servidor.

const A4 = { largura: 595.28, altura: 841.89 };
const MARGEM = 36;
const LARGURA_UTIL = A4.largura - MARGEM * 2;
const ALTURA_LINHA = 13.5;
const ALTURA_FAIXA = 17;
const TOPO_UTIL = A4.altura - MARGEM;
const BASE_UTIL = MARGEM + 22; // deixa espaço para o rodapé

const TAMANHO = 8.6;

// Larguras relativas de cada coluna (somam 1).
const LARGURA_RELATIVA: Record<string, number> = { nome: 0.3, telefone: 0.16, cidade: 0.15, email: 0.25, aniversario: 0.14, cenaculo: 0.1 };

function hex(cor: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cor);
  if (!m) return rgb(0.12, 0.23, 0.54);
  return rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
}

export async function gerarPdfDoQuadrante(modelo: ModeloExportacao, logoPng?: Uint8Array | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Quadrante – ${modelo.titulo}`);
  pdf.setProducer("Movimento Mariano Cenáculo");
  pdf.setCreator("Movimento Mariano Cenáculo");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  if (logoPng) {
    try {
      logo = await pdf.embedPng(logoPng);
    } catch {
      logo = null; // logo inválido: o PDF sai sem ele
    }
  }

  // Texto que a fonte padrão não sabe desenhar (emoji, letras de outros alfabetos) troca por "?", em vez de derrubar a geração.
  const caracteres = new Set(normal.getCharacterSet());
  const seguro = (t: string) =>
    Array.from(t.normalize("NFC"))
      .map((ch) => {
        if (caracteres.has(ch.codePointAt(0)!)) return ch;
        const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
        return base.length === 1 && caracteres.has(base.codePointAt(0)!) ? base : "?";
      })
      .join("");

  const cabem = (texto: string, fonte: PDFFont, tamanho: number, largura: number) => {
    const t = seguro(texto);
    if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return t;
    let corte = t;
    while (corte.length > 1 && fonte.widthOfTextAtSize(corte + "...", tamanho) > largura) corte = corte.slice(0, -1);
    return corte.trimEnd() + "...";
  };

  // ---------- estado de página ----------
  const paginas: PDFPage[] = [];
  let pagina!: PDFPage;
  let y = 0;

  const somas = modelo.colunas.reduce((s, c) => s + (LARGURA_RELATIVA[c.id] ?? 0.15), 0);
  const larguras = modelo.colunas.map((c) => ((LARGURA_RELATIVA[c.id] ?? 0.15) / somas) * LARGURA_UTIL);
  const xs = larguras.map((_, i) => MARGEM + larguras.slice(0, i).reduce((s, l) => s + l, 0));

  function cabecalhoDeColunas() {
    modelo.colunas.forEach((c, i) => {
      pagina.drawText(seguro(c.rotulo.toLocaleUpperCase("pt-BR")), { x: xs[i] + (i === 0 ? 6 : 0), y: y - 10, size: 8, font: negrito, color: rgb(0.25, 0.25, 0.25) });
    });
    y -= 17;
  }

  function novaPagina(comColunas = true) {
    pagina = pdf.addPage([A4.largura, A4.altura]);
    paginas.push(pagina);
    y = TOPO_UTIL;
    if (comColunas) cabecalhoDeColunas();
  }

  const garantir = (altura: number, comColunas = true) => {
    if (y - altura < BASE_UTIL) novaPagina(comColunas);
  };

  // ---------- título (só na primeira página) ----------
  novaPagina(false);
  pagina.drawText(seguro(modelo.titulo), { x: MARGEM, y: y - 14, size: 15, font: negrito, color: rgb(0.1, 0.12, 0.45) });
  pagina.drawText(seguro(`Quadrante · ${modelo.subtitulo}`), { x: MARGEM, y: y - 28, size: 9, font: normal, color: rgb(0.4, 0.4, 0.4) });
  y -= 40;
  cabecalhoDeColunas();

  // ---------- faixas e linhas ----------
  function faixa(titulo: string, cor: string) {
    pagina.drawRectangle({ x: MARGEM, y: y - ALTURA_FAIXA, width: LARGURA_UTIL, height: ALTURA_FAIXA, color: hex(cor) });
    pagina.drawText(cabem(titulo, negrito, 9.5, LARGURA_UTIL - 12), { x: MARGEM + 6, y: y - 12, size: 9.5, font: negrito, color: hex(textoSobre(cor)) });
    y -= ALTURA_FAIXA + 3;
  }

  for (const bloco of modelo.blocos) {
    if (bloco.titulo) {
      garantir(22 + ALTURA_FAIXA + ALTURA_LINHA * 2);
      y -= 6;
      pagina.drawText(seguro(bloco.titulo), { x: MARGEM, y: y - 11, size: 11, font: negrito, color: rgb(0.15, 0.15, 0.15) });
      y -= 18;
    }
    for (const secao of bloco.secoes) {
      // a faixa nunca fica sozinha no fim da página: leva pelo menos a primeira pessoa junto
      garantir(ALTURA_FAIXA + 3 + (secao.linhas.length > 0 ? ALTURA_LINHA : 0));
      y -= 4;
      faixa(secao.titulo, secao.cor);
      for (const linha of secao.linhas) {
        if (y - ALTURA_LINHA < BASE_UTIL) {
          novaPagina();
          faixa(`${secao.titulo} (continuação)`, secao.cor);
        }
        linha.celulas.forEach((valor, i) => {
          const x = xs[i] + (i === 0 ? 6 : 0);
          const largura = larguras[i] - (i === 0 ? 10 : 6);
          if (i === 0 && linha.funcao) {
            // a função (monitor, coordenação...) vai em cinza, logo depois do nome
            const nome = cabem(valor, normal, TAMANHO, largura);
            pagina.drawText(nome, { x, y: y - 10, size: TAMANHO, font: normal, color: rgb(0.1, 0.1, 0.1) });
            const usado = normal.widthOfTextAtSize(nome, TAMANHO) + 5;
            const funcao = seguro(`(${linha.funcao})`);
            if (usado + normal.widthOfTextAtSize(funcao, 7.4) <= largura) {
              // só aparece inteira: uma função cortada pela metade confunde mais do que ajuda
              pagina.drawText(funcao, { x: x + usado, y: y - 10, size: 7.4, font: normal, color: rgb(0.45, 0.45, 0.45) });
            }
            return;
          }
          pagina.drawText(cabem(valor, normal, TAMANHO, largura), { x, y: y - 10, size: TAMANHO, font: normal, color: rgb(0.1, 0.1, 0.1) });
        });
        y -= ALTURA_LINHA;
      }
      y -= 4;
    }
  }

  // ---------- página "Grupos – ANO": tabela como no documento (grupo, dia e local, coordenadores, fones, e-mail) ----------
  if (modelo.grupos) {
    const cinza = rgb(0.55, 0.55, 0.6);
    const colunasG = [
      { rotulo: "GRUPO", largura: 78 },
      { rotulo: "DIA", largura: 112 },
      { rotulo: "COORD.", largura: 130 },
      { rotulo: "FONES", largura: 78 },
      { rotulo: "E-MAIL", largura: LARGURA_UTIL - 78 - 112 - 130 - 78 },
    ];
    const xg = colunasG.map((_, k) => MARGEM + colunasG.slice(0, k).reduce((t, col) => t + col.largura, 0));
    const ALTURA_COORD = 26;

    // Quebra o texto em até 2 linhas (a segunda termina com "..." se ainda não couber).
    const quebrar = (texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] => {
      const t = seguro(texto);
      if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return [t];
      const palavras = t.split(" ");
      let primeira = "";
      while (palavras.length > 0 && fonte.widthOfTextAtSize(`${primeira} ${palavras[0]}`.trim(), tamanho) <= largura) primeira = `${primeira} ${palavras.shift()}`.trim();
      if (primeira === "") return [cabem(t, fonte, tamanho, largura)];
      return [primeira, cabem(palavras.join(" "), fonte, tamanho, largura)];
    };

    const cabecalhoGrupos = (titulo: string, tamanho: number) => {
      pagina.drawText(seguro(titulo), { x: MARGEM, y: y - tamanho, size: tamanho, font: negrito, color: rgb(0.1, 0.12, 0.45) });
      y -= tamanho + 16;
      pagina.drawRectangle({ x: MARGEM, y: y - 16, width: LARGURA_UTIL, height: 16, color: rgb(0.1, 0.12, 0.45) });
      colunasG.forEach((col, k) => pagina.drawText(col.rotulo, { x: xg[k] + 5, y: y - 11, size: 8, font: negrito, color: rgb(1, 1, 1) }));
      y -= 16;
    };

    novaPagina(false);
    cabecalhoGrupos(`GRUPOS – ${modelo.grupos.ano}`, 18);

    for (const g of modelo.grupos.lista) {
      const coordenadores = g.coordenadores.length > 0 ? g.coordenadores : [{ nome: "A definir", fone: "", email: "" }];
      const altura = Math.max(coordenadores.length * ALTURA_COORD, 44);
      if (y - altura < BASE_UTIL) {
        novaPagina(false);
        cabecalhoGrupos(`GRUPOS – ${modelo.grupos.ano} (continuação)`, 11);
      }
      const topo = y;
      // moldura do grupo e divisórias das colunas
      pagina.drawRectangle({ x: MARGEM, y: topo - altura, width: LARGURA_UTIL, height: altura, borderColor: cinza, borderWidth: 0.7 });
      for (let k = 1; k < colunasG.length; k++) {
        pagina.drawLine({ start: { x: xg[k], y: topo }, end: { x: xg[k], y: topo - altura }, thickness: 0.7, color: cinza });
      }
      const meio = topo - altura / 2;
      const nomeLinhas = quebrar(g.nome, negrito, 9, colunasG[0].largura - 8);
      nomeLinhas.forEach((linha, k) => pagina.drawText(linha, { x: xg[0] + 5, y: meio + (nomeLinhas.length - 1) * 5.5 - k * 11 - 3, size: 9, font: negrito, color: rgb(0.1, 0.1, 0.1) }));
      const localTexto = g.local.toLowerCase().startsWith("local") ? g.local : `Local: ${g.local}`;
      const localLinhas = quebrar(localTexto, normal, 7.6, colunasG[1].largura - 8);
      const blocoAlt = 11 + localLinhas.length * 9.5;
      const base = meio + blocoAlt / 2;
      pagina.drawText(cabem(g.quando, normal, 8.4, colunasG[1].largura - 8), { x: xg[1] + 5, y: base - 8, size: 8.4, font: normal, color: rgb(0.1, 0.1, 0.1) });
      localLinhas.forEach((linha, k) => pagina.drawText(linha, { x: xg[1] + 5, y: base - 18 - k * 9.5, size: 7.6, font: normal, color: rgb(0.35, 0.35, 0.35) }));
      coordenadores.forEach((co, n) => {
        const linhaTopo = topo - n * ALTURA_COORD;
        if (n > 0) pagina.drawLine({ start: { x: xg[2], y: linhaTopo }, end: { x: MARGEM + LARGURA_UTIL, y: linhaTopo }, thickness: 0.5, color: cinza });
        const texto = (t: string, k: number) => pagina.drawText(cabem(t, normal, 8, colunasG[k].largura - 8), { x: xg[k] + 5, y: linhaTopo - 16, size: 8, font: normal, color: rgb(0.1, 0.1, 0.1) });
        texto(co.nome, 2);
        texto(co.fone, 3);
        texto(co.email, 4);
      });
      y -= altura;
    }
    if (modelo.grupos.lista.length === 0) {
      pagina.drawText("Nenhum grupo ativo cadastrado.", { x: MARGEM, y: y - 14, size: 10, font: normal, color: rgb(0.4, 0.4, 0.4) });
    }
  }

  // ---------- rodapé em todas as páginas ----------
  const total = paginas.length;
  paginas.forEach((p, i) => {
    p.drawLine({ start: { x: MARGEM, y: MARGEM + 16 }, end: { x: A4.largura - MARGEM, y: MARGEM + 16 }, thickness: 0.6, color: rgb(0.75, 0.75, 0.75) });
    const texto = seguro(`Movimento Mariano Cenáculo · A Jesus por Maria   |   Página ${i + 1} de ${total}`);
    p.drawText(texto, { x: MARGEM, y: MARGEM + 4, size: 7.5, font: normal, color: rgb(0.45, 0.45, 0.45) });
    if (logo) {
      const alt = 22;
      const larg = (logo.width / logo.height) * alt;
      p.drawImage(logo, { x: A4.largura - MARGEM - larg, y: MARGEM - 4, width: larg, height: alt });
    }
  });

  return pdf.save();
}
