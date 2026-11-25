// Meta de inscritos de um curso. O contador só sinaliza: passar da meta não fecha as inscrições.
export const META_PADRAO = 50;
export const META_MAXIMA = 9999;

export type ProgressoMeta = {
  total: number;
  meta: number;
  /** 0 a 100 (a barra nunca passa de 100, mesmo com inscritos além da meta). */
  porcentagem: number;
  atingida: boolean;
  faltam: number;
};

export function progressoMeta(total: number, meta: number): ProgressoMeta {
  const metaSegura = Number.isFinite(meta) && meta > 0 ? meta : META_PADRAO;
  const totalSeguro = Math.max(0, total);
  return {
    total: totalSeguro,
    meta: metaSegura,
    porcentagem: Math.min(100, Math.round((totalSeguro / metaSegura) * 100)),
    atingida: totalSeguro >= metaSegura,
    faltam: Math.max(0, metaSegura - totalSeguro),
  };
}

// Lê a meta digitada no painel. Devolve null se não for um inteiro de 1 a META_MAXIMA.
export function lerMeta(valor: FormDataEntryValue | null | undefined): number | null {
  if (typeof valor !== "string" || !/^\d{1,4}$/.test(valor.trim())) return null;
  const n = Number(valor.trim());
  return n >= 1 && n <= META_MAXIMA ? n : null;
}

// Quantos inscritos cada evento tem. Kids conta as crianças (InscricaoKids); os demais, as inscrições de adultos.
export async function contarInscritos(eventos: { id: string; tipo: string }[]): Promise<Record<string, number>> {
  // Carregado aqui dentro para que importar só as funções puras (progressoMeta, lerMeta) não abra conexão com o banco.
  const { default: prisma } = await import("@/lib/prisma");
  const contagens: Record<string, number> = Object.fromEntries(eventos.map((e) => [e.id, 0]));
  const idsKids = eventos.filter((e) => e.tipo === "KIDS").map((e) => e.id);
  const idsAdultos = eventos.filter((e) => e.tipo !== "KIDS").map((e) => e.id);

  const [adultos, kids] = await Promise.all([
    idsAdultos.length
      ? prisma.inscricao.groupBy({ by: ["eventoId"], where: { eventoId: { in: idsAdultos } }, _count: { _all: true } })
      : [],
    idsKids.length
      ? prisma.inscricaoKids.groupBy({ by: ["eventoId"], where: { eventoId: { in: idsKids } }, _count: { _all: true } })
      : [],
  ]);

  for (const linha of [...adultos, ...kids]) contagens[linha.eventoId] = linha._count._all;
  return contagens;
}
