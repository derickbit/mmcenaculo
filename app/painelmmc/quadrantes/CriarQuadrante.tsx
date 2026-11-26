"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { criar } from "./actions";

// Cria o quadrante do evento a partir do modelo (Cenáculo ou Cenaculão) e abre a montagem.
export default function CriarQuadrante({ eventoId, nomeDoEvento }: { eventoId: string; nomeDoEvento: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function clicar() {
    setEnviando(true);
    setErro("");
    try {
      const r = await criar(eventoId);
      if (r.ok) router.push(`/painelmmc/quadrantes/${eventoId}`);
      else setErro(r.mensagem);
    } catch {
      setErro("Não foi possível criar. Confira se você ainda está logado e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="text-right">
      <button type="button" onClick={clicar} disabled={enviando} aria-label={`Criar quadrante de ${nomeDoEvento}`} className="bg-cenaculo-gold text-cenaculo-blue font-extrabold text-sm px-4 py-2 rounded hover:bg-yellow-400 disabled:opacity-50 transition">
        {enviando ? "Criando..." : "Criar quadrante"}
      </button>
      {erro && <p role="alert" className="text-xs text-red-600 mt-1">{erro}</p>}
    </div>
  );
}
