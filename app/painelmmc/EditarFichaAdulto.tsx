"use client";

import { FormEvent, useId, useState } from "react";
import type { Inscricao } from "@prisma/client";
import { listaParoquias } from "@/lib/paroquias";
import { mascararTelefone } from "@/lib/telefone";
import { dataParaCampo, lerJaFezCenaculo, opcoesCom, textoJaFezCenaculo, type ModoCenaculo } from "@/lib/fichas-form";
import { editarInscricao } from "./actions";
import { Campo, ModalFicha, botaoEditar, classeEntrada } from "./CamposFicha";

const ATENDIMENTOS = ["Baixa Visão", "Baixa Audição", "Dificuldade Motora", "Outra"];
const COMO_CONHECEU = ["Comunidade/Paróquia", "Internet/Redes Sociais", "Folder/Cartaz", "Outro Movimento", "Alguém indicou"];

type Ficha = Pick<
  Inscricao,
  | "id" | "nomeCompleto" | "email" | "telefone" | "cidade" | "dataNascimento" | "instagram" | "jaFezCenaculo" | "paroquiaAtuante"
  | "problemaSaude" | "medicacaoControlada" | "restricaoAlimentar" | "atendimentoEspecial" | "comoConheceu"
>;

// Botão "Editar ficha" + janela com o formulário. Quem renderiza só mostra para ADMIN e SECRETARIA; o servidor confere de novo.
export default function EditarFichaAdulto({ ficha }: { ficha: Ficha }) {
  const [aberto, setAberto] = useState(false);

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className={botaoEditar}>
        Editar ficha
      </button>
    );
  }
  // O formulário só existe com a janela aberta: cada abertura recomeça dos dados atuais da ficha.
  return <Formulario ficha={ficha} aoFechar={() => setAberto(false)} />;
}

function Formulario({ ficha, aoFechar }: { ficha: Ficha; aoFechar: () => void }) {
  const id = useId();
  const cenaculoInicial = lerJaFezCenaculo(ficha.jaFezCenaculo);

  const [nomeCompleto, setNomeCompleto] = useState(ficha.nomeCompleto);
  const [email, setEmail] = useState(ficha.email);
  const [telefone, setTelefone] = useState(ficha.telefone);
  const [cidade, setCidade] = useState(ficha.cidade);
  const [dataNascimento, setDataNascimento] = useState(dataParaCampo(ficha.dataNascimento));
  const [instagram, setInstagram] = useState(ficha.instagram ?? "");
  const [modoCenaculo, setModoCenaculo] = useState<ModoCenaculo>(cenaculoInicial.modo);
  const [numeroCenaculo, setNumeroCenaculo] = useState(cenaculoInicial.numero);
  const [paroquia, setParoquia] = useState(ficha.paroquiaAtuante ?? "");
  const [problemaSaude, setProblemaSaude] = useState(ficha.problemaSaude ?? "");
  const [medicacao, setMedicacao] = useState(ficha.medicacaoControlada ?? "");
  const [restricao, setRestricao] = useState(ficha.restricaoAlimentar ?? "");
  const [atendimento, setAtendimento] = useState(ficha.atendimentoEspecial ?? "");
  const [comoConheceu, setComoConheceu] = useState(ficha.comoConheceu ?? "");

  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const campo = (nome: string) => `${id}-${nome}`;
  const invalido = (nome: string) => (erros[nome] ? true : undefined);

  async function aoEnviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setEnviando(true);
    try {
      const r = await editarInscricao(ficha.id, {
        nomeCompleto,
        email,
        telefone,
        cidade,
        dataNascimento,
        instagram,
        jaFezCenaculo: textoJaFezCenaculo(modoCenaculo, numeroCenaculo, ficha.jaFezCenaculo),
        paroquiaAtuante: paroquia,
        problemaSaude,
        medicacaoControlada: medicacao,
        restricaoAlimentar: restricao,
        atendimentoEspecial: atendimento,
        comoConheceu,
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
    <ModalFicha titulo="Editar ficha de inscrição" aoFechar={aoFechar}>
      <form onSubmit={aoEnviar} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4" noValidate>
        {erros._geral && (
          <p role="alert" className="md:col-span-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded p-3">
            {erros._geral}
          </p>
        )}

        <Campo id={campo("nome")} rotulo="Nome completo" erro={erros.nomeCompleto} largo>
          <input id={campo("nome")} value={nomeCompleto} onChange={(e) => setNomeCompleto(e.target.value)} maxLength={120} aria-invalid={invalido("nomeCompleto")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("email")} rotulo="E-mail" erro={erros.email}>
          <input id={campo("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} aria-invalid={invalido("email")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("telefone")} rotulo="Telefone" erro={erros.telefone}>
          <input id={campo("telefone")} type="tel" value={telefone} onChange={(e) => setTelefone(mascararTelefone(e.target.value))} aria-invalid={invalido("telefone")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("cidade")} rotulo="Cidade" erro={erros.cidade}>
          <input id={campo("cidade")} value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} aria-invalid={invalido("cidade")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("nascimento")} rotulo="Data de nascimento" erro={erros.dataNascimento}>
          <input id={campo("nascimento")} type="date" value={dataNascimento} onChange={(e) => setDataNascimento(e.target.value)} aria-invalid={invalido("dataNascimento")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("instagram")} rotulo="Instagram" erro={erros.instagram}>
          <input id={campo("instagram")} value={instagram} onChange={(e) => setInstagram(e.target.value)} maxLength={60} aria-invalid={invalido("instagram")} className={classeEntrada} />
        </Campo>

        <Campo id={campo("cenaculo")} rotulo="Já fez Cenáculo?" erro={erros.jaFezCenaculo}>
          <div className="flex gap-2">
            <select id={campo("cenaculo")} value={modoCenaculo} onChange={(e) => setModoCenaculo(e.target.value as ModoCenaculo)} aria-invalid={invalido("jaFezCenaculo")} className={classeEntrada}>
              <option value="NAO">Não fez</option>
              <option value="SIM">Já fez</option>
              {cenaculoInicial.modo === "ORIGINAL" && <option value="ORIGINAL">Manter: {ficha.jaFezCenaculo || "não informado"}</option>}
            </select>
            {modoCenaculo === "SIM" && (
              <input
                aria-label="Número do Cenáculo que fez"
                type="number"
                min={1}
                max={999}
                value={numeroCenaculo}
                onChange={(e) => setNumeroCenaculo(e.target.value)}
                placeholder="Nº"
                className={`${classeEntrada} w-24`}
              />
            )}
          </div>
        </Campo>

        <Campo id={campo("paroquia")} rotulo="Paróquia" erro={erros.paroquiaAtuante} largo>
          <select id={campo("paroquia")} value={paroquia} onChange={(e) => setParoquia(e.target.value)} aria-invalid={invalido("paroquiaAtuante")} className={classeEntrada}>
            <option value="">Nenhuma</option>
            {opcoesCom(ficha.paroquiaAtuante, listaParoquias).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Campo>

        <Campo id={campo("comoconheceu")} rotulo="Como conheceu" erro={erros.comoConheceu}>
          <select id={campo("comoconheceu")} value={comoConheceu} onChange={(e) => setComoConheceu(e.target.value)} aria-invalid={invalido("comoConheceu")} className={classeEntrada}>
            <option value="">Não informado</option>
            {opcoesCom(ficha.comoConheceu, COMO_CONHECEU).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </Campo>

        <Campo id={campo("atendimento")} rotulo="Atendimento especial" erro={erros.atendimentoEspecial}>
          <select id={campo("atendimento")} value={atendimento} onChange={(e) => setAtendimento(e.target.value)} aria-invalid={invalido("atendimentoEspecial")} className={classeEntrada}>
            <option value="">Nenhum</option>
            {opcoesCom(ficha.atendimentoEspecial, ATENDIMENTOS).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </Campo>

        <div className="md:col-span-2 border-t border-gray-100 pt-4 bg-orange-50/50 rounded p-4 grid grid-cols-1 gap-4">
          <p className="text-xs text-orange-600 uppercase font-bold tracking-wider">Saúde e atenção especial</p>
          <Campo id={campo("saude")} rotulo="Problemas de saúde" erro={erros.problemaSaude}>
            <textarea id={campo("saude")} value={problemaSaude} onChange={(e) => setProblemaSaude(e.target.value)} maxLength={300} rows={2} aria-invalid={invalido("problemaSaude")} className={classeEntrada} />
          </Campo>
          <Campo id={campo("medicacao")} rotulo="Medicação controlada" erro={erros.medicacaoControlada}>
            <textarea id={campo("medicacao")} value={medicacao} onChange={(e) => setMedicacao(e.target.value)} maxLength={300} rows={2} aria-invalid={invalido("medicacaoControlada")} className={classeEntrada} />
          </Campo>
          <Campo id={campo("restricao")} rotulo="Restrição alimentar" erro={erros.restricaoAlimentar}>
            <textarea id={campo("restricao")} value={restricao} onChange={(e) => setRestricao(e.target.value)} maxLength={300} rows={2} aria-invalid={invalido("restricaoAlimentar")} className={classeEntrada} />
          </Campo>
        </div>

        <p className="md:col-span-2 text-xs text-gray-500">
          O evento e o aceite do termo (LGPD) não mudam. Ao salvar, uma nota automática registra quem editou e quais campos mudaram (sem os valores).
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
