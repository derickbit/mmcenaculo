// Os cargos das contas do painel e o que cada um pode fazer. Sem banco, para ser fácil de testar e de usar no navegador.
//
// ADMIN       gere as contas (convites, cargos, senhas) e pode tudo o que a secretaria pode.
// SECRETARIA  edita as fichas dos inscritos e monta os quadrantes, além de tudo o que a coordenação faz.
// COORDENACAO acompanha as inscrições, eventos, frequência e galeria (como sempre fez).

export const PAPEIS = ["ADMIN", "SECRETARIA", "COORDENACAO"] as const;
export type Papel = (typeof PAPEIS)[number];

// Cargos que um convite pode criar e que o admin pode atribuir. ADMIN fica de fora: só nasce pelo script do primeiro admin.
export const PAPEIS_DE_CONTA = ["COORDENACAO", "SECRETARIA"] as const;
export type PapelDeConta = (typeof PAPEIS_DE_CONTA)[number];

export function ehPapelDeConta(valor: unknown): valor is PapelDeConta {
  return typeof valor === "string" && (PAPEIS_DE_CONTA as readonly string[]).includes(valor);
}

export const ROTULO_PAPEL: Record<Papel, string> = {
  ADMIN: "Administrador",
  SECRETARIA: "Secretaria",
  COORDENACAO: "Coordenação",
};

// Cargo desconhecido (por exemplo, um valor antigo no banco) é tratado como o de menos poder, a coordenação.
export function rotuloDoPapel(papel: string | null | undefined): string {
  return ROTULO_PAPEL[(papel as Papel) ?? "COORDENACAO"] ?? ROTULO_PAPEL.COORDENACAO;
}

// Quem pode editar as fichas dos inscritos e montar os quadrantes.
export function podeEditarFichas(papel: string | null | undefined): boolean {
  return papel === "ADMIN" || papel === "SECRETARIA";
}
