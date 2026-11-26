import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { edicaoAdultoSchema, edicaoKidsSchema, validar } from "@/lib/inscricao";

// Edição das fichas de inscrição pelo painel (secretaria e administrador; quem confere o cargo é a ação que chama aqui).
// Usa as MESMAS regras de validação da inscrição pública. O evento e a data do consentimento (LGPD) não mudam.
// Cada edição que muda algo deixa uma nota automática na ficha, com o nome de quem editou e SÓ os nomes dos campos
// (nunca os valores: dado de saúde não é copiado para dentro das notas).

export type ResultadoEdicao =
  | { ok: true; alterados: string[] }
  | { ok: false; erros: Record<string, string> };

const NAO_ENCONTRADA: ResultadoEdicao = { ok: false, erros: { _geral: "Ficha não encontrada. Ela pode ter sido excluída." } };

const ROTULOS_ADULTO = {
  nomeCompleto: "Nome",
  email: "E-mail",
  telefone: "Telefone",
  cidade: "Cidade",
  dataNascimento: "Data de nascimento",
  instagram: "Instagram",
  jaFezCenaculo: "Já fez Cenáculo",
  paroquiaAtuante: "Paróquia",
  problemaSaude: "Problema de saúde",
  medicacaoControlada: "Medicação controlada",
  restricaoAlimentar: "Restrição alimentar",
  atendimentoEspecial: "Atendimento especial",
  comoConheceu: "Como conheceu",
} as const;

const ROTULOS_KIDS = {
  criancaNome: "Nome da criança",
  criancaNascimento: "Data de nascimento da criança",
  saudeObservacao: "Saúde",
  saudeComEquipe: "Saúde: falar com a equipe",
  responsavelNome: "Nome do responsável",
  responsavelTelefone: "Telefone do responsável",
  responsavelEmail: "E-mail do responsável",
  parentesco: "Parentesco",
} as const;

// Vazio e ausente são a mesma coisa; data vira número para comparar.
const normalizar = (v: unknown) => (v instanceof Date ? v.getTime() : v ?? null);

function camposAlterados<R extends Record<string, string>>(rotulos: R, antes: Record<string, unknown>, depois: Record<string, unknown>) {
  return (Object.keys(rotulos) as (keyof R & string)[]).filter((campo) => normalizar(antes[campo]) !== normalizar(depois[campo]));
}

const textoDaNota = (rotulos: string[]) => `Ficha editada: ${rotulos.join(", ")}.`;

// ---------- adulto ----------

export async function editarFichaAdulto(dados: { id: string; entrada: unknown; usuarioId: string }): Promise<ResultadoEdicao> {
  const atual = await prisma.inscricao.findUnique({ where: { id: dados.id } });
  if (!atual) return NAO_ENCONTRADA;

  const r = validar(edicaoAdultoSchema, dados.entrada);
  if (!r.ok) return { ok: false, erros: r.erros };

  // Campo opcional vazio vira null (para APAGAR o que estava gravado; undefined no Prisma significaria "não mexer").
  const novos = {
    nomeCompleto: r.dados.nomeCompleto,
    email: r.dados.email,
    telefone: r.dados.telefone,
    cidade: r.dados.cidade,
    dataNascimento: r.dados.dataNascimento,
    instagram: r.dados.instagram ?? null,
    jaFezCenaculo: r.dados.jaFezCenaculo ?? null,
    paroquiaAtuante: r.dados.paroquiaAtuante ?? null,
    problemaSaude: r.dados.problemaSaude ?? null,
    medicacaoControlada: r.dados.medicacaoControlada ?? null,
    restricaoAlimentar: r.dados.restricaoAlimentar ?? null,
    atendimentoEspecial: r.dados.atendimentoEspecial ?? null,
    comoConheceu: r.dados.comoConheceu ?? null,
  };

  const campos = camposAlterados(ROTULOS_ADULTO, atual, novos);
  if (campos.length === 0) return { ok: true, alterados: [] }; // nada mudou: não grava nem deixa nota

  const rotulos = campos.map((c) => ROTULOS_ADULTO[c]);
  try {
    await prisma.$transaction([
      prisma.inscricao.update({ where: { id: atual.id }, data: novos }),
      prisma.observacao.create({ data: { texto: textoDaNota(rotulos), inscricaoId: atual.id, usuarioId: dados.usuarioId } }),
    ]);
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError) {
      if (erro.code === "P2002") return { ok: false, erros: { email: "Já existe outra inscrição com este e-mail neste evento." } };
      if (erro.code === "P2025") return NAO_ENCONTRADA; // excluída enquanto a tela estava aberta
    }
    throw erro;
  }
  return { ok: true, alterados: rotulos };
}

// ---------- Kids ----------

export async function editarFichaKids(dados: { id: string; entrada: unknown; usuarioId: string }): Promise<ResultadoEdicao> {
  const atual = await prisma.inscricaoKids.findUnique({ where: { id: dados.id } });
  if (!atual) return NAO_ENCONTRADA;

  const r = validar(edicaoKidsSchema, dados.entrada);
  if (!r.ok) return { ok: false, erros: r.erros };

  const novos = {
    criancaNome: r.dados.criancaNome,
    criancaNascimento: r.dados.criancaNascimento,
    saudeObservacao: r.dados.saudeObservacao ?? null,
    saudeComEquipe: r.dados.saudeComEquipe,
    responsavelNome: r.dados.responsavelNome,
    responsavelTelefone: r.dados.responsavelTelefone,
    responsavelEmail: r.dados.responsavelEmail,
    parentesco: r.dados.parentesco,
  };

  const campos = camposAlterados(ROTULOS_KIDS, atual, novos);
  if (campos.length === 0) return { ok: true, alterados: [] };

  const rotulos = campos.map((c) => ROTULOS_KIDS[c]);
  try {
    await prisma.$transaction([
      prisma.inscricaoKids.update({ where: { id: atual.id }, data: novos }),
      prisma.observacao.create({ data: { texto: textoDaNota(rotulos), inscricaoKidsId: atual.id, usuarioId: dados.usuarioId } }),
    ]);
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError) {
      if (erro.code === "P2002") return { ok: false, erros: { _geral: "Já existe uma inscrição igual (mesma criança e responsável) neste evento." } };
      if (erro.code === "P2025") return NAO_ENCONTRADA;
    }
    throw erro;
  }
  return { ok: true, alterados: rotulos };
}
