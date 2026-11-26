"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import type { LinhaGrupo } from "@/lib/grupos";
import type { Resultado } from "@/lib/grupos";
import { DIAS_DA_SEMANA } from "@/lib/grupos-regras";
import { adicionarCoord, alternarAtivo, cadastrarIniciais, criar, editar, excluir, removerCoord } from "./actions";

const entrada = "w-full p-2.5 border border-gray-300 rounded text-sm bg-white outline-none focus:ring-2 focus:ring-cenaculo-gold";
const botao = "text-xs font-bold px-3 py-1.5 rounded border transition";

type Membro = { id: string; nome: string };
type Form = { nome: string; dia: string; horario: string; local: string; descricao: string; restrito: boolean };
const vazio: Form = { nome: "", dia: "", horario: "", local: "", descricao: "", restrito: false };

// Campos do grupo (nome, dia, horário, local e o texto da página pública), usados no cadastro e na edição.
function CamposDoGrupo({ valor, aoMudar, prefixo }: { valor: Form; aoMudar: (v: Form) => void; prefixo: string }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
      <div className="md:col-span-2">
        <label htmlFor={`${prefixo}-nome`} className="block text-xs font-bold text-gray-600 mb-1">Nome do grupo</label>
        <input id={`${prefixo}-nome`} value={valor.nome} onChange={(e) => aoMudar({ ...valor, nome: e.target.value })} maxLength={60} required className={entrada} />
      </div>
      <div>
        <label htmlFor={`${prefixo}-dia`} className="block text-xs font-bold text-gray-600 mb-1">Dia</label>
        <select id={`${prefixo}-dia`} value={valor.dia} onChange={(e) => aoMudar({ ...valor, dia: e.target.value })} className={entrada}>
          <option value="">Não definido</option>
          {DIAS_DA_SEMANA.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${prefixo}-horario`} className="block text-xs font-bold text-gray-600 mb-1">Horário</label>
        <input id={`${prefixo}-horario`} value={valor.horario} onChange={(e) => aoMudar({ ...valor, horario: e.target.value })} maxLength={20} placeholder="ex.: 19h30" className={entrada} />
      </div>
      <div className="md:col-span-4">
        <label htmlFor={`${prefixo}-local`} className="block text-xs font-bold text-gray-600 mb-1">Local</label>
        <input id={`${prefixo}-local`} value={valor.local} onChange={(e) => aoMudar({ ...valor, local: e.target.value })} maxLength={120} placeholder="ex.: Casa da Zilda, ou A combinar" className={entrada} />
      </div>
      <div className="md:col-span-4">
        <label htmlFor={`${prefixo}-descricao`} className="block text-xs font-bold text-gray-600 mb-1">Descrição (aparece na página Sobre)</label>
        <input id={`${prefixo}-descricao`} value={valor.descricao} onChange={(e) => aoMudar({ ...valor, descricao: e.target.value })} maxLength={200} placeholder="ex.: Leitura e partilha do Evangelho." className={entrada} />
      </div>
      <label className="md:col-span-4 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={valor.restrito} onChange={(e) => aoMudar({ ...valor, restrito: e.target.checked })} className="w-4 h-4" />
        Grupo de serviço, restrito para Cenantes (mostra um aviso na página Sobre)
      </label>
    </div>
  );
}

export default function GerenciadorGrupos({ grupos, anos, ano, membros }: { grupos: LinhaGrupo[]; anos: number[]; ano: number; membros: Membro[] }) {
  const [novo, setNovo] = useState<Form>(vazio);
  const [erroNovo, setErroNovo] = useState("");
  const [aviso, setAviso] = useState("");
  const [editando, setEditando] = useState<{ id: string; form: Form } | null>(null);
  const [erroLinha, setErroLinha] = useState<{ id: string; mensagem: string } | null>(null);
  const [escolhido, setEscolhido] = useState<Record<string, string>>({}); // membro escolhido para coordenar, por grupo
  const [ocupado, setOcupado] = useState(false);

  // Roda uma ação do servidor; se ela recusar, mostra o motivo no cartão do grupo.
  async function executar(grupoId: string, acao: () => Promise<Resultado>): Promise<boolean> {
    setErroLinha(null);
    setAviso("");
    setOcupado(true);
    try {
      const r = await acao();
      if (!r.ok) setErroLinha({ id: grupoId, mensagem: r.mensagem });
      return r.ok;
    } catch {
      setErroLinha({ id: grupoId, mensagem: "Não foi possível concluir. Confira se você ainda está logado e tente de novo." });
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function aoCriar(e: FormEvent) {
    e.preventDefault();
    setErroNovo("");
    setAviso("");
    setOcupado(true);
    try {
      const r = await criar(novo);
      if (r.ok) {
        setNovo(vazio);
        setAviso(`Grupo "${novo.nome.trim()}" cadastrado.`);
      } else {
        setErroNovo(r.mensagem);
      }
    } catch {
      setErroNovo("Não foi possível salvar. Confira se você ainda está logado e tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function aoCadastrarIniciais() {
    setErroNovo("");
    setAviso("");
    setOcupado(true);
    try {
      const r = await cadastrarIniciais();
      const partes = [`${r.criados ?? 0} grupo(s) cadastrado(s)`];
      if (r.completados) partes.push(`${r.completados} completado(s) com dia, horário e local`);
      setAviso(partes.join(", ") + ".");
    } catch {
      setErroNovo("Não foi possível cadastrar. Confira se você ainda está logado e tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function aoSalvarEdicao() {
    if (!editando) return;
    const ok = await executar(editando.id, () => editar(editando.id, editando.form));
    if (ok) setEditando(null);
  }

  function aoExcluir(g: LinhaGrupo) {
    const sim = window.confirm(
      `Excluir o grupo "${g.nome}"?\n\n` +
        `Os ${g.totalMembros} membro(s) deixam de estar nele e os coordenadores de TODOS os anos deste grupo são apagados. ` +
        "As pessoas e as presenças NÃO são apagadas.\n\nSe só quiser tirar o grupo das listas, use Desativar."
    );
    if (sim) executar(g.id, () => excluir(g.id));
  }

  async function aoAdicionarCoordenador(g: LinhaGrupo) {
    const membroId = escolhido[g.id];
    if (!membroId) return setErroLinha({ id: g.id, mensagem: "Escolha um membro para adicionar." });
    const ok = await executar(g.id, () => adicionarCoord(g.id, membroId, ano));
    if (ok) setEscolhido({ ...escolhido, [g.id]: "" });
  }

  return (
    <div className="space-y-8">
      {/* ---------- ano ---------- */}
      <section aria-label="Ano dos coordenadores" className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-gray-700 mr-1">Coordenadores de:</span>
        {anos.map((a) => (
          <Link
            key={a}
            href={`/painelmmc/grupos?ano=${a}`}
            aria-current={a === ano ? "page" : undefined}
            className={`px-4 py-1.5 rounded-full text-sm font-bold border transition ${a === ano ? "bg-cenaculo-blue text-white border-cenaculo-blue" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
          >
            {a}
          </Link>
        ))}
      </section>

      {aviso && <p role="status" className="bg-green-50 border border-green-200 text-green-800 text-sm rounded p-3">{aviso}</p>}

      {/* ---------- novo grupo ---------- */}
      <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <h2 className="text-xl font-bold text-gray-800 mb-4">Novo grupo</h2>
        <form onSubmit={aoCriar} className="space-y-4">
          <CamposDoGrupo valor={novo} aoMudar={(v) => { setNovo(v); setErroNovo(""); }} prefixo="novo" />
          {erroNovo && <p role="alert" className="text-sm text-red-600">{erroNovo}</p>}
          <div className="flex flex-wrap gap-3 items-center">
            <button type="submit" disabled={ocupado} className="bg-cenaculo-blue text-white font-bold py-2.5 px-6 rounded hover:bg-[#1a1d7a] disabled:opacity-50 transition">
              + Cadastrar grupo
            </button>
            <button type="button" disabled={ocupado} onClick={aoCadastrarIniciais} className="border border-gray-300 text-gray-700 font-bold py-2.5 px-5 rounded hover:bg-gray-50 disabled:opacity-50 transition text-sm">
              Cadastrar os grupos da página Sobre
            </button>
          </div>
          <p className="text-xs text-gray-500">
            O botão da página Sobre cadastra os 6 grupos com dia, horário e local. Pode ser repetido sem duplicar: o que já existe só é completado.
          </p>
        </form>
      </section>

      {/* ---------- grupos ---------- */}
      <section aria-label="Grupos" className="space-y-4">
        {grupos.length === 0 && (
          <p className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
            Nenhum grupo cadastrado ainda. Use o botão acima para cadastrar os grupos da página Sobre, ou crie um por vez.
          </p>
        )}

        {grupos.map((g) => {
          const emEdicao = editando?.id === g.id;
          const jaCoordenam = new Set(g.coordenadores.map((c) => c.membroId));
          return (
            <article key={g.id} aria-label={g.nome} className={`bg-white rounded-xl shadow-sm border p-5 ${g.ativo ? "border-gray-200" : "border-gray-200 bg-gray-50"}`}>
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div>
                  <h3 className={`text-lg font-extrabold ${g.ativo ? "text-cenaculo-blue" : "text-gray-500"}`}>
                    {g.nome}
                    {!g.ativo && <span className="ml-2 text-xs font-bold bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full align-middle">Desativado</span>}
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    {[g.dia, g.horario].filter(Boolean).join(" às ") || "Dia e horário não definidos"}
                    {g.local ? ` · ${g.local}` : ""}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">{g.totalMembros} membro(s)</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={ocupado} onClick={() => { setErroLinha(null); setEditando({ id: g.id, form: { nome: g.nome, dia: g.dia ?? "", horario: g.horario ?? "", local: g.local ?? "", descricao: g.descricao ?? "", restrito: g.restrito ?? false } }); }} className={`${botao} border-gray-300 text-gray-700 hover:bg-gray-50`}>
                    Editar
                  </button>
                  <button type="button" disabled={ocupado} onClick={() => executar(g.id, () => alternarAtivo(g.id, !g.ativo))} className={`${botao} ${g.ativo ? "border-amber-300 text-amber-700 hover:bg-amber-50" : "border-green-300 text-green-700 hover:bg-green-50"}`}>
                    {g.ativo ? "Desativar" : "Ativar"}
                  </button>
                  <button type="button" disabled={ocupado} onClick={() => aoExcluir(g)} className={`${botao} border-red-200 text-red-600 hover:bg-red-50`}>
                    Excluir
                  </button>
                </div>
              </div>

              {emEdicao && (
                <div className="mt-4 border-t border-gray-100 pt-4 space-y-3">
                  <CamposDoGrupo valor={editando.form} aoMudar={(form) => setEditando({ id: g.id, form })} prefixo={`ed-${g.id}`} />
                  <div className="flex gap-2">
                    <button type="button" disabled={ocupado} onClick={aoSalvarEdicao} className={`${botao} bg-cenaculo-blue text-white border-cenaculo-blue`}>Salvar</button>
                    <button type="button" onClick={() => { setEditando(null); setErroLinha(null); }} className={`${botao} border-gray-300 text-gray-700`}>Cancelar</button>
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-gray-100 pt-4">
                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider mb-2">Coordenação em {ano}</p>
                <ul className="flex flex-wrap gap-2 mb-3">
                  {g.coordenadores.map((c) => (
                    <li key={c.id} className="flex items-center gap-1 bg-blue-50 border border-blue-100 text-cenaculo-blue text-sm font-bold pl-3 pr-1 py-1 rounded-full">
                      {c.nome}
                      <button type="button" disabled={ocupado} onClick={() => executar(g.id, () => removerCoord(c.id))} aria-label={`Remover ${c.nome} da coordenação de ${g.nome} em ${ano}`} className="w-6 h-6 rounded-full text-gray-500 hover:bg-red-100 hover:text-red-600 transition">
                        &times;
                      </button>
                    </li>
                  ))}
                  {g.coordenadores.length === 0 && <li className="text-sm text-gray-400 italic">Nenhum coordenador definido para {ano}.</li>}
                </ul>
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <select aria-label={`Membro para coordenar ${g.nome} em ${ano}`} value={escolhido[g.id] ?? ""} onChange={(e) => setEscolhido({ ...escolhido, [g.id]: e.target.value })} className={`${entrada} sm:max-w-xs`}>
                    <option value="">Escolher membro...</option>
                    {membros.filter((m) => !jaCoordenam.has(m.id)).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                  <button type="button" disabled={ocupado} onClick={() => aoAdicionarCoordenador(g)} aria-label={`Adicionar coordenador a ${g.nome}`} className={`${botao} border-cenaculo-blue text-cenaculo-blue hover:bg-cenaculo-blue hover:text-white`}>
                    + Adicionar coordenador
                  </button>
                </div>
              </div>

              {erroLinha?.id === g.id && <p role="alert" className="mt-3 text-sm text-red-600">{erroLinha.mensagem}</p>}
            </article>
          );
        })}
      </section>
    </div>
  );
}
