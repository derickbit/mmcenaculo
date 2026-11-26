"use client";

import { useMemo, useState } from "react";
import { aniversario } from "@/lib/membros-regras";
import { COLUNAS, PALETA_CORES, ROTULO_COLUNA, type Coluna, type Pessoa, type TipoQuadrante } from "@/lib/quadrantes-regras";
import type { EntradaManual } from "@/lib/quadrantes-regras";
import { mascararTelefone } from "@/lib/telefone";
import * as acoes from "./actions";
import { cadastrarMembroRapido } from "./novo-membro-actions";
import NovoMembro, { type CadastrarMembro, type GrupoAtivo } from "./NovoMembro";

export type LinhaDaTela = { id: string; funcao: string | null; membroId: string | null; inscricaoId: string | null; pessoa: Pessoa };
export type SecaoDaTela = { id: string; bloco: string | null; nome: string; cor: string; tipo: string; fixa: boolean; linhas: LinhaDaTela[] };
export type Acoes = typeof acoes;

type Props = {
  quadranteId: string;
  tipo: TipoQuadrante;
  secoes: SecaoDaTela[];
  membros: { id: string; nome: string }[];
  inscritos: { id: string; nome: string }[];
  acoes?: Acoes; // trocável nos testes
  // Cadastrar membro sem sair do quadrante: só para quem pode gerir (admin e coordenação).
  podeCadastrarMembro?: boolean;
  gruposAtivos?: GrupoAtivo[];
  cadastrarMembro?: CadastrarMembro;
};

const entrada = "w-full p-2 border border-gray-300 rounded text-sm bg-white outline-none focus:ring-2 focus:ring-cenaculo-gold";
const botaoPrimario = "bg-cenaculo-blue text-white font-bold text-sm px-4 py-2 rounded hover:bg-[#1a1d7a] disabled:opacity-50 transition";
const botaoLeve = "text-xs font-bold text-cenaculo-blue border border-cenaculo-blue/40 px-3 py-1.5 rounded hover:bg-cenaculo-blue hover:text-white transition";

// Larguras relativas das colunas (iguais em todas as seções, para as colunas ficarem alinhadas de uma seção para a outra).
const LARGURA_DA_COLUNA: Record<string, number> = { nome: 30, telefone: 16, cidade: 13, email: 22, aniversario: 10, cenaculo: 10, funcao: 13, acoes: 4 };
const somaLarguras = (colunas: Coluna[]) => colunas.reduce((t, c) => t + LARGURA_DA_COLUNA[c], 0) + LARGURA_DA_COLUNA.funcao + LARGURA_DA_COLUNA.acoes;

function valorDaColuna(c: Coluna, p: Pessoa): string {
  switch (c) {
    case "nome": return p.nome;
    case "telefone": return p.telefone ?? "";
    case "cidade": return p.cidade ?? "";
    case "email": return p.email ?? "";
    case "aniversario": return aniversario(p.dataNascimento);
    case "cenaculo": return p.cenaculoFeito ? `${p.cenaculoFeito}º` : "";
  }
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function MontagemQuadrante({ quadranteId, tipo, secoes, membros: dosPais, inscritos, acoes: injetadas, podeCadastrarMembro = false, gruposAtivos = [], cadastrarMembro = cadastrarMembroRapido }: Props) {
  const a = injetadas ?? acoes;
  const colunas = COLUNAS[tipo];
  // Membros cadastrados aqui na hora entram na lista na mesma hora (a página atualiza em seguida e eles passam a vir de lá).
  const [novos, setNovos] = useState<{ id: string; nome: string }[]>([]);
  const membros = useMemo(() => {
    const jaTem = new Set(dosPais.map((m) => m.id));
    return [...dosPais, ...novos.filter((m) => !jaTem.has(m.id))].sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
  }, [dosPais, novos]);
  const novoCadastro = podeCadastrarMembro ? { grupos: gruposAtivos, cadastrar: cadastrarMembro, registrar: (m: { id: string; nome: string }) => setNovos((l) => [...l, m]) } : null;
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);

  // Roda uma ação do servidor e mostra o erro dela, se houver. Devolve se deu certo.
  async function rodar(fazer: () => Promise<{ ok: boolean; mensagem?: string }>): Promise<boolean> {
    setAviso(null);
    try {
      const r = await fazer();
      if (!r.ok) {
        setAviso({ texto: r.mensagem ?? "Não foi possível concluir.", erro: true });
        return false;
      }
      return true;
    } catch {
      setAviso({ texto: "Não foi possível salvar. Confira se você ainda está logado e tente de novo.", erro: true });
      return false;
    }
  }

  // As seções do mesmo bloco ficam sob um título comum.
  const blocos = useMemo(() => {
    const lista: { titulo: string | null; secoes: SecaoDaTela[] }[] = [];
    for (const s of secoes) {
      const ultimo = lista[lista.length - 1];
      if (ultimo && ultimo.titulo === s.bloco && s.bloco !== null) ultimo.secoes.push(s);
      else lista.push({ titulo: s.bloco, secoes: [s] });
    }
    return lista;
  }, [secoes]);

  return (
    <div className="space-y-8">
      <div role="status" aria-live="polite">
        {aviso && (
          <p className={`text-sm rounded p-3 border ${aviso.erro ? "bg-red-50 border-red-200 text-red-700" : "bg-green-50 border-green-200 text-green-700"}`}>{aviso.texto}</p>
        )}
      </div>

      {blocos.map((b, i) => (
        <section key={`${b.titulo}-${i}`} aria-label={b.titulo ?? undefined}>
          {b.titulo && <h2 className="text-lg font-extrabold text-gray-700 mb-3">{b.titulo}</h2>}
          <div className="space-y-4">
            {b.secoes.map((s) => (
              <Secao key={s.id} secao={s} colunas={colunas} membros={membros} inscritos={inscritos} a={a} rodar={rodar} novoCadastro={novoCadastro} />
            ))}
          </div>
        </section>
      ))}

      <NovaSecao quadranteId={quadranteId} a={a} rodar={rodar} />
    </div>
  );
}

// ---------- uma seção (faixa colorida + pessoas) ----------

type Comum = { a: Acoes; rodar: (f: () => Promise<{ ok: boolean; mensagem?: string }>) => Promise<boolean> };

type NovoCadastro = { grupos: GrupoAtivo[]; cadastrar: CadastrarMembro; registrar: (m: { id: string; nome: string }) => void } | null;

function Secao({ secao, colunas, membros, inscritos, a, rodar, novoCadastro }: Comum & { novoCadastro: NovoCadastro; secao: SecaoDaTela; colunas: Coluna[]; membros: Props["membros"]; inscritos: Props["inscritos"] }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(secao.nome);
  const [confirmando, setConfirmando] = useState(false);

  return (
    <article aria-label={secao.nome} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 text-white" style={{ backgroundColor: secao.cor }}>
        {editando ? (
          <form
            className="flex gap-2 items-center"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await rodar(() => a.alterarSecao(secao.id, { nome }))) setEditando(false);
            }}
          >
            <input aria-label={`Novo nome da seção ${secao.nome}`} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} className="p-1.5 rounded text-sm text-gray-900" />
            <button type="submit" className="text-xs font-bold bg-white/90 text-gray-900 px-3 py-1.5 rounded">Salvar</button>
            <button type="button" onClick={() => { setEditando(false); setNome(secao.nome); }} className="text-xs font-bold underline">Cancelar</button>
          </form>
        ) : (
          <h3 className="font-extrabold text-base">{secao.nome}</h3>
        )}
        <span className="text-xs opacity-80">{secao.linhas.length} pessoa(s)</span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label={`Cor da faixa de ${secao.nome}`}>
            {PALETA_CORES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                aria-pressed={secao.cor.toLowerCase() === c}
                onClick={() => rodar(() => a.alterarSecao(secao.id, { cor: c }))}
                className={`w-5 h-5 rounded-full border-2 ${secao.cor.toLowerCase() === c ? "border-white" : "border-white/30"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          {!secao.fixa && !editando && (
            <>
              <button type="button" onClick={() => setEditando(true)} className="text-xs font-bold underline">Renomear</button>
              {confirmando ? (
                <span className="text-xs flex items-center gap-2">
                  Excluir a seção e tirar as pessoas dela?
                  <button type="button" onClick={() => rodar(() => a.apagarSecao(secao.id))} className="font-bold underline">Sim, excluir</button>
                  <button type="button" onClick={() => setConfirmando(false)} className="underline">Não</button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmando(true)} className="text-xs font-bold underline">Excluir seção</button>
              )}
            </>
          )}
        </div>
      </header>

      <div className="p-4">
        {secao.linhas.length === 0 ? (
          <p className="text-sm text-gray-400 italic mb-3">Ninguém nesta seção ainda.</p>
        ) : (
          <div className="relative overflow-x-auto mb-3">
            <table className="w-full min-w-[680px] table-fixed text-sm text-left">
              <colgroup>
                {[...colunas, "funcao", "acoes"].map((c) => (
                  <col key={c} style={{ width: `${(LARGURA_DA_COLUNA[c] / somaLarguras(colunas)) * 100}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="text-xs text-gray-500 border-b">
                  {colunas.map((c) => (
                    <th key={c} className="py-1.5 pr-3 font-bold">{ROTULO_COLUNA[c]}</th>
                  ))}
                  <th className="py-1.5 pr-3 font-bold">Função</th>
                  <th className="py-1.5"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {secao.linhas.map((l) => (
                  <tr key={l.id} className="border-b border-gray-100 last:border-0">
                    {colunas.map((c) => (
                      <td key={c} className={`py-1.5 pr-3 text-gray-800 ${c === "email" ? "break-all" : "break-words"}`}>
                        {valorDaColuna(c, l.pessoa) || <span className="text-gray-300">-</span>}
                        {c === "nome" && l.pessoa.origem === "MANUAL" && <span className="ml-1 text-[10px] text-gray-400">(de fora)</span>}
                      </td>
                    ))}
                    <td className="py-1.5 pr-3">
                      <FuncaoDaLinha linha={l} a={a} rodar={rodar} />
                    </td>
                    <td className="py-1.5 text-right">
                      <button type="button" onClick={() => rodar(() => a.tirarLinha(l.id))} aria-label={`Tirar ${l.pessoa.nome} de ${secao.nome}`} className="text-gray-400 hover:text-red-600 text-lg leading-none">
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AdicionarPessoa secao={secao} membros={membros} inscritos={inscritos} a={a} rodar={rodar} novoCadastro={novoCadastro} />
      </div>
    </article>
  );
}

// A função (monitor, coordenador...) se edita no lugar e é salva ao sair do campo.
function FuncaoDaLinha({ linha, a, rodar }: Comum & { linha: LinhaDaTela }) {
  const [valor, setValor] = useState(linha.funcao ?? "");
  return (
    <input
      aria-label={`Função de ${linha.pessoa.nome}`}
      value={valor}
      maxLength={40}
      placeholder="—"
      onChange={(e) => setValor(e.target.value)}
      onBlur={() => {
        if (valor.trim() !== (linha.funcao ?? "")) rodar(() => a.alterarLinha(linha.id, { funcao: valor }));
      }}
      className="w-28 p-1 border border-transparent hover:border-gray-300 focus:border-gray-300 rounded text-sm bg-transparent outline-none"
    />
  );
}

// ---------- adicionar pessoa ----------

type Modo = "MEMBRO" | "INSCRITO" | "MANUAL";

function AdicionarPessoa({ secao, membros, inscritos, a, rodar, novoCadastro }: Comum & { novoCadastro: NovoCadastro; secao: SecaoDaTela; membros: Props["membros"]; inscritos: Props["inscritos"] }) {
  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<Modo>("MEMBRO");
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState("");
  const [funcao, setFuncao] = useState("");
  const [manual, setManual] = useState<Record<string, string>>({});
  const [cadastrando, setCadastrando] = useState(false);

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className={botaoLeve} aria-label={`Adicionar pessoa em ${secao.nome}`}>
        + Adicionar pessoa
      </button>
    );
  }

  // Quem já está nesta seção (membro) ou em qualquer seção (inscrito, filtrado pelo servidor) não é oferecido de novo.
  const jaMembros = new Set(secao.linhas.map((l) => l.membroId).filter(Boolean));
  const fonte = modo === "MEMBRO" ? membros.filter((m) => !jaMembros.has(m.id)) : inscritos;
  const opcoes = fonte.filter((p) => semAcento(p.nome).includes(semAcento(busca))).slice(0, 50);

  const fechar = () => {
    setAberto(false);
    setBusca("");
    setEscolhido("");
    setFuncao("");
    setManual({});
  };

  async function enviar() {
    const ok =
      modo === "MEMBRO"
        ? await rodar(() => a.incluirMembro(secao.id, escolhido, funcao))
        : modo === "INSCRITO"
          ? await rodar(() => a.incluirInscrito(secao.id, escolhido, funcao))
          : await rodar(() => a.incluirManual(secao.id, manual as EntradaManual, funcao));
    if (ok) {
      setEscolhido("");
      setBusca("");
      setManual({});
      setFuncao("");
    }
  }

  const janela =
    cadastrando && novoCadastro ? (
      <NovoMembro
        grupos={novoCadastro.grupos}
        cadastrar={novoCadastro.cadastrar}
        aoCadastrar={(m) => {
          novoCadastro.registrar(m);
          setBusca("");
          setEscolhido(m.id); // já fica selecionado: é só confirmar em Adicionar
        }}
        aoFechar={() => setCadastrando(false)}
      />
    ) : null;

  const abas: { id: Modo; rotulo: string }[] = [
    { id: "MEMBRO", rotulo: "Membro da comunidade" },
    { id: "INSCRITO", rotulo: "Inscrito (cursista)" },
    { id: "MANUAL", rotulo: "Pessoa de fora" },
  ];

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3" role="group" aria-label={`Adicionar pessoa em ${secao.nome}`}>
      {janela}
      <div className="flex flex-wrap gap-2">
        {abas.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={modo === t.id}
            onClick={() => { setModo(t.id); setEscolhido(""); setBusca(""); }}
            className={`text-xs font-bold px-3 py-1.5 rounded border ${modo === t.id ? "bg-cenaculo-blue text-white border-cenaculo-blue" : "bg-white text-gray-600 border-gray-300"}`}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      {modo === "MANUAL" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            ["nome", "Nome", "text"],
            ["telefone", "Telefone", "tel"],
            ["email", "E-mail", "email"],
            ["cidade", "Cidade", "text"],
            ["dataNascimento", "Data de nascimento", "date"],
            ["cenaculoFeito", "Cenáculo feito (nº)", "number"],
          ].map(([campo, rotulo, tipoCampo]) => (
            <div key={campo}>
              <label className="block text-xs font-bold text-gray-600 mb-1" htmlFor={`${secao.id}-${campo}`}>{rotulo}</label>
              <input
                id={`${secao.id}-${campo}`}
                type={tipoCampo}
                value={manual[campo] ?? ""}
                onChange={(e) => setManual({ ...manual, [campo]: campo === "telefone" ? mascararTelefone(e.target.value) : e.target.value })}
                className={entrada}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <input aria-label="Buscar pelo nome" placeholder="Buscar pelo nome..." value={busca} onChange={(e) => setBusca(e.target.value)} className={entrada} />
          <select aria-label="Pessoa" size={Math.min(6, Math.max(2, opcoes.length))} value={escolhido} onChange={(e) => setEscolhido(e.target.value)} className={entrada}>
            {opcoes.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </select>
          {opcoes.length === 0 && (
            <p className="text-xs text-gray-500">
              {modo === "MEMBRO" ? "Nenhum membro encontrado (ou todos já estão nesta seção)." : "Nenhum inscrito disponível: quem já está no quadrante não aparece de novo."}
            </p>
          )}
          {modo === "MEMBRO" && novoCadastro && (
            <button type="button" onClick={() => setCadastrando(true)} className="text-xs font-bold text-cenaculo-blue underline">
              Não achou? Cadastrar novo membro
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`${secao.id}-funcao`} className="block text-xs font-bold text-gray-600 mb-1">Função (opcional)</label>
          <input id={`${secao.id}-funcao`} value={funcao} onChange={(e) => setFuncao(e.target.value)} maxLength={40} placeholder="Ex.: Monitor" className={`${entrada} w-44`} />
        </div>
        <button type="button" onClick={enviar} disabled={modo !== "MANUAL" && !escolhido} className={botaoPrimario}>
          Adicionar
        </button>
        <button type="button" onClick={fechar} className="text-sm text-gray-600 underline">Fechar</button>
      </div>
    </div>
  );
}

// ---------- nova seção (grupo do retiro) ----------

function NovaSecao({ quadranteId, a, rodar }: Comum & { quadranteId: string }) {
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState<string>(PALETA_CORES[1]);
  return (
    <form
      className="bg-white border border-dashed border-gray-300 rounded-xl p-4 flex flex-wrap items-end gap-3"
      aria-label="Nova seção"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await rodar(() => a.novaSecao(quadranteId, nome, cor))) setNome("");
      }}
    >
      <div>
        <label htmlFor="nova-secao-nome" className="block text-xs font-bold text-gray-600 mb-1">Novo grupo ou seção</label>
        <input id="nova-secao-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Ex.: Nossa Senhora Aparecida" className={`${entrada} w-72`} />
      </div>
      <div role="group" aria-label="Cor da nova seção" className="flex gap-1 pb-2">
        {PALETA_CORES.map((c) => (
          <button key={c} type="button" aria-label={`Nova seção, cor ${c}`} aria-pressed={cor === c} onClick={() => setCor(c)} className={`w-6 h-6 rounded-full border-2 ${cor === c ? "border-gray-900" : "border-white"}`} style={{ backgroundColor: c }} />
        ))}
      </div>
      <button type="submit" disabled={!nome.trim()} className={botaoPrimario}>+ Criar seção</button>
    </form>
  );
}
