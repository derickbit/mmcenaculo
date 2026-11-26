// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, screen } from "@testing-library/react";
import type { InscricaoAdmin } from "./tipos";

// As peças de cada linha (janela de detalhes, edição, notas, exclusão) não importam aqui: o que se testa é a lista e o "Mostrar mais".
vi.mock("./ModalDetalhes", () => ({ default: () => null }));
vi.mock("./EditarFichaAdulto", () => ({ default: () => null }));
vi.mock("./GerenciadorNotas", () => ({ default: () => null }));
vi.mock("./BotaoDeletar", () => ({ default: () => null }));

import TabelaInscritos from "./TabelaInscritos";

afterEach(cleanup);

const inscricao = (n: number): InscricaoAdmin =>
  ({
    id: `i${n}`,
    nomeCompleto: `Pessoa ${String(n).padStart(3, "0")}`,
    email: `p${n}@x.com`,
    telefone: "(53) 99999-9999",
    cidade: n % 2 === 0 ? "Pelotas" : "Canguçu",
    dataNascimento: new Date("1990-05-20T00:00:00Z"),
    jaFezCenaculo: "Não fez",
    paroquiaAtuante: null,
    problemaSaude: null,
    medicacaoControlada: null,
    restricaoAlimentar: null,
    atendimentoEspecial: null,
    comoConheceu: null,
    instagram: null,
    criadoEm: new Date(2026, 0, 1 + n),
    evento: { nome: "Cenáculo", dataInicio: new Date("2026-12-05T12:00:00Z") },
    observacoes: [],
  }) as unknown as InscricaoAdmin;

const lista = (total: number) => Array.from({ length: total }, (_, i) => inscricao(i + 1));
const nomes = () => screen.queryAllByText(/^Pessoa \d{3}$/);

describe("lista de inscrições: mostrar aos poucos", () => {
  it("poucas inscrições: aparecem todas, sem botão", () => {
    render(<TabelaInscritos inscricoes={lista(12)} excluirInscricao={() => {}} />);
    expect(nomes()).toHaveLength(12);
    expect(screen.queryByRole("button", { name: /Mostrar mais/ })).toBeNull();
  });

  it("muitas: mostra 40 e o botão diz quantas faltam; cada clique traz mais 40 até acabar", () => {
    render(<TabelaInscritos inscricoes={lista(115)} excluirInscricao={() => {}} />);
    expect(nomes()).toHaveLength(40);
    expect(screen.getByText("Mostrando 40 de 115 inscrições")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mostrar mais 40" }));
    expect(nomes()).toHaveLength(80);

    fireEvent.click(screen.getByRole("button", { name: "Mostrar mais 35" })); // só o que resta
    expect(nomes()).toHaveLength(115);
    expect(screen.queryByRole("button", { name: /Mostrar mais/ })).toBeNull();
  });

  it("a ordem padrão é das mais recentes; o início da lista é a inscrição mais nova", () => {
    render(<TabelaInscritos inscricoes={lista(60)} excluirInscricao={() => {}} />);
    expect(nomes()[0].textContent).toBe("Pessoa 060");
  });

  it("buscar ou filtrar volta para a primeira página (não deixa 'Mostrar mais' valendo para a busca anterior)", () => {
    render(<TabelaInscritos inscricoes={lista(115)} excluirInscricao={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar mais 40" }));
    expect(nomes()).toHaveLength(80);

    fireEvent.change(screen.getByPlaceholderText("Digite para buscar..."), { target: { value: "Pelotas" } }); // metade das cidades
    expect(screen.getByText(/Mostrando 40 de 57 inscrições/)).toBeTruthy(); // 57 de Canguçu (ímpares) ou Pelotas (pares), conforme a conta
  });

  it("a busca olha a lista inteira, não só o que está na tela", () => {
    render(<TabelaInscritos inscricoes={lista(115)} excluirInscricao={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText("Digite para buscar..."), { target: { value: "Pessoa 003" } }); // está longe do topo
    expect(nomes()).toHaveLength(1);
    expect(nomes()[0].textContent).toBe("Pessoa 003");
  });
});
