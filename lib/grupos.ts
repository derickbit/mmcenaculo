import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { GRUPOS_INICIAIS, anoAtualNoBrasil, chaveDoNome, lerAno, validarDadosGrupo } from "@/lib/grupos-regras";

// Grupos pós-cenáculo (Salve Maria, Gabaon, São Gabriel...) e seus coordenadores, que mudam todo ano.
// Quem chama (as ações de app/painelmmc/grupos) já conferiu o cargo: aqui só estão as regras e o banco.

export type Resultado = { ok: true } | { ok: false; mensagem: string };

const NOME_EM_USO: Resultado = { ok: false, mensagem: "Já existe um grupo com esse nome (mesmo sem diferenciar maiúsculas e acentos)." };
const GRUPO_INEXISTENTE: Resultado = { ok: false, mensagem: "Grupo não encontrado. Ele pode ter sido excluído." };

// Há poucos grupos: comparar em memória é simples e vale também para acentos e maiúsculas (o índice único do banco só vê o texto exato).
async function nomeJaUsado(nome: string, ignorarId?: string): Promise<boolean> {
  const chave = chaveDoNome(nome);
  const todos = await prisma.grupo.findMany({ select: { id: true, nome: true } });
  return todos.some((g) => g.id !== ignorarId && chaveDoNome(g.nome) === chave);
}

const ehViolacaoDeUnico = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------- criar, editar, ativar, excluir ----------

export async function criarGrupo(entrada: Parameters<typeof validarDadosGrupo>[0]): Promise<Resultado & { id?: string }> {
  const v = validarDadosGrupo(entrada);
  if (!v.ok) return v;
  if (await nomeJaUsado(v.dados.nome)) return NOME_EM_USO;
  try {
    const grupo = await prisma.grupo.create({ data: v.dados });
    return { ok: true, id: grupo.id };
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return NOME_EM_USO; // dois cliques ao mesmo tempo
    throw e;
  }
}

export async function editarGrupo(id: string, entrada: Parameters<typeof validarDadosGrupo>[0]): Promise<Resultado> {
  const v = validarDadosGrupo(entrada);
  if (!v.ok) return v;
  if (!(await prisma.grupo.findUnique({ where: { id }, select: { id: true } }))) return GRUPO_INEXISTENTE;
  // Mudar só as maiúsculas ou os acentos do próprio nome é permitido (a chave ignora o próprio grupo).
  if (await nomeJaUsado(v.dados.nome, id)) return NOME_EM_USO;
  try {
    await prisma.grupo.update({ where: { id }, data: v.dados });
    return { ok: true };
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return NOME_EM_USO;
    throw e;
  }
}

// Desativar tira o grupo das listas novas (cadastro de membros, chamada), mas guarda membros e coordenadores.
export async function definirAtivo(id: string, ativo: boolean): Promise<Resultado> {
  const r = await prisma.grupo.updateMany({ where: { id }, data: { ativo } });
  return r.count === 1 ? { ok: true } : GRUPO_INEXISTENTE;
}

// Exclui o grupo e as ligações dele (membros e coordenadores). As PESSOAS e as presenças delas não são tocadas.
export async function excluirGrupo(id: string): Promise<Resultado> {
  const r = await prisma.grupo.deleteMany({ where: { id } });
  return r.count === 1 ? { ok: true } : GRUPO_INEXISTENTE;
}

// ---------- coordenadores (por ano) ----------

export async function adicionarCoordenador(dados: { grupoId: string; membroId: string; ano: unknown }): Promise<Resultado> {
  const ano = lerAno(dados.ano);
  if (ano === null) return { ok: false, mensagem: "Ano inválido." };

  const [grupo, membro] = await Promise.all([
    prisma.grupo.findUnique({ where: { id: dados.grupoId }, select: { id: true } }),
    prisma.membro.findUnique({ where: { id: dados.membroId }, select: { id: true, nome: true } }),
  ]);
  if (!grupo) return GRUPO_INEXISTENTE;
  if (!membro) return { ok: false, mensagem: "Escolha um membro da lista." };

  try {
    await prisma.coordenadorGrupo.create({ data: { grupoId: grupo.id, membroId: membro.id, ano } });
    return { ok: true };
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return { ok: false, mensagem: `${membro.nome} já é coordenador(a) deste grupo em ${ano}.` };
    throw e;
  }
}

export async function removerCoordenador(id: string): Promise<Resultado> {
  const r = await prisma.coordenadorGrupo.deleteMany({ where: { id } });
  return r.count === 1 ? { ok: true } : { ok: false, mensagem: "Esse coordenador já foi removido." };
}

// ---------- listas da tela ----------

export type LinhaGrupo = {
  id: string;
  nome: string;
  dia: string | null;
  horario: string | null;
  local: string | null;
  ativo: boolean;
  totalMembros: number;
  descricao?: string | null; // texto da página pública
  restrito?: boolean; // restrito para Cenantes (aviso na página pública)
  coordenadores: { id: string; membroId: string; nome: string; telefone?: string | null; email?: string | null }[]; // só os do ano pedido
};

export async function listarGrupos(ano: number): Promise<LinhaGrupo[]> {
  const grupos = await prisma.grupo.findMany({
    orderBy: { nome: "asc" },
    include: {
      _count: { select: { membros: true } },
      coordenadores: { where: { ano }, include: { membro: { select: { nome: true, telefone: true, email: true } } } },
    },
  });
  return grupos.map((g) => ({
    id: g.id,
    nome: g.nome,
    dia: g.dia,
    horario: g.horario,
    local: g.local,
    descricao: g.descricao,
    restrito: g.restrito,
    ativo: g.ativo,
    totalMembros: g._count.membros,
    coordenadores: g.coordenadores
      .map((c) => ({ id: c.id, membroId: c.membroId, nome: c.membro.nome, telefone: c.membro.telefone, email: c.membro.email }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  }));
}

// Anos para escolher na tela: os que já têm coordenadores, o ano atual e o próximo (para preparar a nova coordenação).
export async function anosDisponiveis(agora: Date = new Date()): Promise<number[]> {
  const atual = anoAtualNoBrasil(agora);
  const usados = await prisma.coordenadorGrupo.findMany({ distinct: ["ano"], select: { ano: true } });
  return [...new Set([...usados.map((u) => u.ano), atual, atual + 1])].sort((a, b) => b - a);
}

// Membros para escolher como coordenador (todos: quem coordena costuma ser do grupo, mas não é obrigatório).
export async function listarMembrosParaCoordenar(): Promise<{ id: string; nome: string }[]> {
  return prisma.membro.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } });
}

// ---------- grupos da página Sobre ----------

// Cadastra os grupos do documento "Grupos – 2025". Pode ser repetido sem estragar nada: um grupo que já existe (pelo nome, sem
// diferenciar acentos e maiúsculas) NÃO é duplicado, e só tem preenchidos o dia, o horário e o local que ainda estavam vazios.
export async function cadastrarGruposIniciais(): Promise<{ criados: number; completados: number }> {
  const existentes = await prisma.grupo.findMany();
  const porChave = new Map(existentes.map((g) => [chaveDoNome(g.nome), g]));
  let criados = 0;
  let completados = 0;

  for (const modelo of GRUPOS_INICIAIS) {
    const atual = porChave.get(chaveDoNome(modelo.nome));
    if (!atual) {
      await prisma.grupo.create({ data: modelo });
      criados++;
      continue;
    }
    const faltando: Prisma.GrupoUpdateInput = {};
    if (!atual.dia) faltando.dia = modelo.dia;
    if (!atual.horario) faltando.horario = modelo.horario;
    if (!atual.local) faltando.local = modelo.local;
    if (!atual.imagem) faltando.imagem = modelo.imagem;
    if (!atual.descricao) {
      // grupo anterior aos textos da página pública: completa a descrição e o aviso "restrito" juntos (o aviso não tem como ser "vazio")
      faltando.descricao = modelo.descricao;
      faltando.restrito = modelo.restrito;
    }
    if (Object.keys(faltando).length > 0) {
      await prisma.grupo.update({ where: { id: atual.id }, data: faltando });
      completados++;
    }
  }
  return { criados, completados };
}
