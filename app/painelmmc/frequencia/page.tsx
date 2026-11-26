import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import PainelAbasFrequencia from "./PainelAbasFrequencia";
import { exigirGestao, exigirGestaoPagina } from "@/lib/auth";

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

  // 🔴 AÇÃO ATUALIZADA: Bloqueio inteligente de nomes duplicados ou parecidos
async function cadastrarMembro(formData: FormData) {
    "use server";
    await exigirGestao();
    const nome = formData.get("nome") as string;
    // Os grupos marcados chegam como ids da tabela de grupos (um membro pode estar em vários).
    const idsMarcados = Array.from(new Set(formData.getAll("grupo") as string[]));

    const cenaculoFeito = formData.get("cenaculoFeito") as string;

    if (!nome || idsMarcados.length === 0) return { erro: "Dados incompletos. Marque pelo menos um grupo." };

    // Só vale grupo que existe e está ativo (o formulário pode ter ficado aberto enquanto alguém desativou ou excluiu um grupo).
    const gruposValidos = await prisma.grupo.findMany({ where: { id: { in: idsMarcados }, ativo: true }, select: { id: true } });
    if (gruposValidos.length !== idsMarcados.length) {
      return { erro: "Um dos grupos marcados não existe mais ou foi desativado. Atualize a página e tente de novo." };
    }

    const nomeNormalizado = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const todosMembros = await prisma.membro.findMany({ select: { nome: true } });
    
    const jaExiste = todosMembros.some(m => 
      m.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() === nomeNormalizado
    );

    if (jaExiste) {
      return { erro: `Atenção: Já existe alguém chamado "${nome}" (ou muito parecido) cadastrado!` };
    }

    await prisma.membro.create({
      data: { nome, cenaculoFeito, grupos: { create: gruposValidos.map((g) => ({ grupoId: g.id })) } }
    });
    
    revalidatePath("/painelmmc/frequencia");
    return { sucesso: true };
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
        cadastrarAtividade={cadastrarAtividade}
        salvarChamada={salvarChamada}
        excluirMembro={excluirMembro}
      />
    </div>
  );
}