import prisma from "@/lib/prisma";
import { chaveDoNome } from "@/lib/grupos-regras";
import { validarMembro, type CampoMembro, type EntradaMembro } from "@/lib/membros-regras";

// Cadastro e edição de membros. Quem chama (as ações da tela de frequência) já conferiu o cargo.

export type ResultadoMembro =
  | { ok: true; id: string }
  | { ok: false; mensagem: string; erros?: Partial<Record<CampoMembro, string>> };

const MEMBRO_INEXISTENTE: ResultadoMembro = { ok: false, mensagem: "Membro não encontrado. Ele pode ter sido excluído." };

async function nomeJaUsado(nome: string, ignorarId?: string): Promise<boolean> {
  const chave = chaveDoNome(nome);
  const todos = await prisma.membro.findMany({ select: { id: true, nome: true } });
  return todos.some((m) => m.id !== ignorarId && chaveDoNome(m.nome) === chave);
}

const nomeRepetido = (nome: string): ResultadoMembro => ({
  ok: false,
  mensagem: `Atenção: Já existe alguém chamado "${nome}" (ou muito parecido) cadastrado!`,
});

// Confere os grupos pedidos: precisam existir; os que a pessoa ainda não tinha precisam estar ativos.
async function conferirGrupos(ids: string[], jaTinha: Set<string>): Promise<string | null> {
  if (ids.length === 0) return null;
  const achados = await prisma.grupo.findMany({ where: { id: { in: ids } }, select: { id: true, ativo: true } });
  if (achados.length !== ids.length || achados.some((g) => !g.ativo && !jaTinha.has(g.id))) {
    return "Um dos grupos marcados não existe mais ou foi desativado. Atualize a página e tente de novo.";
  }
  return null;
}

export async function criarMembro(entrada: EntradaMembro, grupoIds: string[]): Promise<ResultadoMembro> {
  const ids = Array.from(new Set(grupoIds));
  const v = validarMembro(entrada);
  if (!v.ok) return { ok: false, mensagem: Object.values(v.erros)[0]!, erros: v.erros };
  if (ids.length === 0) return { ok: false, mensagem: "Dados incompletos. Marque pelo menos um grupo." };
  const erroGrupo = await conferirGrupos(ids, new Set());
  if (erroGrupo) return { ok: false, mensagem: erroGrupo };
  if (await nomeJaUsado(v.dados.nome)) return nomeRepetido(v.dados.nome);

  const m = await prisma.membro.create({ data: { ...v.dados, grupos: { create: ids.map((grupoId) => ({ grupoId })) } } });
  return { ok: true, id: m.id };
}

// Edita os dados e os grupos. Os grupos viram exatamente a lista enviada (o que saiu é desligado, o que entrou é ligado);
// as presenças e as coordenações da pessoa não são tocadas. Um membro antigo pode ficar sem grupo.
export async function editarMembro(id: string, entrada: EntradaMembro, grupoIds: string[]): Promise<ResultadoMembro> {
  const ids = Array.from(new Set(grupoIds));
  const v = validarMembro(entrada);
  if (!v.ok) return { ok: false, mensagem: Object.values(v.erros)[0]!, erros: v.erros };
  const atual = await prisma.membro.findUnique({ where: { id }, select: { id: true, grupos: { select: { grupoId: true } } } });
  if (!atual) return MEMBRO_INEXISTENTE;
  const tinha = new Set(atual.grupos.map((g) => g.grupoId));
  const erroGrupo = await conferirGrupos(ids, tinha);
  if (erroGrupo) return { ok: false, mensagem: erroGrupo };
  if (await nomeJaUsado(v.dados.nome, id)) return nomeRepetido(v.dados.nome);

  const sai = [...tinha].filter((g) => !ids.includes(g));
  const entra = ids.filter((g) => !tinha.has(g));
  try {
    await prisma.$transaction([
      prisma.membro.update({ where: { id }, data: v.dados }),
      prisma.membroGrupo.deleteMany({ where: { membroId: id, grupoId: { in: sai } } }),
      prisma.membroGrupo.createMany({ data: entra.map((grupoId) => ({ membroId: id, grupoId })), skipDuplicates: true }),
    ]);
  } catch (e) {
    if ((e as { code?: string }).code === "P2025") return MEMBRO_INEXISTENTE; // excluído com a tela aberta
    throw e;
  }
  return { ok: true, id };
}
