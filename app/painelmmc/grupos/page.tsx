import { exigirGestaoPagina } from "@/lib/auth";
import { anosDisponiveis, listarGrupos, listarMembrosParaCoordenar } from "@/lib/grupos";
import { anoAtualNoBrasil, lerAno } from "@/lib/grupos-regras";
import GerenciadorGrupos from "./GerenciadorGrupos";

export const revalidate = 0;

export default async function GruposPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  // Só admin e coordenação: a secretaria que digitar o endereço volta para as inscrições.
  await exigirGestaoPagina();

  const { ano: anoDaUrl } = await searchParams;
  const ano = lerAno(anoDaUrl) ?? anoAtualNoBrasil();

  const [grupos, anos, membros] = await Promise.all([listarGrupos(ano), anosDisponiveis(), listarMembrosParaCoordenar()]);

  return (
    <div className="max-w-6xl mx-auto w-full pb-20">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-cenaculo-blue">Grupos pós-cenáculo</h1>
        <p className="text-gray-600 mt-2">
          Os grupos de oração da comunidade (Salve Maria, Gabaon...) e quem os coordena em cada ano. Esses dados alimentam a frequência e o
          quadrante. Não são os grupos internos do retiro, que se montam no próprio quadrante.
        </p>
      </div>

      <GerenciadorGrupos grupos={grupos} anos={anos} ano={ano} membros={membros} />
    </div>
  );
}
