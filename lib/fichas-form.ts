// Pequenas regras dos formulários de edição de ficha. Sem banco e sem bibliotecas, para rodar no navegador e ser fácil de testar.

// "Já fez Cenáculo?" é gravado como texto: "Não fez" ou "Fez o 82º" (o mesmo formato do formulário público).
export type ModoCenaculo = "NAO" | "SIM" | "ORIGINAL";

// Lê o texto gravado. Um valor que não segue nenhum dos dois formatos (fichas antigas) vira "ORIGINAL": a tela oferece
// manter o que está lá, em vez de apagar ou trocar sem a pessoa querer.
export function lerJaFezCenaculo(valor: string | null | undefined): { modo: ModoCenaculo; numero: string } {
  if (valor === "Não fez") return { modo: "NAO", numero: "" };
  const m = /^Fez o (\d{1,3})º$/.exec(valor ?? "");
  if (m) return { modo: "SIM", numero: m[1] };
  return { modo: "ORIGINAL", numero: "" };
}

export function textoJaFezCenaculo(modo: ModoCenaculo, numero: string, original: string | null | undefined): string {
  if (modo === "NAO") return "Não fez";
  if (modo === "SIM") return `Fez o ${numero.trim()}º`;
  return original ?? "";
}

// As opções de uma lista fixa, mais o valor que já está gravado se ele não for um deles (fichas antigas ou textos livres),
// para a tela nunca perder um dado só por abrir e salvar.
export function opcoesCom(atual: string | null | undefined, lista: readonly string[]): string[] {
  return atual && !lista.includes(atual) ? [...lista, atual] : [...lista];
}

// yyyy-mm-dd para o campo de data (as datas ficam em UTC, à meia-noite, no banco).
export function dataParaCampo(data: Date | string): string {
  return new Date(data).toISOString().slice(0, 10);
}
