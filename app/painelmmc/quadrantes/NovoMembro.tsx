"use client";

import { FormEvent, useId, useState } from "react";
import { mascararTelefone } from "@/lib/telefone";
import { Campo, ModalFicha, classeEntrada } from "../CamposFicha";
import type { RespostaNovoMembro } from "./novo-membro-actions";

export type GrupoAtivo = { id: string; nome: string };
export type CadastrarMembro = (
  dados: { nome: string; telefone: string; email: string; cidade: string; dataNascimento: string; instagram: string; cenaculoFeito: string },
  grupoIds: string[]
) => Promise<RespostaNovoMembro>;

// Janela para cadastrar um membro sem sair do quadrante. Ao salvar, devolve o membro novo para a tela já o oferecer na lista.
export default function NovoMembro({ grupos, cadastrar, aoCadastrar, aoFechar }: { grupos: GrupoAtivo[]; cadastrar: CadastrarMembro; aoCadastrar: (m: { id: string; nome: string }) => void; aoFechar: () => void }) {
  const id = useId();
  const [v, setV] = useState({ nome: "", telefone: "", email: "", cidade: "", dataNascimento: "", instagram: "", cenaculoFeito: "" });
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const campo = (n: string) => `${id}-${n}`;
  const invalido = (n: string) => (erros[n] ? true : undefined);
  const muda = (n: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [n]: n === "telefone" ? mascararTelefone(e.target.value) : e.target.value });
  const alternar = (g: string) =>
    setMarcados((antes) => {
      const novo = new Set(antes);
      if (novo.has(g)) novo.delete(g);
      else novo.add(g);
      return novo;
    });

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setEnviando(true);
    try {
      const r = await cadastrar(v, Array.from(marcados));
      if (r.ok) {
        aoCadastrar({ id: r.id, nome: r.nome });
        aoFechar();
      } else {
        setErros(r.erros && Object.keys(r.erros).length > 0 ? { ...r.erros, _geral: r.mensagem } : { _geral: r.mensagem });
      }
    } catch {
      setErros({ _geral: "Não foi possível cadastrar. Confira se você ainda está logado e tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <ModalFicha titulo="Cadastrar novo membro" aoFechar={aoFechar}>
      <form onSubmit={aoEnviar} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4" noValidate>
        {erros._geral && (
          <p role="alert" className="md:col-span-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded p-3">
            {erros._geral}
          </p>
        )}
        <Campo id={campo("nome")} rotulo="Nome completo" erro={erros.nome} largo>
          <input id={campo("nome")} value={v.nome} onChange={muda("nome")} maxLength={100} aria-invalid={invalido("nome")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("telefone")} rotulo="Telefone" erro={erros.telefone}>
          <input id={campo("telefone")} type="tel" value={v.telefone} onChange={muda("telefone")} aria-invalid={invalido("telefone")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("email")} rotulo="E-mail" erro={erros.email}>
          <input id={campo("email")} type="email" value={v.email} onChange={muda("email")} maxLength={254} aria-invalid={invalido("email")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("cidade")} rotulo="Cidade" erro={erros.cidade}>
          <input id={campo("cidade")} value={v.cidade} onChange={muda("cidade")} maxLength={80} aria-invalid={invalido("cidade")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("nascimento")} rotulo="Data de nascimento" erro={erros.dataNascimento}>
          <input id={campo("nascimento")} type="date" value={v.dataNascimento} onChange={muda("dataNascimento")} aria-invalid={invalido("dataNascimento")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("instagram")} rotulo="Instagram" erro={erros.instagram}>
          <input id={campo("instagram")} value={v.instagram} onChange={muda("instagram")} maxLength={60} placeholder="@usuario" aria-invalid={invalido("instagram")} className={classeEntrada} />
        </Campo>
        <Campo id={campo("cenaculo")} rotulo="Cenáculo que fez (nº)" erro={erros.cenaculoFeito}>
          <input id={campo("cenaculo")} type="number" min={1} max={999} value={v.cenaculoFeito} onChange={muda("cenaculoFeito")} aria-invalid={invalido("cenaculoFeito")} className={classeEntrada} />
        </Campo>

        <fieldset className="md:col-span-2">
          <legend className="block text-xs font-bold text-gray-600 mb-1">Grupos (marque pelo menos um)</legend>
          <div className="flex flex-wrap gap-2">
            {grupos.map((g) => (
              <label key={g.id} className="flex items-center gap-1.5 bg-white border border-gray-300 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-gray-50 shadow-sm">
                <input type="checkbox" checked={marcados.has(g.id)} onChange={() => alternar(g.id)} className="text-cenaculo-blue w-4 h-4 rounded border-gray-300" />
                <span className="text-xs font-bold text-gray-700">{g.nome}</span>
              </label>
            ))}
            {grupos.length === 0 && <p className="text-xs text-red-500">Nenhum grupo ativo. Cadastre os grupos na tela Grupos antes.</p>}
          </div>
        </fieldset>

        <div className="md:col-span-2 flex justify-end gap-3 pt-2">
          <button type="button" onClick={aoFechar} className="border border-gray-300 text-gray-700 font-bold px-5 py-2.5 rounded hover:bg-gray-50 transition">
            Cancelar
          </button>
          <button type="submit" disabled={enviando} className="bg-cenaculo-blue text-white font-bold px-6 py-2.5 rounded hover:bg-[#1a1d7a] disabled:opacity-50 transition">
            {enviando ? "Cadastrando..." : "Cadastrar membro"}
          </button>
        </div>
      </form>
    </ModalFicha>
  );
}
