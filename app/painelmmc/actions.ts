"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { exigirSessao, exigirGestao } from "@/lib/auth";
import { editarFichaAdulto, editarFichaKids, type ResultadoEdicao } from "@/lib/fichas";

// Autor da nota: vem da sessão assinada (não de um cookie forjável). O exigirGestao já conferiu que a conta existe, está
// ativa e é de admin ou coordenação: a secretaria lê as notas, mas não escreve novas.
async function usuarioDaSessao() {
  const sessao = await exigirGestao();
  return { id: sessao.sub };
}

export async function adicionarNota(inscricaoId: string, formData: FormData) {
  const texto = formData.get("texto") as string;
  if (!texto) return;

  const usuario = await usuarioDaSessao();

  // Cria a nota na Trilha de Auditoria
  await prisma.observacao.create({
    data: {
      texto,
      inscricaoId,
      usuarioId: usuario.id
    }
  });

  // Atualiza a tela automaticamente
  revalidatePath("/painelmmc");
}

// Nota sobre uma inscrição Kids (fica ligada só à inscrição Kids, nunca à de adulto).
export async function adicionarNotaKids(inscricaoKidsId: string, formData: FormData) {
  const texto = formData.get("texto") as string;
  if (!texto) return;

  const usuario = await usuarioDaSessao();

  await prisma.observacao.create({
    data: { texto, inscricaoKidsId, usuarioId: usuario.id }
  });

  revalidatePath("/painelmmc/kids");
}

// Exclui a inscrição Kids; as notas dela vão junto (cascata). Atende pedidos de exclusão de dados (LGPD).
export async function excluirInscricaoKids(formData: FormData) {
  await exigirGestao(); // a secretaria edita fichas, mas não exclui
  const id = formData.get("id") as string;
  await prisma.inscricaoKids.delete({ where: { id } });
  revalidatePath("/painelmmc/kids");
}

// ---------- editar fichas (os três cargos) ----------

// Quem está logado e com a conta ativa edita fichas: admin, coordenação e secretaria (exigirSessao confere isso no banco).
// `entrada` vem do formulário do navegador e é validada de novo (lib/fichas.ts) com as regras da inscrição.
export async function editarInscricao(inscricaoId: string, entrada: unknown): Promise<ResultadoEdicao> {
  const sessao = await exigirSessao();
  const r = await editarFichaAdulto({ id: inscricaoId, entrada, usuarioId: sessao.sub });
  revalidatePath("/painelmmc");
  return r;
}

export async function editarInscricaoKids(inscricaoKidsId: string, entrada: unknown): Promise<ResultadoEdicao> {
  const sessao = await exigirSessao();
  const r = await editarFichaKids({ id: inscricaoKidsId, entrada, usuarioId: sessao.sub });
  revalidatePath("/painelmmc/kids");
  return r;
}
