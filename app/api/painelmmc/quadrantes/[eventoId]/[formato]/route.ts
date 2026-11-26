import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { lerSessao } from "@/lib/auth";
import { listarGrupos } from "@/lib/grupos";
import { anoAtualNoBrasil } from "@/lib/grupos-regras";
import { obterQuadrante } from "@/lib/quadrantes";
import { nomeDoArquivoDoQuadrante, prepararExportacao } from "@/lib/quadrante-export";
import { gerarPdfDoQuadrante } from "@/lib/quadrante-pdf";
import { gerarXlsxDoQuadrante } from "@/lib/quadrante-xlsx";
import { TIPO_XLSX } from "@/lib/planilha";

// Exportação do quadrante, gerada aqui no servidor depois de conferir o login (os três cargos podem):
//   /api/painelmmc/quadrantes/{eventoId}/pdf              baixa o PDF com as faixas coloridas
//   /api/painelmmc/quadrantes/{eventoId}/pdf?ver=1        abre o PDF no navegador (para conferir antes de baixar)
//   /api/painelmmc/quadrantes/{eventoId}/xlsx             baixa o Excel formatado
//   ...?grupos=0                                          tira a página/aba "Grupos – ANO" (coordenadores do ano do evento)

const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });

export async function GET(request: Request, { params }: { params: Promise<{ eventoId: string; formato: string }> }) {
  const sessao = await lerSessao();
  if (!sessao) return erro("Não autorizado", 401);

  const { eventoId, formato } = await params;
  if (formato !== "pdf" && formato !== "xlsx") return erro("Formato desconhecido.", 404);

  const busca = new URL(request.url).searchParams;
  const quadrante = await obterQuadrante(eventoId);
  if (!quadrante) return erro("Quadrante não encontrado.", 404);

  // Os coordenadores são os do ANO do evento (eles mudam todo ano), lidos na hora de exportar.
  let grupos = null;
  if (busca.get("grupos") !== "0") {
    const ano = anoAtualNoBrasil(quadrante.evento.dataInicio);
    const lista = (await listarGrupos(ano)).filter((g) => g.ativo);
    grupos = { ano, grupos: lista.map((g) => ({ nome: g.nome, dia: g.dia, horario: g.horario, local: g.local, coordenadores: g.coordenadores })) };
  }
  const modelo = prepararExportacao(quadrante, grupos);
  const arquivo = nomeDoArquivoDoQuadrante(quadrante.evento.nome, formato);

  if (formato === "xlsx") {
    const planilha = await gerarXlsxDoQuadrante(modelo);
    return new Response(new Uint8Array(planilha), {
      headers: { "Content-Type": TIPO_XLSX, "Content-Disposition": `attachment; filename="${arquivo}"`, "Cache-Control": "no-store" },
    });
  }

  // O logo é opcional: se o arquivo não estiver disponível no servidor, o PDF sai sem ele.
  const logo = await readFile(path.join(process.cwd(), "public", "images", "logo.png")).catch(() => null);
  const pdf = await gerarPdfDoQuadrante(modelo, logo);
  const modo = busca.get("ver") === "1" ? "inline" : "attachment";
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `${modo}; filename="${arquivo}"`, "Cache-Control": "no-store" },
  });
}
