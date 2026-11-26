"use server";

import { revalidatePath } from "next/cache";
import { exigirGestao } from "@/lib/auth";
import { criarMembro } from "@/lib/membros";
import type { EntradaMembro } from "@/lib/membros-regras";

// Cadastro rápido de membro durante a montagem do quadrante. Cadastrar membro é da gestão (admin e coordenação), como na tela de
// frequência: a secretaria não passa, mesmo que chame a ação por fora da tela. Fica em arquivo próprio porque as ações de
// quadrantes (actions.ts) são abertas aos três cargos.

export type RespostaNovoMembro = { ok: true; id: string; nome: string } | { ok: false; mensagem: string; erros?: Record<string, string> };

export async function cadastrarMembroRapido(dados: EntradaMembro, grupoIds: string[]): Promise<RespostaNovoMembro> {
  await exigirGestao();
  const r = await criarMembro(dados, grupoIds);
  if (!r.ok) return { ok: false, mensagem: r.mensagem, erros: r.erros as Record<string, string> | undefined };
  revalidatePath("/painelmmc/quadrantes", "layout");
  revalidatePath("/painelmmc/frequencia");
  const nome = typeof dados.nome === "string" ? dados.nome.trim().replace(/\s+/g, " ") : "";
  return { ok: true, id: r.id, nome };
}
