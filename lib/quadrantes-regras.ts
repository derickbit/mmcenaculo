// Regras e modelos dos quadrantes que não precisam de banco (fáceis de testar e de usar no navegador).
// Um quadrante é a lista de quem serve e de quem faz o retiro, dividida em seções com faixa colorida.
import { lerJaFezCenaculo } from "./fichas-form";
import { limparTexto } from "./grupos-regras";
import { telefoneValido, mascararTelefone } from "./telefone";

export const TIPOS_DE_QUADRANTE = ["CENACULO", "CENACULAO"] as const;
export type TipoQuadrante = (typeof TIPOS_DE_QUADRANTE)[number];
export const ehTipoDeQuadrante = (t: string): t is TipoQuadrante => (TIPOS_DE_QUADRANTE as readonly string[]).includes(t);

export type TipoSecao = "ORIENTADOR" | "EQUIPE" | "GRUPO" | "SERVICAIS";

export type Coluna = "nome" | "telefone" | "cidade" | "email" | "aniversario" | "cenaculo";
export const ROTULO_COLUNA: Record<Coluna, string> = {
  nome: "Nome",
  telefone: "Telefone",
  cidade: "Cidade",
  email: "E-mail",
  aniversario: "Aniversário",
  cenaculo: "Cenáculo",
};
export const COLUNAS: Record<TipoQuadrante, Coluna[]> = {
  CENACULO: ["nome", "telefone", "cidade", "email", "aniversario"],
  CENACULAO: ["nome", "telefone", "aniversario", "cenaculo"],
};
export const ROTULO_TIPO: Record<TipoQuadrante, string> = { CENACULO: "Cenáculo", CENACULAO: "Cenaculão" };

// ---------- cores das faixas ----------

export const PALETA_CORES = ["#1e3a8a", "#0f766e", "#7c3aed", "#b45309", "#be123c", "#15803d", "#0369a1", "#a21caf", "#4d7c0f", "#475569"] as const;
export const COR_PADRAO = PALETA_CORES[0];
export const corValida = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);

// ---------- modelos de seções ----------

export type ModeloSecao = { bloco: string | null; nome: string; tipo: TipoSecao; cor: string; fixa: boolean };

const COR_ORIENTADOR = "#b45309";
const COR_CINZA = "#4b5563"; // as faixas básicas do Cenaculão são cinza escuro, como no quadrante impresso
const COR_SERVICO = "#1e3a8a";
const COR_CONTATO = "#0f766e";
const COR_INTERCESSAO = "#7c3aed";

const secoes = (bloco: string | null, nomes: string[], cor: string, tipo: TipoSecao = "EQUIPE", fixa = true): ModeloSecao[] =>
  nomes.map((nome) => ({ bloco, nome, tipo, cor, fixa }));

// Os 6 grupos do retiro do Cenáculo, com o nome de Nossa Senhora de cada um (padrão em todas as edições).
export const GRUPOS_DO_RETIRO = [
  "Grupo 1 – Nossa Senhora Rainha da Paz",
  "Grupo 2 – Nossa Senhora do Perpétuo Socorro",
  "Grupo 3 – Nossa Senhora da Luz",
  "Grupo 4 – Nossa Senhora Imaculada Conceição",
  "Grupo 5 – Nossa Senhora da Anunciação",
  "Grupo 6 – Nossa Senhora de Lourdes",
] as const;

// Cenáculo: seções, blocos e nomes iguais aos do quadrante oficial (nada se renomeia nem se exclui; a cor da faixa pode mudar).
// Os monitores de cada grupo mudam a cada edição: entram como pessoas, com a função "Monitor".
export const MODELO_CENACULO: ModeloSecao[] = [
  ...secoes(null, ["Orientador Espiritual"], COR_ORIENTADOR, "ORIENTADOR"),
  ...secoes("Equipe de Serviço", ["Coordenação", "Cozinheira", "Externo", "Espirituais", "Serviçais"], COR_SERVICO),
  ...secoes("Equipe II – Equipe de Contato", ["Coordenação", "Sineteira", "Bem Estares", "Marta e Maria", "Salve Maria", "Secretaria", "Tesouraria", "Monitores"], COR_CONTATO),
  ...secoes("Equipe III – Equipe de Intercessão", ["Coordenação", "Intercessores"], COR_INTERCESSAO),
  ...GRUPOS_DO_RETIRO.map<ModeloSecao>((nome, i) => ({ bloco: "Grupos", nome, tipo: "GRUPO", cor: PALETA_CORES[(i + 4) % PALETA_CORES.length], fixa: true })),
];

// Cenaculão: só o básico; os grupos são criados na hora, com nome e cor digitados.
export const MODELO_CENACULAO: ModeloSecao[] = [
  ...secoes(null, ["Orientador Espiritual"], COR_CINZA, "ORIENTADOR"),
  ...secoes(null, ["Conselho Gestor", "Assistentes"], COR_CINZA),
  ...secoes(null, ["Serviçais"], COR_CINZA, "SERVICAIS"),
];

export const modeloDoTipo = (t: TipoQuadrante) => (t === "CENACULO" ? MODELO_CENACULO : MODELO_CENACULAO);

// ---------- validações ----------

export type ResultadoTexto = { ok: true; valor: string } | { ok: false; mensagem: string };

export function validarNomeSecao(bruto: unknown): ResultadoTexto {
  const nome = typeof bruto === "string" ? limparTexto(bruto) : "";
  if (!nome) return { ok: false, mensagem: "O nome da seção é obrigatório." };
  if (nome.length > 60) return { ok: false, mensagem: "O nome da seção pode ter no máximo 60 caracteres." };
  return { ok: true, valor: nome };
}

export function validarFuncao(bruto: unknown): { ok: true; valor: string | null } | { ok: false; mensagem: string } {
  const f = typeof bruto === "string" ? limparTexto(bruto) : "";
  if (f.length > 40) return { ok: false, mensagem: "A função pode ter no máximo 40 caracteres." };
  return { ok: true, valor: f || null };
}

export type EntradaManual = { nome?: unknown; telefone?: unknown; email?: unknown; cidade?: unknown; dataNascimento?: unknown; cenaculoFeito?: unknown };
export type DadosManual = { nome: string; telefone: string | null; email: string | null; cidade: string | null; dataNascimento: Date | null; cenaculoFeito: number | null };

const t = (v: unknown) => (typeof v === "string" ? limparTexto(v) : "");

// Uma pessoa digitada à mão (serviçal de fora do movimento): só o nome é obrigatório.
export function validarManual(e: EntradaManual): { ok: true; dados: DadosManual } | { ok: false; erros: Partial<Record<keyof DadosManual, string>> } {
  const erros: Partial<Record<keyof DadosManual, string>> = {};
  const nome = t(e.nome);
  if (!nome) erros.nome = "Nome é obrigatório.";
  else if (nome.length > 100) erros.nome = "Nome: máximo de 100 caracteres.";

  let telefone: string | null = null;
  if (t(e.telefone)) {
    if (!telefoneValido(t(e.telefone))) erros.telefone = "Telefone inválido. Use DDD + número.";
    else telefone = mascararTelefone(t(e.telefone));
  }

  const emailBruto = t(e.email).toLowerCase();
  let email: string | null = null;
  if (emailBruto) {
    if (emailBruto.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailBruto)) erros.email = "E-mail inválido.";
    else email = emailBruto;
  }

  const cidade = t(e.cidade) || null;
  if (cidade && cidade.length > 80) erros.cidade = "Cidade: máximo de 80 caracteres.";

  let dataNascimento: Date | null = null;
  const nasc = t(e.dataNascimento);
  if (nasc) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nasc);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    const real = d && d.getUTCFullYear() === +m![1] && d.getUTCMonth() === +m![2] - 1 && d.getUTCDate() === +m![3];
    if (!d || !real || d.getUTCFullYear() < 1900 || d.getTime() > Date.now()) erros.dataNascimento = "Data de nascimento inválida.";
    else dataNascimento = d;
  }

  let cenaculoFeito: number | null = null;
  const cen = t(e.cenaculoFeito);
  if (cen) {
    const n = /^\d{1,3}$/.test(cen) ? Number(cen) : 0;
    if (n < 1) erros.cenaculoFeito = "Número do Cenáculo: de 1 a 999.";
    else cenaculoFeito = n;
  }

  return Object.keys(erros).length > 0 ? { ok: false, erros } : { ok: true, dados: { nome, telefone, email, cidade, dataNascimento, cenaculoFeito } };
}

// ---------- a pessoa de uma linha ----------

export type Pessoa = {
  nome: string;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  dataNascimento: Date | null;
  cenaculoFeito: number | null;
  origem: "MEMBRO" | "INSCRITO" | "MANUAL";
};

type LinhaComOrigem = {
  membro?: { nome: string; telefone: string | null; email: string | null; cidade: string | null; dataNascimento: Date | null; cenaculoFeito: number | null } | null;
  inscricao?: { nomeCompleto: string; telefone: string; email: string; cidade: string; dataNascimento: Date; jaFezCenaculo: string | null } | null;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  dataNascimento: Date | null;
  cenaculoFeito: number | null;
};

// Os dados vêm sempre da fonte (membro ou inscrição), para refletirem edições; só a linha digitada usa os próprios campos.
export function pessoaDaLinha(l: LinhaComOrigem): Pessoa {
  if (l.membro) return { ...l.membro, origem: "MEMBRO" };
  if (l.inscricao) {
    const i = l.inscricao;
    const feito = lerJaFezCenaculo(i.jaFezCenaculo);
    return {
      nome: i.nomeCompleto,
      telefone: i.telefone,
      email: i.email,
      cidade: i.cidade,
      dataNascimento: i.dataNascimento,
      cenaculoFeito: feito.modo === "SIM" && feito.numero ? Number(feito.numero) : null,
      origem: "INSCRITO",
    };
  }
  return { nome: l.nome ?? "", telefone: l.telefone, email: l.email, cidade: l.cidade, dataNascimento: l.dataNascimento, cenaculoFeito: l.cenaculoFeito, origem: "MANUAL" };
}
