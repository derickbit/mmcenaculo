"use server";

import { revalidatePath } from "next/cache";
import { exigirSessao } from "@/lib/auth";
import {
  adicionarInscrito,
  adicionarManual,
  adicionarMembro,
  adicionarSecao,
  criarQuadrante,
  editarLinha,
  editarSecao,
  excluirSecao,
  removerLinha,
  type Resultado,
} from "@/lib/quadrantes";
import type { EntradaManual } from "@/lib/quadrantes-regras";

// Os três cargos (admin, coordenação e secretaria) montam quadrantes. TODA ação começa conferindo que há sessão válida
// (conta ativa, conferida no banco); sem login nada acontece, mesmo chamando a ação por fora da tela.

const atualizar = () => revalidatePath("/painelmmc/quadrantes", "layout");

export async function criar(eventoId: string): Promise<Resultado<{ id: string }>> {
  await exigirSessao();
  const r = await criarQuadrante(eventoId);
  atualizar();
  return r;
}

export async function novaSecao(quadranteId: string, nome: string, cor: string): Promise<Resultado<{ id: string }>> {
  await exigirSessao();
  const r = await adicionarSecao(quadranteId, { nome, cor });
  atualizar();
  return r;
}

export async function alterarSecao(secaoId: string, entrada: { nome?: string; cor?: string }): Promise<Resultado> {
  await exigirSessao();
  const r = await editarSecao(secaoId, entrada);
  atualizar();
  return r;
}

export async function apagarSecao(secaoId: string): Promise<Resultado> {
  await exigirSessao();
  const r = await excluirSecao(secaoId);
  atualizar();
  return r;
}

export async function incluirMembro(secaoId: string, membroId: string, funcao: string): Promise<Resultado> {
  await exigirSessao();
  const r = await adicionarMembro(secaoId, membroId, funcao);
  atualizar();
  return r;
}

export async function incluirInscrito(secaoId: string, inscricaoId: string, funcao: string): Promise<Resultado> {
  await exigirSessao();
  const r = await adicionarInscrito(secaoId, inscricaoId, funcao);
  atualizar();
  return r;
}

export async function incluirManual(secaoId: string, entrada: EntradaManual, funcao: string): Promise<Resultado> {
  await exigirSessao();
  const r = await adicionarManual(secaoId, entrada, funcao);
  atualizar();
  return r;
}

export async function alterarLinha(linhaId: string, entrada: { funcao?: string; manual?: EntradaManual }): Promise<Resultado> {
  await exigirSessao();
  const r = await editarLinha(linhaId, entrada);
  atualizar();
  return r;
}

export async function tirarLinha(linhaId: string): Promise<Resultado> {
  await exigirSessao();
  const r = await removerLinha(linhaId);
  atualizar();
  return r;
}
