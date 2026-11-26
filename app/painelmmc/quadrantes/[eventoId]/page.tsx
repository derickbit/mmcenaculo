import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirSessaoPagina } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { podeGerir } from "@/lib/papeis";
import { listarCandidatos, obterQuadrante } from "@/lib/quadrantes";
import { COLUNAS, ROTULO_COLUNA, ROTULO_TIPO } from "@/lib/quadrantes-regras";
import { anoAtualNoBrasil } from "@/lib/grupos-regras";
import Exportar from "../Exportar";
import MontagemQuadrante from "../MontagemQuadrante";

export const revalidate = 0;

export default async function QuadrantePage({ params }: { params: Promise<{ eventoId: string }> }) {
  const sessao = await exigirSessaoPagina();
  const gere = podeGerir(sessao.papel); // só admin e coordenação cadastram membros

  const { eventoId } = await params;
  const quadrante = await obterQuadrante(eventoId);
  if (!quadrante) notFound();
  const { membros, inscritos } = await listarCandidatos(quadrante.id);
  const gruposAtivos = gere ? await prisma.grupo.findMany({ where: { ativo: true }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }) : [];

  return (
    <div className="max-w-6xl mx-auto w-full pb-20">
      <Link href="/painelmmc/quadrantes" className="text-sm text-cenaculo-blue underline">&larr; Todos os quadrantes</Link>
      <div className="mt-3 mb-8">
        <h1 className="text-3xl font-extrabold text-cenaculo-blue">Quadrante: {quadrante.evento.nome}</h1>
        <p className="text-gray-600 mt-2">
          Modelo {ROTULO_TIPO[quadrante.tipo]}. Colunas: {COLUNAS[quadrante.tipo].map((c) => ROTULO_COLUNA[c]).join(", ")}. Os dados de membros e inscritos vêm
          da ficha deles (edite lá); quem é de fora do movimento se digita aqui.
        </p>
      </div>

      <Exportar eventoId={quadrante.evento.id} ano={anoAtualNoBrasil(quadrante.evento.dataInicio)} />

      <MontagemQuadrante quadranteId={quadrante.id} tipo={quadrante.tipo} secoes={quadrante.secoes} membros={membros} inscritos={inscritos} podeCadastrarMembro={gere} gruposAtivos={gruposAtivos} />
    </div>
  );
}
