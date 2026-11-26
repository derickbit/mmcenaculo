import { describe, it, expect } from "vitest";
import {
  COLUNAS,
  MODELO_CENACULAO,
  MODELO_CENACULO,
  PALETA_CORES,
  corValida,
  ehTipoDeQuadrante,
  modeloDoTipo,
  pessoaDaLinha,
  validarFuncao,
  validarManual,
  validarNomeSecao,
} from "./quadrantes-regras";

describe("modelos", () => {
  it("Cenáculo: seções e nomes do documento, na ordem, com os blocos certos", () => {
    const nomes = (bloco: string | null) => MODELO_CENACULO.filter((s) => s.bloco === bloco).map((s) => s.nome);
    expect(nomes(null)).toEqual(["Orientador Espiritual"]);
    expect(nomes("Equipe de Serviço")).toEqual(["Coordenação", "Cozinheira", "Externo", "Espirituais", "Serviçais"]);
    expect(nomes("Equipe II – Equipe de Contato")).toEqual(["Coordenação", "Sineteira", "Bem Estares", "Marta e Maria", "Salve Maria", "Secretaria", "Tesouraria", "Monitores"]);
    expect(nomes("Equipe III – Equipe de Intercessão")).toEqual(["Coordenação", "Intercessores"]);
    expect(nomes("Grupos")).toEqual([
      "Grupo 1 – Nossa Senhora Rainha da Paz",
      "Grupo 2 – Nossa Senhora do Perpétuo Socorro",
      "Grupo 3 – Nossa Senhora da Luz",
      "Grupo 4 – Nossa Senhora Imaculada Conceição",
      "Grupo 5 – Nossa Senhora da Anunciação",
      "Grupo 6 – Nossa Senhora de Lourdes",
    ]);
  });

  it("Cenáculo: tudo é padrão (nomes fixos, sem excluir); só a cor da faixa muda", () => {
    for (const s of MODELO_CENACULO) expect(s.fixa, s.nome).toBe(true);
  });

  it("Cenaculão: só o básico; os grupos são criados na hora", () => {
    expect(MODELO_CENACULAO.map((s) => s.nome)).toEqual(["Orientador Espiritual", "Conselho Gestor", "Assistentes", "Serviçais"]);
    expect(MODELO_CENACULAO.find((s) => s.nome === "Serviçais")?.tipo).toBe("SERVICAIS");
    expect(MODELO_CENACULAO.some((s) => s.tipo === "GRUPO")).toBe(false);
  });

  it("colunas de cada tipo", () => {
    expect(COLUNAS.CENACULO).toEqual(["nome", "telefone", "cidade", "email", "aniversario"]);
    expect(COLUNAS.CENACULAO).toEqual(["nome", "telefone", "aniversario", "cenaculo"]);
  });

  it("toda cor dos modelos é válida e o tipo de evento decide o modelo", () => {
    for (const s of [...MODELO_CENACULO, ...MODELO_CENACULAO]) expect(corValida(s.cor), s.nome).toBe(true);
    for (const c of PALETA_CORES) expect(corValida(c)).toBe(true);
    expect(modeloDoTipo("CENACULO")).toBe(MODELO_CENACULO);
    expect(modeloDoTipo("CENACULAO")).toBe(MODELO_CENACULAO);
    expect(ehTipoDeQuadrante("CENACULO")).toBe(true);
    expect(ehTipoDeQuadrante("KIDS")).toBe(false);
  });
});

describe("validações", () => {
  it("cor: só #rrggbb", () => {
    for (const ruim of ["red", "#fff", "#12345g", "1e3a8a", "#1e3a8a00"]) expect(corValida(ruim), ruim).toBe(false);
    expect(corValida("#1E3A8a")).toBe(true);
  });

  it("nome de seção: obrigatório, até 60, sem espaços sobrando", () => {
    expect(validarNomeSecao("  Nossa   Senhora  ")).toEqual({ ok: true, valor: "Nossa Senhora" });
    expect(validarNomeSecao("  ").ok).toBe(false);
    expect(validarNomeSecao(undefined).ok).toBe(false);
    expect(validarNomeSecao("a".repeat(61)).ok).toBe(false);
  });

  it("função: opcional, até 40", () => {
    expect(validarFuncao("  Monitor ")).toEqual({ ok: true, valor: "Monitor" });
    expect(validarFuncao("")).toEqual({ ok: true, valor: null });
    expect(validarFuncao(undefined)).toEqual({ ok: true, valor: null });
    expect(validarFuncao("x".repeat(41)).ok).toBe(false);
  });

  it("pessoa de fora: só o nome é obrigatório; o resto é validado se vier", () => {
    const r = validarManual({ nome: " João  de Fora ", telefone: "53999998888", email: "JOAO@X.com", dataNascimento: "1980-02-29", cenaculoFeito: "12" });
    expect(r.ok && r.dados).toMatchObject({ nome: "João de Fora", telefone: "(53) 99999-8888", email: "joao@x.com", cenaculoFeito: 12 });
    expect(r.ok && r.dados.dataNascimento?.toISOString()).toBe("1980-02-29T00:00:00.000Z");
    expect(validarManual({ nome: "A" }).ok).toBe(true);

    const e = validarManual({ nome: "", telefone: "1", email: "x", dataNascimento: "1990-02-30", cenaculoFeito: "0" });
    expect(!e.ok && Object.keys(e.erros).sort()).toEqual(["cenaculoFeito", "dataNascimento", "email", "nome", "telefone"]);
  });
});

describe("pessoaDaLinha: os dados vêm da fonte", () => {
  const vazia = { nome: null, telefone: null, email: null, cidade: null, dataNascimento: null, cenaculoFeito: null };

  it("membro: usa os dados do membro", () => {
    const p = pessoaDaLinha({ ...vazia, membro: { nome: "Ana", telefone: "(53) 1", email: "a@x.com", cidade: "Pelotas", dataNascimento: new Date("1990-05-20"), cenaculoFeito: 83 } });
    expect(p).toMatchObject({ nome: "Ana", cidade: "Pelotas", cenaculoFeito: 83, origem: "MEMBRO" });
  });

  it("inscrito: usa a ficha e tira o número do Cenáculo do texto 'Fez o 82º'", () => {
    const base = { nomeCompleto: "Bia", telefone: "(53) 2", email: "b@x.com", cidade: "Canguçu", dataNascimento: new Date("2000-01-01") };
    expect(pessoaDaLinha({ ...vazia, inscricao: { ...base, jaFezCenaculo: "Fez o 82º" } })).toMatchObject({ nome: "Bia", cenaculoFeito: 82, origem: "INSCRITO" });
    expect(pessoaDaLinha({ ...vazia, inscricao: { ...base, jaFezCenaculo: "Não fez" } }).cenaculoFeito).toBeNull();
    expect(pessoaDaLinha({ ...vazia, inscricao: { ...base, jaFezCenaculo: null } }).cenaculoFeito).toBeNull();
  });

  it("linha digitada: usa os próprios campos", () => {
    expect(pessoaDaLinha({ ...vazia, nome: "Carlos", telefone: "(53) 3" })).toMatchObject({ nome: "Carlos", telefone: "(53) 3", origem: "MANUAL" });
  });
});
