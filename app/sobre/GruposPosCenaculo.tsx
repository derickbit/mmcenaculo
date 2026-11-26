"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { GrupoPublico } from "@/lib/grupos-publico";

// As abas dos grupos pós-cenáculo da página Sobre. Os dados vêm do banco (tela Grupos do painel).
export default function GruposPosCenaculo({ grupos }: { grupos: GrupoPublico[] }) {
  const [grupoAtivo, setGrupoAtivo] = useState(grupos[0]?.id ?? "");
  const infoGrupo = grupos.find((g) => g.id === grupoAtivo) ?? grupos[0];
  if (!infoGrupo) return null;

  const quando = infoGrupo.dia && infoGrupo.horario ? `${infoGrupo.dia} às ${infoGrupo.horario}` : infoGrupo.dia || infoGrupo.horario || "A combinar";

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
      {/* Navegação das Abas */}
      <div role="tablist" aria-label="Grupos pós-cenáculo" className="flex overflow-x-auto border-b border-gray-200 bg-gray-50 hide-scrollbar">
        {grupos.map((grupo) => (
          <button
            key={grupo.id}
            role="tab"
            aria-selected={infoGrupo.id === grupo.id}
            onClick={() => setGrupoAtivo(grupo.id)}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-4 ${
              infoGrupo.id === grupo.id ? "border-cenaculo-gold text-cenaculo-blue bg-white" : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100"
            }`}
          >
            {grupo.nome}
          </button>
        ))}
      </div>

      {/* Conteúdo da Aba Selecionada */}
      <div role="tabpanel" className="p-8 md:p-10 animate-fadeIn flex flex-col md:flex-row gap-10 items-stretch">
        {/* Lado Esquerdo: Textos e Ícones */}
        <div className="flex-1 flex flex-col justify-center">
          <div className="mb-4">
            <h3 className="text-3xl font-extrabold text-cenaculo-blue uppercase tracking-tight">{infoGrupo.nome}</h3>
          </div>

          {infoGrupo.descricao && <p className="text-xl text-gray-700 font-medium mb-6">{infoGrupo.descricao}</p>}

          {infoGrupo.restrito && (
            <div className="inline-flex items-center gap-2 bg-orange-50 text-orange-700 border border-orange-200 px-4 py-2 rounded-lg text-sm font-bold mb-8 w-fit">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
              Restrito para Cenantes.
            </div>
          )}

          <div className="space-y-5 mt-2">
            <div className="flex items-center gap-4 text-gray-600">
              <div className="w-10 h-10 bg-gray-100 text-cenaculo-blue rounded-full flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Dia e Horário</p>
                <p className="font-semibold text-gray-800">{quando}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-gray-600">
              <div className="w-10 h-10 bg-gray-100 text-cenaculo-blue rounded-full flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Local</p>
                <p className="font-semibold text-gray-800">{infoGrupo.local || "A combinar"}</p>
              </div>
            </div>

            {infoGrupo.coordenadores.length > 0 && (
              <div className="flex items-start gap-4 text-gray-600">
                <div className="w-10 h-10 bg-gray-100 text-cenaculo-blue rounded-full flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Coordenação (fale com quem coordena)</p>
                  <ul className="mt-1 space-y-2">
                    {infoGrupo.coordenadores.map((c, i) => (
                      <li key={`${c.nome}-${i}`} className="text-gray-800">
                        <span className="font-semibold">{c.nome}</span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          {c.telefone && (
                            <a href={`tel:${c.telefone.replace(/[^\d+]/g, "")}`} className="text-cenaculo-blue hover:underline">
                              {c.telefone}
                            </a>
                          )}
                          {c.whatsapp && (
                            <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" className="font-bold text-green-700 hover:underline">
                              Chamar no WhatsApp
                            </a>
                          )}
                          {c.email && (
                            <a href={`mailto:${c.email}`} className="text-cenaculo-blue hover:underline break-all">
                              {c.email}
                            </a>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Lado Direito: Imagem do Card (se o grupo tiver) e Botão CTA */}
        <div className="w-full md:w-2/5 flex flex-col gap-4 shrink-0 justify-center">
          {infoGrupo.imagem && (
            <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden shadow-md bg-gray-100 border border-gray-200">
              <Image src={infoGrupo.imagem} alt={infoGrupo.nome} fill className="object-cover hover:scale-105 transition-transform duration-500" />
            </div>
          )}
          <Link
            href="https://www.instagram.com/mmcenaculo"
            target="_blank"
            className="block w-full text-center bg-cenaculo-blue text-white font-bold py-3.5 px-8 rounded-lg hover:bg-[#1a1d7a] transition shadow-md"
          >
            Falar no Instagram
          </Link>
        </div>
      </div>
    </div>
  );
}
