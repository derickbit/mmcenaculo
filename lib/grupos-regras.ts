// Regras dos grupos pós-cenáculo que não precisam de banco (por isso ficam separadas de lib/grupos.ts e são fáceis de testar
// e de usar no navegador). Não confundir com os grupos DO RETIRO (Nossa Senhora Rainha da Paz...), que são seções do quadrante.

export const DIAS_DA_SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;

export const ANO_MINIMO = 2000;
export const ANO_MAXIMO = 2100;

// Os grupos que aparecem na página pública /sobre (cartões dos grupos). Entram pelo botão da tela de grupos (nunca pela migration: o restaurar do backup exige
// um banco vazio). Os nomes seguem os que o painel de frequência já usava.
export type GrupoInicial = { nome: string; dia: string; horario: string; local: string; descricao: string; restrito: boolean; imagem: string };
export const GRUPOS_INICIAIS: readonly GrupoInicial[] = [
  { nome: "Salve Maria", dia: "Quarta-feira", horario: "19h30", local: "Igreja Nossa Senhora de Fátima (R. Frederico Trebbi, 68)", descricao: "Animação, Música, Oração e partilha.", restrito: true, imagem: "/images/cardSalve.jpg" },
  { nome: "Marta e Maria", dia: "Segunda-feira", horario: "19h30", local: "Local a combinar previamente", descricao: "Confecção de lembrancinhas, ornamentação de ambientes, oração e partilha.", restrito: true, imagem: "/images/cardMarta.jpg" },
  { nome: "Coração Andarilho", dia: "Terça-feira", horario: "20h", local: "Local a combinar previamente", descricao: "Leva a Oração do Terço aos lares de quem precisa.", restrito: false, imagem: "/images/cardCoraçãoAndarilho.jpg" },
  { nome: "Cenáculo Online", dia: "Segunda-feira", horario: "20h", local: "Online pelo Google Meet", descricao: "Leitura e partilha do Evangelho.", restrito: false, imagem: "/images/cardOnline.jpg" },
  { nome: "São Gabriel", dia: "Sexta-feira", horario: "19h30", local: "Local a combinar previamente", descricao: "Oração, partilha, anuncia o Movimento e a Devoção Mariana.", restrito: false, imagem: "/images/cardSaoGabriel.jpg" },
  { nome: "Gabaon", dia: "Sexta-feira", horario: "12h às 13h", local: "Santuário de Adoração (R. 7 de Setembro, 145 - Centro)", descricao: "Adoração ao Santíssimo Sacramento, Oração do Terço e partilha do Evangelho.", restrito: false, imagem: "/images/cardGabaon.jpg" },
];

// Espaços repetidos viram um só, e as pontas são aparadas.
export const limparTexto = (s: string) => s.trim().replace(/\s+/g, " ");

// Chave para comparar nomes: sem acento, sem diferenciar maiúsculas de minúsculas, espaços normalizados.
// "São Gabriel", "sao gabriel" e " SÃO  GABRIEL " são o mesmo grupo.
export function chaveDoNome(nome: string): string {
  return limparTexto(nome)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export type DadosGrupo = { nome: string; dia: string | null; horario: string | null; local: string | null; descricao: string | null; restrito: boolean };
export type ResultadoValidacao = { ok: true; dados: DadosGrupo } | { ok: false; mensagem: string };

// Valida o que vem do formulário. Dia, horário, local e descrição são opcionais (vazio vira nulo); restrito só vale se vier true.
export function validarDadosGrupo(entrada: { nome?: unknown; dia?: unknown; horario?: unknown; local?: unknown; descricao?: unknown; restrito?: unknown }): ResultadoValidacao {
  const texto = (v: unknown) => (typeof v === "string" ? limparTexto(v) : "");

  const nome = texto(entrada.nome);
  if (nome.length < 2) return { ok: false, mensagem: "Informe o nome do grupo (pelo menos 2 letras)." };
  if (nome.length > 60) return { ok: false, mensagem: "O nome do grupo pode ter no máximo 60 caracteres." };

  const dia = texto(entrada.dia);
  if (dia && !(DIAS_DA_SEMANA as readonly string[]).includes(dia)) return { ok: false, mensagem: "Escolha um dia da semana válido." };

  const horario = texto(entrada.horario);
  if (horario.length > 20) return { ok: false, mensagem: "O horário pode ter no máximo 20 caracteres (ex.: 19h30)." };

  const local = texto(entrada.local);
  if (local.length > 120) return { ok: false, mensagem: "O local pode ter no máximo 120 caracteres." };

  const descricao = texto(entrada.descricao);
  if (descricao.length > 200) return { ok: false, mensagem: "A descrição pode ter no máximo 200 caracteres." };

  return { ok: true, dados: { nome, dia: dia || null, horario: horario || null, local: local || null, descricao: descricao || null, restrito: entrada.restrito === true } };
}

// Ano da coordenação: inteiro entre ANO_MINIMO e ANO_MAXIMO. Aceita número ou texto ("2026").
export function lerAno(valor: unknown): number | null {
  const n = typeof valor === "string" && /^\d{4}$/.test(valor.trim()) ? Number(valor.trim()) : valor;
  return typeof n === "number" && Number.isInteger(n) && n >= ANO_MINIMO && n <= ANO_MAXIMO ? n : null;
}

// O ano de hoje no horário de Brasília (o servidor roda em UTC: perto da virada, o ano de lá seria outro).
export function anoAtualNoBrasil(agora: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(agora));
}
