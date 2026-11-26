"use client";

import { FormEvent, useId, useState } from "react";
import type { InscricaoKids } from "@prisma/client";
import { PARENTESCOS, PARENTESCO_ROTULOS } from "@/lib/kids";
import { mascararTelefone } from "@/lib/telefone";
import { dataParaCampo, opcoesCom } from "@/lib/fichas-form";
import { editarInscricaoKids } from "./actions";
import { Campo, ModalFicha, botaoEditar, classeEntrada } from "./CamposFicha";

type Ficha = Pick<
  InscricaoKids,
  | "id" | "criancaNome" | "criancaNascimento" | "saudeObservacao" | "saudeComEquipe"
  | "responsavelNome" | "responsavelTelefone" | "responsavelEmail" | "parentesco"
>;

// Botão "Editar ficha" + janela com o formulário da criança e do responsável. O servidor confere o cargo de novo.
export default function EditarFichaKids({ ficha }: { ficha: Ficha }) {
  const [aberto, setAberto] = useState(false);

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className={botaoEditar}>
        Editar ficha
      </button>
    );
  }
  return <Formulario ficha={ficha} aoFechar={() => setAberto(false)} />;
}

function Formulario({ ficha, aoFechar }: { ficha: Ficha; aoFechar: () => void }) {
  const id = useId();

  const [criancaNome, setCriancaNome] = useState(ficha.criancaNome);
  const [criancaNascimento, setCriancaNascimento] = useState(dataParaCampo(ficha.criancaNascimento));
  const [comEquipe, setComEquipe] = useState(ficha.saudeComEquipe);
  const [saude, setSaude] = useState(ficha.saudeObservacao ?? "");
  const [responsavelNome, setResponsavelNome] = useState(ficha.responsavelNome);
  const [responsavelTelefone, setResponsavelTelefone] = useState(ficha.responsavelTelefone);
  const [responsavelEmail, setResponsavelEmail] = useState(ficha.responsavelEmail);
  const [parentesco, setParentesco] = useState(ficha.parentesco);

  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const campo = (nome: string) => `${id}-${nome}`;
  const invalido = (nome: string) => (erros[nome] ? true : undefined);

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setEnviando(true);
    try {
      const r = await editarInscricaoKids(ficha.id, {
        criancaNome,
        criancaNascimento,
        saudeComEquipe: comEquipe,
        saudeObservacao: comEquipe ? "" : saude,
        responsavelNome,
        responsavelTelefone,
        responsavelEmail,
        parentesco,
      });
      if (r.ok) aoFechar();
      else setErros(r.erros);
    } catch {
      setErros({ _geral: "Não foi possível salvar. Confira se você ainda está logado e tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <ModalFicha titulo="Editar ficha Kids" aoFechar={aoFechar}>
      <form onSubmit={aoEnviar} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4" noValidate>
        {erros._geral && (
          <p role="alert" className="md:col-span-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded p-3">
            {erros._geral}
          </p>
        )}

        <p className="md:col-span-2 text-xs text-gray-500 uppercase font-bold tracking-wider">Criança</p>

        <Campo id={campo("crianca")} rotulo="Primeiro nome da criança" erro={erros.criancaNome}>
          <input id={campo("crianca")} value={criancaNome} onChange={(e) => setCriancaNome(e.target.value)} maxLength={40} aria-invalid={invalido("criancaNome")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("nascimento")} rotulo="Data de nascimento" erro={erros.criancaNascimento}>
          <input id={campo("nascimento")} type="date" value={criancaNascimento} onChange={(e) => setCriancaNascimento(e.target.value)} aria-invalid={invalido("criancaNascimento")} className={classeEntrada} />
        </Campo>

        <div className="md:col-span-2 bg-orange-50/50 rounded p-4 grid gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" checked={comEquipe} onChange={(e) => setComEquipe(e.target.checked)} />
            Prefere falar sobre a saúde direto com a equipe no dia
          </label>
          {!comEquipe && (
            <Campo id={campo("saude")} rotulo="Observação de saúde (alergia, restrição, medicação)" erro={erros.saudeObservacao}>
              <textarea id={campo("saude")} value={saude} onChange={(e) => setSaude(e.target.value)} maxLength={300} rows={2} aria-invalid={invalido("saudeObservacao")} className={classeEntrada} />
            </Campo>
          )}
        </div>

        <p className="md:col-span-2 text-xs text-gray-500 uppercase font-bold tracking-wider mt-2">Responsável</p>

        <Campo id={campo("resp-nome")} rotulo="Nome do responsável" erro={erros.responsavelNome}>
          <input id={campo("resp-nome")} value={responsavelNome} onChange={(e) => setResponsavelNome(e.target.value)} maxLength={120} aria-invalid={invalido("responsavelNome")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("parentesco")} rotulo="Parentesco" erro={erros.parentesco}>
          <select id={campo("parentesco")} value={parentesco} onChange={(e) => setParentesco(e.target.value)} aria-invalid={invalido("parentesco")} className={classeEntrada}>
            {opcoesCom(ficha.parentesco, PARENTESCOS).map((p) => (
              <option key={p} value={p}>{PARENTESCO_ROTULOS[p as keyof typeof PARENTESCO_ROTULOS] ?? p}</option>
            ))}
          </select>
        </Campo>

        <Campo id={campo("resp-telefone")} rotulo="Telefone" erro={erros.responsavelTelefone}>
          <input id={campo("resp-telefone")} type="tel" value={responsavelTelefone} onChange={(e) => setResponsavelTelefone(mascararTelefone(e.target.value))} aria-invalid={invalido("responsavelTelefone")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("resp-email")} rotulo="E-mail" erro={erros.responsavelEmail}>
          <input id={campo("resp-email")} type="email" value={responsavelEmail} onChange={(e) => setResponsavelEmail(e.target.value)} maxLength={254} aria-invalid={invalido("responsavelEmail")} className={classeEntrada} />
        </Campo>

        <p className="md:col-span-2 text-xs text-gray-500">
          O evento e o aceite do responsável (LGPD) não mudam. Ao salvar, uma nota automática registra quem editou e quais campos mudaram (sem os valores).
        </p>

        <div className="md:col-span-2 flex justify-end gap-3 pt-2">
          <button type="button" onClick={aoFechar} className="border border-gray-300 text-gray-700 font-bold px-5 py-2.5 rounded hover:bg-gray-50 transition">
            Cancelar
          </button>
          <button type="submit" disabled={enviando} className="bg-cenaculo-blue text-white font-bold px-6 py-2.5 rounded hover:bg-[#1a1d7a] disabled:opacity-50 transition">
            {enviando ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
      </form>
    </ModalFicha>
  );
}
