import Link from "next/link";
import prisma from "@/lib/prisma";
import { exigirSessaoPagina } from "@/lib/auth";
import { ROTULO_TIPO, TIPOS_DE_QUADRANTE, type TipoQuadrante } from "@/lib/quadrantes-regras";
import CriarQuadrante from "./CriarQuadrante";

export const revalidate = 0;

export default async function QuadrantesPage() {
  // Admin, coordenação e secretaria usam os quadrantes; a sessão é conferida no banco.
  await exigirSessaoPagina();

  const eventos = await prisma.evento.findMany({
    where: { tipo: { in: [...TIPOS_DE_QUADRANTE] } },
    orderBy: { dataInicio: "desc" },
    select: { id: true, nome: true, tipo: true, dataInicio: true, quadrante: { select: { id: true, secoes: { select: { _count: { select: { linhas: true } } } } } } },
  });

  return (
    <div className="max-w-4xl mx-auto w-full pb-20">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-cenaculo-blue">Quadrantes</h1>
        <p className="text-gray-600 mt-2">
          A lista de quem serve e de quem faz cada retiro. Os cursistas vêm das inscrições, as equipes vêm dos membros da comunidade e os serviçais de fora do
          movimento se digitam na hora.
        </p>
      </div>

      {eventos.length === 0 ? (
        <p className="text-gray-500">Nenhum Cenáculo ou Cenaculão cadastrado ainda. Crie o evento em Gerenciar Eventos.</p>
      ) : (
        <ul className="space-y-3">
          {eventos.map((e) => {
            const pessoas = e.quadrante?.secoes.reduce((total, s) => total + s._count.linhas, 0) ?? 0;
            return (
              <li key={e.id} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-gray-800">{e.nome}</p>
                  <p className="text-xs text-gray-500">
                    {ROTULO_TIPO[e.tipo as TipoQuadrante]} · {e.dataInicio.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    {e.quadrante ? ` · ${pessoas} pessoa(s) no quadrante` : " · sem quadrante"}
                  </p>
                </div>
                {e.quadrante ? (
                  <Link href={`/painelmmc/quadrantes/${e.id}`} className="bg-cenaculo-blue text-white font-bold text-sm px-4 py-2 rounded hover:bg-[#1a1d7a] transition">
                    Abrir quadrante
                  </Link>
                ) : (
                  <CriarQuadrante eventoId={e.id} nomeDoEvento={e.nome} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
