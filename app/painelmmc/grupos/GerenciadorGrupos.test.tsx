// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen, waitFor, within } from "@testing-library/react";
import GerenciadorGrupos from "./GerenciadorGrupos";
import * as acoes from "./actions";
import type { LinhaGrupo } from "@/lib/grupos";

// A tela de grupos "por fora". As ações do servidor são trocadas por versões simuladas: aqui interessa o que a tela mostra,
// pergunta e envia. (Que as ações só funcionam para admin e coordenação é testado em actions.test.ts.)
vi.mock("./actions", () => ({
  criar: vi.fn(),
  editar: vi.fn(),
  alternarAtivo: vi.fn(),
  excluir: vi.fn(),
  adicionarCoord: vi.fn(),
  removerCoord: vi.fn(),
  cadastrarIniciais: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const acao of Object.values(acoes)) if (typeof acao === "function" && "mockReset" in acao) (acao as ReturnType<typeof vi.fn>).mockReset();
});

const ok = { ok: true as const };
const grupos: LinhaGrupo[] = [
  {
    id: "g-salve", nome: "Salve Maria", dia: "Terça-feira", horario: "20h", local: "Paróquia Nª Srª de Fátima", ativo: true, totalMembros: 12,
    coordenadores: [{ id: "c1", membroId: "m-ana", nome: "Ana" }, { id: "c2", membroId: "m-bia", nome: "Bia" }],
  },
  { id: "g-gabaon", nome: "Gabaon", dia: null, horario: null, local: null, ativo: false, totalMembros: 0, coordenadores: [] },
];
const membros = [{ id: "m-ana", nome: "Ana" }, { id: "m-bia", nome: "Bia" }, { id: "m-caio", nome: "Caio" }];

const abrir = (g: LinhaGrupo[] = grupos) => render(<GerenciadorGrupos grupos={g} anos={[2027, 2026, 2025]} ano={2026} membros={membros} />);
const cartao = (nome: string) => screen.getByRole("article", { name: nome });

describe("lista de grupos", () => {
  it("mostra dia, horário, local, total de membros e os coordenadores do ano", () => {
    abrir();
    const salve = within(cartao("Salve Maria"));
    expect(salve.getByText("Terça-feira às 20h · Paróquia Nª Srª de Fátima")).toBeTruthy();
    expect(salve.getByText("12 membro(s)")).toBeTruthy();
    expect(salve.getByText("Coordenação em 2026")).toBeTruthy();
    expect(salve.getByText("Ana")).toBeTruthy();
    expect(salve.getByText("Bia")).toBeTruthy();
  });

  it("grupo sem dados e sem coordenadores mostra os avisos, e o desativado vem marcado", () => {
    abrir();
    const gabaon = within(cartao("Gabaon"));
    expect(gabaon.getByText("Dia e horário não definidos")).toBeTruthy();
    expect(gabaon.getByText("Nenhum coordenador definido para 2026.")).toBeTruthy();
    expect(gabaon.getByText("Desativado")).toBeTruthy();
    expect(gabaon.getByRole("button", { name: "Ativar" })).toBeTruthy();
    expect(within(cartao("Salve Maria")).getByRole("button", { name: "Desativar" })).toBeTruthy();
  });

  it("os anos são links, e o ano aberto fica marcado", () => {
    abrir();
    const atual = screen.getByRole("link", { name: "2026" });
    expect(atual.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "2025" }).getAttribute("href")).toBe("/painelmmc/grupos?ano=2025");
    expect(screen.getByRole("link", { name: "2027" }).getAttribute("aria-current")).toBeNull();
  });

  it("sem nenhum grupo, explica o que fazer", () => {
    abrir([]);
    expect(screen.getByText(/Nenhum grupo cadastrado ainda/)).toBeTruthy();
  });
});

describe("novo grupo", () => {
  const preencher = (nome: string) => fireEvent.change(screen.getByLabelText("Nome do grupo", { selector: "#novo-nome" }), { target: { value: nome } });

  it("envia os campos, limpa o formulário e avisa que cadastrou", async () => {
    vi.mocked(acoes.criar).mockResolvedValue(ok);
    abrir();
    preencher("Sagrados Corações");
    fireEvent.change(document.getElementById("novo-dia") as HTMLSelectElement, { target: { value: "Domingo" } });
    fireEvent.change(document.getElementById("novo-horario") as HTMLInputElement, { target: { value: "19h30" } });
    fireEvent.change(document.getElementById("novo-local") as HTMLInputElement, { target: { value: "A combinar" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Cadastrar grupo" }));

    await waitFor(() => expect(acoes.criar).toHaveBeenCalledWith({ nome: "Sagrados Corações", dia: "Domingo", horario: "19h30", local: "A combinar", descricao: "", restrito: false }));
    expect(await screen.findByText('Grupo "Sagrados Corações" cadastrado.')).toBeTruthy();
    expect((document.getElementById("novo-nome") as HTMLInputElement).value).toBe("");
  });

  it("a descrição e o aviso de restrito para Cenantes vão junto (são o texto da página Sobre)", async () => {
    vi.mocked(acoes.criar).mockResolvedValue(ok);
    abrir();
    preencher("Novo Grupo");
    fireEvent.change(document.getElementById("novo-descricao") as HTMLInputElement, { target: { value: "Oração e partilha." } });
    fireEvent.click(screen.getAllByLabelText(/restrito para Cenantes/)[0]);
    fireEvent.click(screen.getByRole("button", { name: "+ Cadastrar grupo" }));
    await waitFor(() => expect(acoes.criar).toHaveBeenCalledWith(expect.objectContaining({ nome: "Novo Grupo", descricao: "Oração e partilha.", restrito: true })));
  });

  it("se o servidor recusar (nome repetido), mostra o motivo e mantém o que foi digitado", async () => {
    vi.mocked(acoes.criar).mockResolvedValue({ ok: false, mensagem: "Já existe um grupo com esse nome (mesmo sem diferenciar maiúsculas e acentos)." });
    abrir();
    preencher("salve maria");
    fireEvent.click(screen.getByRole("button", { name: "+ Cadastrar grupo" }));
    expect(await screen.findByText(/Já existe um grupo com esse nome/)).toBeTruthy();
    expect((document.getElementById("novo-nome") as HTMLInputElement).value).toBe("salve maria");
  });

  it("falha da ação (sem permissão) vira um aviso, sem quebrar a tela", async () => {
    vi.mocked(acoes.criar).mockRejectedValue(new Error("Não autorizado"));
    abrir();
    preencher("Qualquer");
    fireEvent.click(screen.getByRole("button", { name: "+ Cadastrar grupo" }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeTruthy();
  });

  it("o botão da página Sobre chama a ação e conta o que foi feito", async () => {
    vi.mocked(acoes.cadastrarIniciais).mockResolvedValue({ ok: true, criados: 7, completados: 1 });
    abrir([]);
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar os grupos da página Sobre" }));
    expect(await screen.findByText("7 grupo(s) cadastrado(s), 1 completado(s) com dia, horário e local.")).toBeTruthy();
  });
});

describe("editar, ativar e excluir", () => {
  it("Editar abre os campos com os dados atuais; Salvar envia e fecha", async () => {
    vi.mocked(acoes.editar).mockResolvedValue(ok);
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Editar" }));
    expect((document.getElementById("ed-g-salve-nome") as HTMLInputElement).value).toBe("Salve Maria");
    expect((document.getElementById("ed-g-salve-dia") as HTMLSelectElement).value).toBe("Terça-feira");
    expect((document.getElementById("ed-g-salve-horario") as HTMLInputElement).value).toBe("20h");

    fireEvent.change(document.getElementById("ed-g-salve-horario") as HTMLInputElement, { target: { value: "20h30" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(acoes.editar).toHaveBeenCalledWith("g-salve", { nome: "Salve Maria", dia: "Terça-feira", horario: "20h30", local: "Paróquia Nª Srª de Fátima", descricao: "", restrito: false }));
    await waitFor(() => expect(document.getElementById("ed-g-salve-nome")).toBeNull());
  });

  it("se o servidor recusar a edição, o motivo aparece no cartão e os campos continuam abertos", async () => {
    vi.mocked(acoes.editar).mockResolvedValue({ ok: false, mensagem: "Já existe um grupo com esse nome (mesmo sem diferenciar maiúsculas e acentos)." });
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Editar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await within(cartao("Salve Maria")).findByRole("alert")).toBeTruthy();
    expect(document.getElementById("ed-g-salve-nome")).toBeTruthy();
  });

  it("Cancelar fecha sem enviar", () => {
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Editar" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(document.getElementById("ed-g-salve-nome")).toBeNull();
    expect(acoes.editar).not.toHaveBeenCalled();
  });

  it("Desativar e Ativar enviam o contrário do estado atual", async () => {
    vi.mocked(acoes.alternarAtivo).mockResolvedValue(ok);
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Desativar" }));
    await waitFor(() => expect(acoes.alternarAtivo).toHaveBeenCalledWith("g-salve", false));
    fireEvent.click(within(cartao("Gabaon")).getByRole("button", { name: "Ativar" }));
    await waitFor(() => expect(acoes.alternarAtivo).toHaveBeenCalledWith("g-gabaon", true));
  });

  it("Excluir pergunta antes, explicando o que some e o que fica, e só então age", async () => {
    vi.mocked(acoes.excluir).mockResolvedValue(ok);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Excluir" }));

    const pergunta = confirmar.mock.calls[0][0] as string;
    expect(pergunta).toContain("Salve Maria");
    expect(pergunta).toContain("12 membro(s)");
    expect(pergunta).toMatch(/NÃO são apagadas/);
    expect(pergunta).toMatch(/Desativar/); // lembra da alternativa mais leve
    await waitFor(() => expect(acoes.excluir).toHaveBeenCalledWith("g-salve"));
  });

  it("cancelar a pergunta não exclui", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Excluir" }));
    expect(acoes.excluir).not.toHaveBeenCalled();
  });
});

describe("coordenadores do ano", () => {
  it("o seletor não oferece quem já coordena o grupo neste ano", () => {
    abrir();
    const seletor = within(cartao("Salve Maria")).getByLabelText("Membro para coordenar Salve Maria em 2026") as HTMLSelectElement;
    expect(Array.from(seletor.options).map((o) => o.text)).toEqual(["Escolher membro...", "Caio"]); // Ana e Bia já estão
  });

  it("escolher um membro e adicionar envia grupo, membro e ano", async () => {
    vi.mocked(acoes.adicionarCoord).mockResolvedValue(ok);
    abrir();
    const c = within(cartao("Salve Maria"));
    fireEvent.change(c.getByLabelText("Membro para coordenar Salve Maria em 2026"), { target: { value: "m-caio" } });
    fireEvent.click(c.getByRole("button", { name: "Adicionar coordenador a Salve Maria" }));
    await waitFor(() => expect(acoes.adicionarCoord).toHaveBeenCalledWith("g-salve", "m-caio", 2026));
  });

  it("adicionar sem escolher ninguém avisa, sem chamar o servidor", () => {
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Adicionar coordenador a Salve Maria" }));
    expect(within(cartao("Salve Maria")).getByRole("alert").textContent).toMatch(/Escolha um membro/);
    expect(acoes.adicionarCoord).not.toHaveBeenCalled();
  });

  it("o × remove o coordenador certo", async () => {
    vi.mocked(acoes.removerCoord).mockResolvedValue(ok);
    abrir();
    fireEvent.click(within(cartao("Salve Maria")).getByRole("button", { name: "Remover Bia da coordenação de Salve Maria em 2026" }));
    await waitFor(() => expect(acoes.removerCoord).toHaveBeenCalledWith("c2"));
  });

  it("se o servidor recusar (já é coordenador), o motivo aparece no cartão", async () => {
    vi.mocked(acoes.adicionarCoord).mockResolvedValue({ ok: false, mensagem: "Caio já é coordenador(a) deste grupo em 2026." });
    abrir();
    const c = within(cartao("Salve Maria"));
    fireEvent.change(c.getByLabelText("Membro para coordenar Salve Maria em 2026"), { target: { value: "m-caio" } });
    fireEvent.click(c.getByRole("button", { name: "Adicionar coordenador a Salve Maria" }));
    expect(await c.findByText("Caio já é coordenador(a) deste grupo em 2026.")).toBeTruthy();
  });
});
