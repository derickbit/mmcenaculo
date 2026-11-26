import { GRUPOS_INICIAIS, anoAtualNoBrasil, chaveDoNome } from "@/lib/grupos-regras";
import { digitosDoTelefone, telefoneValido } from "@/lib/telefone";

// Os grupos pós-cenáculo como a página pública /sobre mostra: a MESMA tabela da tela Grupos do painel (uma fonte só).
// Só os grupos ativos aparecem. A coordenação é a do ano atual, pelo PRIMEIRO NOME e com o contato (telefone, WhatsApp e e-mail do
// cadastro do membro): é para isso que a página existe, para quem quer participar falar com quem coordena. O sobrenome não sai dali.

export type GrupoPublico = {
  id: string;
  nome: string;
  descricao: string | null;
  restrito: boolean;
  dia: string | null;
  horario: string | null;
  local: string | null;
  coordenadores: CoordenadorPublico[]; // os do ano atual; vazio quando o grupo não tem coordenador no ano
  imagem: string | null;
};

export type CoordenadorPublico = {
  nome: string; // só o primeiro nome
  telefone: string | null; // como está no cadastro, ex.: "(53) 99999-8888"
  whatsapp: string | null; // link wa.me (só quando o telefone é válido)
  email: string | null;
};

// "Daiane de Carvalho Madruga" -> "Daiane".
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

// Link do WhatsApp (DDD + número, com o 55 do Brasil na frente), ou nulo se o telefone não vale.
export function linkWhatsapp(telefone: string | null | undefined): string | null {
  if (!telefone || !telefoneValido(telefone)) return null;
  return `https://wa.me/55${digitosDoTelefone(telefone)}`;
}

export function coordenadorPublico(membro: { nome: string; telefone?: string | null; email?: string | null }): CoordenadorPublico {
  return { nome: primeiroNome(membro.nome), telefone: membro.telefone || null, whatsapp: linkWhatsapp(membro.telefone), email: membro.email || null };
}

// A ordem dos cartões: primeiro os grupos de fábrica, na ordem em que a página sempre os mostrou; depois os demais, por nome.
const ORDEM = new Map(GRUPOS_INICIAIS.map((g, i) => [chaveDoNome(g.nome), i]));
const posicao = (nome: string) => ORDEM.get(chaveDoNome(nome)) ?? Number.MAX_SAFE_INTEGER;

export type GrupoDoBanco = {
  id: string;
  nome: string;
  descricao: string | null;
  restrito: boolean;
  dia: string | null;
  horario: string | null;
  local: string | null;
  imagem: string | null;
  coordenadores: { membro: { nome: string; telefone?: string | null; email?: string | null } }[]; // já só os do ano
};

// Monta a lista da página a partir dos grupos ativos do banco (sem consultar nada: fácil de testar).
export function montarGruposPublicos(grupos: GrupoDoBanco[]): GrupoPublico[] {
  // Banco ainda sem nenhum grupo ativo (antes de usar a tela Grupos): mostra os mesmos 6 de fábrica que o botão da tela cadastra,
  // para a página nunca ficar vazia. Sem coordenação, porque ela vem do banco.
  if (grupos.length === 0) {
    return GRUPOS_INICIAIS.map((g) => ({ id: chaveDoNome(g.nome), nome: g.nome, descricao: g.descricao, restrito: g.restrito, dia: g.dia, horario: g.horario, local: g.local, coordenadores: [], imagem: g.imagem }));
  }
  return [...grupos]
    .sort((a, b) => posicao(a.nome) - posicao(b.nome) || a.nome.localeCompare(b.nome, "pt-BR"))
    .map((g) => ({
      id: g.id,
      nome: g.nome,
      descricao: g.descricao,
      restrito: g.restrito,
      dia: g.dia,
      horario: g.horario,
      local: g.local,
      coordenadores: g.coordenadores
        .map((c) => c.membro)
        .sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"))
        .map(coordenadorPublico),
      imagem: g.imagem,
    }));
}

export async function listarGruposPublicos(agora: Date = new Date()): Promise<GrupoPublico[]> {
  const { default: prisma } = await import("@/lib/prisma"); // só aqui: importar este arquivo (para as partes sem banco) não abre conexão
  const ano = anoAtualNoBrasil(agora);
  const grupos = await prisma.grupo.findMany({
    where: { ativo: true },
    include: { coordenadores: { where: { ano }, include: { membro: { select: { nome: true, telefone: true, email: true } } } } },
  });
  return montarGruposPublicos(grupos);
}
