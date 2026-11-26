// Os cargos das contas do painel e o que cada um pode fazer. Sem banco, para ser fácil de testar e de usar no navegador.
//
// ADMIN       tudo, inclusive criar e editar as contas (convites, cargos, senhas).
// COORDENACAO tudo, menos criar e editar contas.
// SECRETARIA  só ver e editar as fichas dos inscritos (adulto e Kids), ver a lista de espera e usar os quadrantes.
//             Não exclui nada, não escreve notas internas, e não acessa eventos, galeria nem frequência.
//
// Na prática são três áreas:
//   fichas, lista de espera (só ver) e quadrantes ... os três cargos (basta estar logado)
//   gestão do painel ................................ ADMIN e COORDENACAO (podeGerir)
//   usuários ........................................ só ADMIN

export const PAPEIS = ["ADMIN", "COORDENACAO", "SECRETARIA"] as const;
export type Papel = (typeof PAPEIS)[number];

// Cargos que um convite pode criar e que o admin pode atribuir. ADMIN fica de fora: só nasce pelo script do primeiro admin.
export const PAPEIS_DE_CONTA = ["COORDENACAO", "SECRETARIA"] as const;
export type PapelDeConta = (typeof PAPEIS_DE_CONTA)[number];

export function ehPapelDeConta(valor: unknown): valor is PapelDeConta {
  return typeof valor === "string" && (PAPEIS_DE_CONTA as readonly string[]).includes(valor);
}

export const ROTULO_PAPEL: Record<Papel, string> = {
  ADMIN: "Administrador",
  COORDENACAO: "Coordenação",
  SECRETARIA: "Secretaria",
};

// Cargo desconhecido (por exemplo, um valor antigo no banco) mostra o de menos poder, a secretaria.
export function rotuloDoPapel(papel: string | null | undefined): string {
  return ROTULO_PAPEL[(papel as Papel) ?? "SECRETARIA"] ?? ROTULO_PAPEL.SECRETARIA;
}

// Gestão do painel: eventos, galeria, frequência, excluir fichas, escrever notas, lista de espera (excluir) e a planilha de frequência.
// Cargo desconhecido NÃO gere nada (a regra é liberar só quem está na lista).
export function podeGerir(papel: string | null | undefined): boolean {
  return papel === "ADMIN" || papel === "COORDENACAO";
}
