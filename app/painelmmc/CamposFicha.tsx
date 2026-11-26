"use client";

import type { ReactNode } from "react";

// Peças compartilhadas pelos formulários de edição de ficha (adulto e Kids).

export const classeEntrada =
  "w-full p-2.5 border border-gray-300 rounded text-sm bg-white outline-none focus:ring-2 focus:ring-cenaculo-gold aria-[invalid=true]:border-red-400";

// Rótulo + campo + mensagem de erro (ligados por id, para leitores de tela e para os testes).
export function Campo({
  id,
  rotulo,
  erro,
  largo = false,
  children,
}: {
  id: string;
  rotulo: string;
  erro?: string;
  largo?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={largo ? "md:col-span-2" : ""}>
      <label htmlFor={id} className="block text-xs font-bold text-gray-600 mb-1">
        {rotulo}
      </label>
      {children}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="mt-1 text-xs text-red-600">
          {erro}
        </p>
      )}
    </div>
  );
}

// Janela por cima da página, no mesmo estilo da "Ficha de Inscrição".
export function ModalFicha({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto relative">
        <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-gray-50 sticky top-0 z-10">
          <h2 className="text-xl font-extrabold text-cenaculo-blue">{titulo}</h2>
          <button type="button" onClick={aoFechar} aria-label="Fechar" className="text-gray-500 hover:text-red-500 font-bold text-xl">
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const botaoEditar =
  "mt-2 text-xs font-bold text-cenaculo-blue border border-cenaculo-blue/40 px-3 py-1.5 rounded hover:bg-cenaculo-blue hover:text-white transition";
