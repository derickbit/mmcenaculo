import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { anoAtualNoBrasil, chaveDoNome } from "@/lib/grupos-regras";
import {
  corValida,
  ehTipoDeQuadrante,
  modeloDoTipo,
  pessoaDaLinha,
  validarFuncao,
  validarManual,
  validarNomeSecao,
  COR_PADRAO,
  type EntradaManual,
  type Pessoa,
  type TipoQuadrante,
  type TipoSecao,
} from "@/lib/quadrantes-regras";

// Quadrantes: criação a partir do modelo, seções e linhas. Quem chama (as ações do painel) já conferiu a sessão.

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; mensagem: string; erros?: Record<string, string> };
const falha = (mensagem: string): { ok: false; mensagem: string } => ({ ok: false, mensagem });

const SECAO_INEXISTENTE = falha("Seção não encontrada. Ela pode ter sido excluída: atualize a página.");
const LINHA_INEXISTENTE = falha("Pessoa não encontrada nesta lista. Ela pode já ter sido removida: atualize a página.");

const ehUnico = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// ---------- criar ----------

// Coordenadores de cada grupo pós-cenáculo no ano pedido, por nome do grupo (sem acento nem caixa), em ordem alfabética.
async function coordenadoresDosGrupos(ano: number) {
  const grupos = await prisma.grupo.findMany({
    select: { nome: true, coordenadores: { where: { ano }, select: { membroId: true, membro: { select: { nome: true } } } } },
  });
  return new Map(grupos.map((g) => [chaveDoNome(g.nome), [...g.coordenadores].sort((a, b) => a.membro.nome.localeCompare(b.membro.nome, "pt-BR"))]));
}

export async function criarQuadrante(eventoId: string): Promise<Resultado<{ id: string }>> {
  const evento = await prisma.evento.findUnique({ where: { id: eventoId }, select: { id: true, tipo: true, dataInicio: true, quadrante: { select: { id: true } } } });
  if (!evento) return falha("Evento não encontrado.");
  if (!ehTipoDeQuadrante(evento.tipo)) return falha("Só Cenáculo e Cenaculão têm quadrante.");
  if (evento.quadrante) return falha("Este evento já tem quadrante.");
  // Qualquer seção com o nome de um grupo pós-cenáculo (Salve Maria, Marta e Maria, Gabaon...) já nasce com os coordenadores daquele grupo
  // no ANO do evento. É uma cópia feita agora: mudar a coordenação depois NÃO altera quadrantes que já existem.
  const coordenadoresDe = await coordenadoresDosGrupos(anoAtualNoBrasil(evento.dataInicio));
  try {
    const q = await prisma.quadrante.create({
      data: {
        eventoId,
        tipo: evento.tipo,
        secoes: {
          create: modeloDoTipo(evento.tipo).map((s, ordem) => {
            const coordenadores = coordenadoresDe.get(chaveDoNome(s.nome)) ?? [];
            return {
              ...s,
              ordem,
              linhas: { create: coordenadores.map((c, i) => ({ membroId: c.membroId, funcao: "Coordenação", ordem: i })) },
            };
          }),
        },
      },
    });
    return { ok: true, id: q.id };
  } catch (e) {
    if (ehUnico(e)) return falha("Este evento já tem quadrante."); // dois cliques ao mesmo tempo
    throw e;
  }
}

// ---------- ler ----------

export type LinhaVista = { id: string; funcao: string | null; membroId: string | null; inscricaoId: string | null; pessoa: Pessoa };
export type SecaoVista = { id: string; bloco: string | null; nome: string; cor: string; tipo: string; fixa: boolean; linhas: LinhaVista[] };
export type QuadranteVisto = {
  id: string;
  tipo: TipoQuadrante;
  evento: { id: string; nome: string; dataInicio: Date };
  secoes: SecaoVista[];
};

export async function obterQuadrante(eventoId: string): Promise<QuadranteVisto | null> {
  const q = await prisma.quadrante.findUnique({
    where: { eventoId },
    include: {
      evento: { select: { id: true, nome: true, dataInicio: true } },
      secoes: {
        orderBy: { ordem: "asc" },
        include: {
          linhas: {
            orderBy: { ordem: "asc" },
            include: {
              membro: { select: { nome: true, telefone: true, email: true, cidade: true, dataNascimento: true, cenaculoFeito: true } },
              inscricao: { select: { nomeCompleto: true, telefone: true, email: true, cidade: true, dataNascimento: true, jaFezCenaculo: true } },
            },
          },
        },
      },
    },
  });
  if (!q || !ehTipoDeQuadrante(q.tipo)) return null;
  return {
    id: q.id,
    tipo: q.tipo,
    evento: q.evento,
    secoes: q.secoes.map((s) => ({
      id: s.id,
      bloco: s.bloco,
      nome: s.nome,
      cor: s.cor,
      tipo: s.tipo,
      fixa: s.fixa,
      linhas: s.linhas.map((l) => ({ id: l.id, funcao: l.funcao, membroId: l.membroId, inscricaoId: l.inscricaoId, pessoa: pessoaDaLinha(l) })),
    })),
  };
}

// Quem pode ser escolhido: todos os membros (a tela esconde quem já está na seção) e os inscritos do evento que ainda não estão em nenhuma seção.
export async function listarCandidatos(quadranteId: string): Promise<{ membros: { id: string; nome: string }[]; inscritos: { id: string; nome: string }[] }> {
  const q = await prisma.quadrante.findUnique({ where: { id: quadranteId }, select: { eventoId: true } });
  if (!q) return { membros: [], inscritos: [] };
  const [membros, inscritos] = await Promise.all([
    prisma.membro.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.inscricao.findMany({
      where: { eventoId: q.eventoId, quadrantesLinhas: { none: { secao: { quadranteId } } } },
      orderBy: { nomeCompleto: "asc" },
      select: { id: true, nomeCompleto: true },
    }),
  ]);
  return { membros, inscritos: inscritos.map((i) => ({ id: i.id, nome: i.nomeCompleto })) };
}

// ---------- seções ----------

export async function adicionarSecao(quadranteId: string, entrada: { nome: unknown; cor?: unknown }): Promise<Resultado<{ id: string }>> {
  const nome = validarNomeSecao(entrada.nome);
  if (!nome.ok) return nome;
  const cor = typeof entrada.cor === "string" && corValida(entrada.cor) ? entrada.cor : COR_PADRAO;
  const q = await prisma.quadrante.findUnique({ where: { id: quadranteId }, select: { id: true, tipo: true, evento: { select: { dataInicio: true } } } });
  if (!q) return falha("Quadrante não encontrado.");
  const ultima = await prisma.quadranteSecao.aggregate({ where: { quadranteId }, _max: { ordem: true } });
  // uma seção nova com o nome de um grupo pós-cenáculo (ex.: "Gabaon") também já vem com os coordenadores dele no ano do evento
  const coordenadores = (await coordenadoresDosGrupos(anoAtualNoBrasil(q.evento.dataInicio))).get(chaveDoNome(nome.valor)) ?? [];
  const secao = await prisma.quadranteSecao.create({
    data: {
      quadranteId,
      nome: nome.valor,
      cor,
      tipo: "GRUPO" satisfies TipoSecao,
      fixa: false,
      bloco: q.tipo === "CENACULO" ? "Grupos" : null,
      ordem: (ultima._max.ordem ?? -1) + 1,
      linhas: { create: coordenadores.map((co, i) => ({ membroId: co.membroId, funcao: "Coordenação", ordem: i })) },
    },
  });
  return { ok: true, id: secao.id };
}

// Cor: sempre pode mudar. Nome: só nas seções que não vieram do modelo (as fixas mantêm o nome).
export async function editarSecao(secaoId: string, entrada: { nome?: unknown; cor?: unknown }): Promise<Resultado> {
  const secao = await prisma.quadranteSecao.findUnique({ where: { id: secaoId }, select: { fixa: true } });
  if (!secao) return SECAO_INEXISTENTE;
  const data: { nome?: string; cor?: string } = {};
  if (entrada.cor !== undefined) {
    if (typeof entrada.cor !== "string" || !corValida(entrada.cor)) return falha("Cor inválida.");
    data.cor = entrada.cor;
  }
  if (entrada.nome !== undefined && !secao.fixa) {
    const nome = validarNomeSecao(entrada.nome);
    if (!nome.ok) return nome;
    data.nome = nome.valor;
  }
  try {
    await prisma.quadranteSecao.update({ where: { id: secaoId }, data });
  } catch (e) {
    if ((e as { code?: string }).code === "P2025") return SECAO_INEXISTENTE;
    throw e;
  }
  return { ok: true };
}

export async function excluirSecao(secaoId: string): Promise<Resultado> {
  const secao = await prisma.quadranteSecao.findUnique({ where: { id: secaoId }, select: { fixa: true } });
  if (!secao) return SECAO_INEXISTENTE;
  if (secao.fixa) return falha("Esta seção faz parte do modelo e não pode ser excluída.");
  await prisma.quadranteSecao.deleteMany({ where: { id: secaoId } }); // as pessoas dela saem junto; elas continuam cadastradas
  return { ok: true };
}

// ---------- linhas ----------

async function proximaOrdem(secaoId: string) {
  const r = await prisma.quadranteLinha.aggregate({ where: { secaoId }, _max: { ordem: true } });
  return (r._max.ordem ?? -1) + 1;
}

export async function adicionarMembro(secaoId: string, membroId: string, funcao?: unknown): Promise<Resultado> {
  const f = validarFuncao(funcao);
  if (!f.ok) return f;
  const [secao, membro] = await Promise.all([
    prisma.quadranteSecao.findUnique({ where: { id: secaoId }, select: { id: true } }),
    prisma.membro.findUnique({ where: { id: membroId }, select: { id: true, nome: true } }),
  ]);
  if (!secao) return SECAO_INEXISTENTE;
  if (!membro) return falha("Membro não encontrado. Ele pode ter sido excluído.");
  if (await prisma.quadranteLinha.findFirst({ where: { secaoId, membroId }, select: { id: true } })) return falha(`${membro.nome} já está nesta seção.`);
  await prisma.quadranteLinha.create({ data: { secaoId, membroId, funcao: f.valor, ordem: await proximaOrdem(secaoId) } });
  return { ok: true };
}

// O inscrito precisa ser do mesmo evento do quadrante e aparece uma vez só no quadrante inteiro.
export async function adicionarInscrito(secaoId: string, inscricaoId: string, funcao?: unknown): Promise<Resultado> {
  const f = validarFuncao(funcao);
  if (!f.ok) return f;
  const secao = await prisma.quadranteSecao.findUnique({ where: { id: secaoId }, select: { quadranteId: true, quadrante: { select: { eventoId: true } } } });
  if (!secao) return SECAO_INEXISTENTE;
  const inscricao = await prisma.inscricao.findUnique({ where: { id: inscricaoId }, select: { nomeCompleto: true, eventoId: true } });
  if (!inscricao || inscricao.eventoId !== secao.quadrante.eventoId) return falha("Esta inscrição não é deste evento.");
  const jaEsta = await prisma.quadranteLinha.findFirst({ where: { inscricaoId, secao: { quadranteId: secao.quadranteId } }, select: { secao: { select: { nome: true } } } });
  if (jaEsta) return falha(`${inscricao.nomeCompleto} já está no quadrante (em "${jaEsta.secao.nome}").`);
  await prisma.quadranteLinha.create({ data: { secaoId, inscricaoId, funcao: f.valor, ordem: await proximaOrdem(secaoId) } });
  return { ok: true };
}

export async function adicionarManual(secaoId: string, entrada: EntradaManual, funcao?: unknown): Promise<Resultado> {
  const f = validarFuncao(funcao);
  if (!f.ok) return f;
  const v = validarManual(entrada);
  if (!v.ok) return { ok: false, mensagem: Object.values(v.erros)[0]!, erros: v.erros };
  if (!(await prisma.quadranteSecao.findUnique({ where: { id: secaoId }, select: { id: true } }))) return SECAO_INEXISTENTE;
  await prisma.quadranteLinha.create({ data: { secaoId, ...v.dados, funcao: f.valor, ordem: await proximaOrdem(secaoId) } });
  return { ok: true };
}

// A função (monitor, coordenador...) muda em qualquer linha; os dados só mudam nas linhas digitadas
// (os de membro e de inscrito vêm da ficha dele, que se edita no lugar de origem).
export async function editarLinha(linhaId: string, entrada: { funcao?: unknown; manual?: EntradaManual }): Promise<Resultado> {
  const linha = await prisma.quadranteLinha.findUnique({ where: { id: linhaId }, select: { membroId: true, inscricaoId: true } });
  if (!linha) return LINHA_INEXISTENTE;
  const data: Prisma.QuadranteLinhaUpdateInput = {};
  if (entrada.funcao !== undefined) {
    const f = validarFuncao(entrada.funcao);
    if (!f.ok) return f;
    data.funcao = f.valor;
  }
  if (entrada.manual) {
    if (linha.membroId || linha.inscricaoId) return falha("Os dados de membros e inscritos são editados na ficha deles.");
    const v = validarManual(entrada.manual);
    if (!v.ok) return { ok: false, mensagem: Object.values(v.erros)[0]!, erros: v.erros };
    Object.assign(data, v.dados);
  }
  try {
    await prisma.quadranteLinha.update({ where: { id: linhaId }, data });
  } catch (e) {
    if ((e as { code?: string }).code === "P2025") return LINHA_INEXISTENTE;
    throw e;
  }
  return { ok: true };
}

export async function removerLinha(linhaId: string): Promise<Resultado> {
  const r = await prisma.quadranteLinha.deleteMany({ where: { id: linhaId } }); // só tira da lista: a pessoa continua cadastrada
  return r.count === 0 ? LINHA_INEXISTENTE : { ok: true };
}
