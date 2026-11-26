"use client";

import { FormEvent, useId, useState } from "react";
import { mascararTelefone } from "@/lib/telefone";
import { dataParaCampo } from "@/lib/fichas-form";
import { Campo, ModalFicha, botaoEditar, classeEntrada } from "../CamposFicha";

export type MembroEditavel = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  dataNascimento: Date | string | null;
  instagram: string | null;
  cenaculoFeito: number | null;
  grupos: { id: string; nome: string }[];
};
export type GrupoOpcao = { id: string; nome: string; ativo: boolean };
export type DadosEdicaoMembro = {
  nome: string;
  telefone: string;
  email: string;
  cidade: string;
  dataNascimento: string;
  instagram: string;
  cenaculoFeito: string;
};
export type RespostaEdicaoMembro = { ok: true } | { ok: false; erros: Record<string, string> };

type Props = {
  membro: MembroEditavel;
  grupos: GrupoOpcao[];
  editarMembro: (id: string, dados: DadosEdicaoMembro, grupoIds: string[]) => Promise<RespostaEdicaoMembro>;
};

// Botão "Editar" + janela com os dados do membro e os grupos dele. O servidor confere o cargo de novo.
export default function EditarMembro(props: Props) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className={botaoEditar} aria-label={`Editar ${props.membro.nome}`}>
        Editar
      </button>
    );
  }
  // O formulário só existe com a janela aberta: cada abertura recomeça dos dados atuais.
  return <Formulario {...props} aoFechar={() => setAberto(false)} />;
}

function Formulario({ membro, grupos, editarMembro, aoFechar }: Props & { aoFechar: () => void }) {
  const id = useId();
  const [nome, setNome] = useState(membro.nome);
  const [telefone, setTelefone] = useState(membro.telefone ?? "");
  const [email, setEmail] = useState(membro.email ?? "");
  const [cidade, setCidade] = useState(membro.cidade ?? "");
  const [nascimento, setNascimento] = useState(membro.dataNascimento ? dataParaCampo(membro.dataNascimento) : "");
  const [instagram, setInstagram] = useState(membro.instagram ?? "");
  const [cenaculo, setCenaculo] = useState(membro.cenaculoFeito ? String(membro.cenaculoFeito) : "");
  const [marcados, setMarcados] = useState<Set<string>>(new Set(membro.grupos.map((g) => g.id)));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  // Mostra os grupos ativos e, mesmo desativados, os que a pessoa já tem (para não perdê-los sem querer).
  const atuais = new Set(membro.grupos.map((g) => g.id));
  const opcoes = grupos.filter((g) => g.ativo || atuais.has(g.id));

  const campo = (n: string) => `${id}-${n}`;
  const invalido = (n: string) => (erros[n] ? true : undefined);
  const alternar = (grupoId: string) =>
    setMarcados((antes) => {
      const novo = new Set(antes);
      if (novo.has(grupoId)) novo.delete(grupoId);
      else novo.add(grupoId);
      return novo;
    });

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setEnviando(true);
    try {
      const r = await editarMembro(
        membro.id,
        { nome, telefone, email, cidade, dataNascimento: nascimento, instagram, cenaculoFeito: cenaculo },
        Array.from(marcados)
      );
      if (r.ok) aoFechar();
      else setErros(r.erros);
    } catch {
      setErros({ _geral: "Não foi possível salvar. Confira se você ainda está logado e tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <ModalFicha titulo={`Editar ${membro.nome}`} aoFechar={aoFechar}>
      <form onSubmit={aoEnviar} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4" noValidate>
        {erros._geral && (
          <p role="alert" className="md:col-span-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded p-3">
            {erros._geral}
          </p>
        )}

        <Campo id={campo("nome")} rotulo="Nome completo" erro={erros.nome} largo>
          <input id={campo("nome")} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={100} aria-invalid={invalido("nome")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("telefone")} rotulo="Telefone" erro={erros.telefone}>
          <input id={campo("telefone")} type="tel" value={telefone} onChange={(e) => setTelefone(mascararTelefone(e.target.value))} aria-invalid={invalido("telefone")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("email")} rotulo="E-mail" erro={erros.email}>
          <input id={campo("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} aria-invalid={invalido("email")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("cidade")} rotulo="Cidade" erro={erros.cidade}>
          <input id={campo("cidade")} value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} aria-invalid={invalido("cidade")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("nascimento")} rotulo="Data de nascimento" erro={erros.dataNascimento}>
          <input id={campo("nascimento")} type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} aria-invalid={invalido("dataNascimento")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("instagram")} rotulo="Instagram" erro={erros.instagram}>
          <input id={campo("instagram")} value={instagram} onChange={(e) => setInstagram(e.target.value)} maxLength={60} placeholder="@usuario" aria-invalid={invalido("instagram")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("cenaculo")} rotulo="Cenáculo que fez (nº)" erro={erros.cenaculoFeito}>
          <input id={campo("cenaculo")} type="number" min={1} max={999} value={cenaculo} onChange={(e) => setCenaculo(e.target.value)} aria-invalid={invalido("cenaculoFeito")} className={classeEntrada} />
        </Campo>

        <fieldset className="md:col-span-2">
          <legend className="block text-xs font-bold text-gray-600 mb-1">Grupos (pode marcar vários)</legend>
          <div className="flex flex-wrap gap-2">
            {opcoes.map((g) => (
              <label key={g.id} className="flex items-center gap-1.5 bg-white border border-gray-300 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-gray-50 shadow-sm">
                <input type="checkbox" checked={marcados.has(g.id)} onChange={() => alternar(g.id)} className="text-cenaculo-blue w-4 h-4 rounded border-gray-300" />
                <span className="text-xs font-bold text-gray-700">
                  {g.nome}
                  {!g.ativo && " (desativado)"}
                </span>
              </label>
            ))}
            {opcoes.length === 0 && <p className="text-xs text-gray-500">Nenhum grupo ativo cadastrado.</p>}
          </div>
        </fieldset>

        <p className="md:col-span-2 text-xs text-gray-500">As presenças e as coordenações da pessoa não mudam ao trocar os grupos.</p>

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
