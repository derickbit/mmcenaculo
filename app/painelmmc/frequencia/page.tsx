import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import PainelAbasFrequencia from "./PainelAbasFrequencia";
import { exigirGestao, exigirGestaoPagina } from "@/lib/auth";
import { criarMembro, editarMembro } from "@/lib/membros";
import { entradaDoFormulario } from "@/lib/membros-regras";
import type { DadosEdicaoMembro, RespostaEdicaoMembro } from "./EditarMembro";

export const revalidate = 0;

export default async function FrequenciaPage() {
  // A página mostra dados da coordenação: confere a sessão no banco (conta ativa), sem depender só do proxy.
  await exigirGestaoPagina();

  const membrosDoBanco = await prisma.membro.findMany({
    orderBy: { nome: 'asc' },
    include: {
      presencas: { include: { atividade: true } },
      grupos: { include: { grupo: { select: { id: true, nome: true } } } },
    }
  });
  // Para a tela, cada membro leva a lista simples dos grupos dele ({ id, nome }), em ordem alfabética.
  const membros = membrosDoBanco.map(({ grupos, ...m }) => ({
    ...m,
    grupos: grupos.map((g) => g.grupo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  }));

  const atividades = await prisma.atividade.findMany({
    orderBy: { data: 'desc' }
  });

  // Todos os grupos (a tela usa os ativos para a chamada e o cadastro, e todos nos relatórios do histórico).
  const grupos = await prisma.grupo.findMany({
    orderBy: { nome: 'asc' },
    select: { id: true, nome: true, ativo: true },
  });

  // Cadastro de membro: as regras (dados, grupos ativos, nome repetido ou parecido) ficam em lib/membros.
  async function cadastrarMembro(formData: FormData) {
    "use server";
    await exigirGestao();
    // Os grupos marcados chegam como ids da tabela de grupos (um membro pode estar em vários).
    const r = await criarMembro(entradaDoFormulario(formData), formData.getAll("grupo") as string[]);
    if (!r.ok) return { erro: r.mensagem };
    revalidatePath("/painelmmc/frequencia");
    return { sucesso: true };
  }

  // Edição dos dados e dos grupos de um membro já cadastrado.
  async function editarMembroAcao(id: string, dados: DadosEdicaoMembro, grupoIds: string[]): Promise<RespostaEdicaoMembro> {
    "use server";
    await exigirGestao();
    const r = await editarMembro(id, dados, grupoIds);
    if (!r.ok) return { ok: false, erros: r.erros && Object.keys(r.erros).length > 0 ? (r.erros as Record<string, string>) : { _geral: r.mensagem } };
    revalidatePath("/painelmmc/frequencia");
    revalidatePath("/painelmmc/grupos");
    return { ok: true };
  }

  async function cadastrarAtividade(formData: FormData) {
    "use server";
    await exigirGestao();
    const nome = formData.get("nome") as string;
    const data = new Date(formData.get("data") as string);
    if (!nome) return;
    await prisma.atividade.create({ data: { nome, data } });
    revalidatePath("/painelmmc/frequencia");
  }

  // 🔴 AÇÃO ATUALIZADA: Proteção blindada contra presenças duplicadas
  async function salvarChamada(atividadeId: string, listaMembrosPresentes: string[], listaMembrosFiltrados: string[]) {
    "use server";
    await exigirGestao();
    if (!atividadeId) return;

    await prisma.presenca.deleteMany({
      where: { atividadeId, membroId: { in: listaMembrosFiltrados } }
    });

    if (listaMembrosPresentes.length > 0) {
      await prisma.presenca.createMany({
        data: listaMembrosPresentes.map(membroId => ({
          atividadeId,
          membroId
        })),
        skipDuplicates: true // Trava atômica do PostgreSQL: ignora se já tiver presença!
      });
    }
    revalidatePath("/painelmmc/frequencia");
  }

  // 🔴 NOVA AÇÃO: Excluir Membro
  async function excluirMembro(formData: FormData) {
    "use server";
    await exigirGestao();
    const id = formData.get("id") as string;
    await prisma.membro.delete({ where: { id } });
    revalidatePath("/painelmmc/frequencia");
  }

  return (
    <div className="max-w-7xl mx-auto pb-20">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-cenaculo-blue">Frequência da Comunidade</h1>
        <p className="text-gray-600 mt-2">
          Gerencie o elenco de membros ativos, cadastre atividades menores e registre chamadas de presença.
        </p>
      </div>

      <PainelAbasFrequencia 
        membros={membros} 
        atividades={atividades} 
        grupos={grupos}
        cadastrarMembro={cadastrarMembro}
        editarMembro={editarMembroAcao}
        cadastrarAtividade={cadastrarAtividade}
        salvarChamada={salvarChamada}
        excluirMembro={excluirMembro}
      />
    </div>
  );
}