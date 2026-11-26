// Regras dos dados de um membro da comunidade (quem aparece na frequência e nas equipes dos quadrantes).
// Sem banco e sem bibliotecas, para rodar também no navegador. Só o nome é obrigatório: os membros antigos não têm os demais dados.
import { telefoneValido, mascararTelefone } from "./telefone";
import { limparTexto } from "./grupos-regras";

export const CENACULO_MAXIMO = 999;

export type EntradaMembro = {
  nome?: unknown;
  telefone?: unknown;
  email?: unknown;
  cidade?: unknown;
  dataNascimento?: unknown; // yyyy-mm-dd
  instagram?: unknown;
  cenaculoFeito?: unknown; // número do Cenáculo que a pessoa fez
};

export type DadosMembro = {
  nome: string;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  dataNascimento: Date | null;
  instagram: string | null;
  cenaculoFeito: number | null;
};

export type CampoMembro = keyof DadosMembro;
export type ResultadoValidacao = { ok: true; dados: DadosMembro } | { ok: false; erros: Partial<Record<CampoMembro, string>> };

const texto = (v: unknown) => (typeof v === "string" ? limparTexto(v) : "");

function lerData(t: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d : null;
}

// "@fulano", "fulano" e o endereço completo do perfil viram "fulano".
export function normalizarInstagram(bruto: string): string {
  return bruto
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "")
    .trim();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validarMembro(entrada: EntradaMembro): ResultadoValidacao {
  const erros: Partial<Record<CampoMembro, string>> = {};

  const nome = texto(entrada.nome);
  if (!nome) erros.nome = "Nome é obrigatório.";
  else if (nome.length > 100) erros.nome = "Nome: máximo de 100 caracteres.";

  const telBruto = texto(entrada.telefone);
  let telefone: string | null = null;
  if (telBruto) {
    if (!telefoneValido(telBruto)) erros.telefone = "Telefone inválido. Use DDD + número.";
    else telefone = mascararTelefone(telBruto);
  }

  const emailBruto = texto(entrada.email).toLowerCase();
  let email: string | null = null;
  if (emailBruto) {
    if (emailBruto.length > 254 || !EMAIL.test(emailBruto)) erros.email = "E-mail inválido.";
    else email = emailBruto;
  }

  const cidade = texto(entrada.cidade) || null;
  if (cidade && cidade.length > 80) erros.cidade = "Cidade: máximo de 80 caracteres.";

  const nascBruto = texto(entrada.dataNascimento);
  let dataNascimento: Date | null = null;
  if (nascBruto) {
    const d = lerData(nascBruto);
    if (!d || d.getUTCFullYear() < 1900) erros.dataNascimento = "Data de nascimento inválida.";
    else if (d.getTime() > Date.now()) erros.dataNascimento = "Data de nascimento não pode estar no futuro.";
    else dataNascimento = d;
  }

  const insta = normalizarInstagram(texto(entrada.instagram));
  let instagram: string | null = null;
  if (insta) {
    if (!/^[A-Za-z0-9._]{1,30}$/.test(insta)) erros.instagram = "Instagram inválido. Use só o nome de usuário (ex.: @cenaculo).";
    else instagram = insta;
  }

  const cenBruto = texto(entrada.cenaculoFeito);
  let cenaculoFeito: number | null = null;
  if (cenBruto) {
    const n = /^\d{1,3}$/.test(cenBruto) ? Number(cenBruto) : NaN;
    if (!Number.isInteger(n) || n < 1 || n > CENACULO_MAXIMO) erros.cenaculoFeito = `Número do Cenáculo: de 1 a ${CENACULO_MAXIMO}.`;
    else cenaculoFeito = n;
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return { ok: true, dados: { nome, telefone, email, cidade, dataNascimento, instagram, cenaculoFeito } };
}

// Lê os campos de um FormData da tela de membros.
export function entradaDoFormulario(f: FormData): EntradaMembro {
  const g = (k: string) => f.get(k) ?? "";
  return {
    nome: g("nome"),
    telefone: g("telefone"),
    email: g("email"),
    cidade: g("cidade"),
    dataNascimento: g("dataNascimento"),
    instagram: g("instagram"),
    cenaculoFeito: g("cenaculoFeito"),
  };
}

// Aniversário (dia/mês) para mostrar nas listas, sem o ano: "20/05".
export function aniversario(data: Date | string | null | undefined): string {
  if (!data) return "";
  const iso = new Date(data).toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}
