"use client";

import { useState } from "react";

// Botões para ver e baixar o quadrante (PDF com as faixas coloridas e Excel). Os arquivos são gerados no servidor.
export default function Exportar({ eventoId, ano }: { eventoId: string; ano: number }) {
  const [comGrupos, setComGrupos] = useState(true);
  const base = `/api/painelmmc/quadrantes/${eventoId}`;
  const sufixo = comGrupos ? "" : "grupos=0";
  const url = (formato: "pdf" | "xlsx", extra = "") => {
    const consulta = [extra, sufixo].filter(Boolean).join("&");
    return `${base}/${formato}${consulta ? `?${consulta}` : ""}`;
  };
  const botao = "inline-flex items-center font-bold text-sm px-4 py-2 rounded transition";

  return (
    <section aria-label="Exportar o quadrante" className="bg-white border border-gray-200 rounded-xl p-4 mb-8">
      <div className="flex flex-wrap items-center gap-3">
        <a href={url("pdf", "ver=1")} target="_blank" rel="noopener" className={`${botao} bg-cenaculo-blue text-white hover:bg-[#1a1d7a]`}>
          Ver PDF
        </a>
        <a href={url("pdf")} className={`${botao} bg-cenaculo-gold text-cenaculo-blue hover:bg-yellow-400`}>
          Baixar PDF
        </a>
        <a href={url("xlsx")} className={`${botao} border border-cenaculo-blue text-cenaculo-blue hover:bg-cenaculo-blue hover:text-white`}>
          Baixar Excel
        </a>
        <label className="flex items-center gap-2 text-sm text-gray-600 ml-auto">
          <input type="checkbox" checked={comGrupos} onChange={(e) => setComGrupos(e.target.checked)} className="w-4 h-4" />
          Incluir a página &ldquo;Grupos – {ano}&rdquo; (coordenadores)
        </label>
      </div>
      <p className="text-xs text-gray-500 mt-2">
        O arquivo sai com o que está na tela agora. Os coordenadores dos grupos são os de {ano}, o ano do evento.
      </p>
    </section>
  );
}
