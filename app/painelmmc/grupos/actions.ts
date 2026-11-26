"use server";

import { revalidatePath } from "next/cache";
import { exigirGestao } from "@/lib/auth";
import {
  adicionarCoordenador,
  cadastrarGruposIniciais,
  criarGrupo,
  definirAtivo,
  editarGrupo,
  excluirGrupo,
  removerCoordenador,
  type Resultado,
} from "@/lib/grupos";

// Gestão dos grupos pós-cenáculo e dos coordenadores de cada ano. TODA ação começa conferindo que quem pede é admin ou
// coordenação (a secretaria não passa, mesmo que chame a ação por fora da tela). Quem escreve aqui mexe também na frequência,
// que lista os grupos para a chamada e para o cadastro de membros.

const atualizar = () => {
  revalidatePath("/painelmmc/grupos");
  revalidatePath("/painelmmc/frequencia");
};

type EntradaGrupo = { nome: string; dia: string; horario: string; local: string; descricao?: string; restrito?: boolean };

export async function criar(entrada: EntradaGrupo): Promise<Resultado> {
  await exigirGestao();
  const r = await criarGrupo(entrada);
  atualizar();
  return r;
}

export async function editar(id: string, entrada: EntradaGrupo): Promise<Resultado> {
  await exigirGestao();
  const r = await editarGrupo(id, entrada);
  atualizar();
  return r;
}

export async function alternarAtivo(id: string, ativo: boolean): Promise<Resultado> {
  await exigirGestao();
  const r = await definirAtivo(id, ativo);
  atualizar();
  return r;
}

export async function excluir(id: string): Promise<Resultado> {
  await exigirGestao();
  const r = await excluirGrupo(id);
  atualizar();
  return r;
}

export async function adicionarCoord(grupoId: string, membroId: string, ano: number): Promise<Resultado> {
  await exigirGestao();
  const r = await adicionarCoordenador({ grupoId, membroId, ano });
  atualizar();
  return r;
}

export async function removerCoord(id: string): Promise<Resultado> {
  await exigirGestao();
  const r = await removerCoordenador(id);
  atualizar();
  return r;
}

export async function cadastrarIniciais(): Promise<Resultado & { criados?: number; completados?: number }> {
  await exigirGestao();
  const r = await cadastrarGruposIniciais();
  atualizar();
  return { ok: true, ...r };
}
