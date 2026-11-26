// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen, waitFor, within } from "@testing-library/react";
import PainelAbasFrequencia from "./PainelAbasFrequencia";

// A tela de frequência, agora com os grupos vindos da tabela de grupos (cada membro leva os seus). As ações do servidor são
// trocadas por versões simuladas: aqui interessa o que a tela mostra e envia.
afterEach(cleanup);

const salve = { id: "g-salve", nome: "Salve Maria", ativo: true };
const gabaon = { id: "g-gabaon", nome: "Gabaon", ativo: true };
const antigo = { id: "g-antigo", nome: "Grupo Antigo", ativo: false };

const presenca = (id: string, atividadeId: string, nome: string) => ({ id, atividadeId, atividade: { nome } });
const membros = [
  { id: "m-ana", nome: "Ana", cenaculoFeito: 83, grupos: [gabaon, salve], presencas: [presenca("p1", "a1", "Missa")] },
  { id: "m-bia", nome: "Bia", cenaculoFeito: null, grupos: [salve], presencas: [] },
  { id: "m-davi", nome: "Davi", cenaculoFeito: 80, grupos: [gabaon], presencas: [] },
  { id: "m-eva", nome: "Eva", cenaculoFeito: null, grupos: [antigo], presencas: [] },
  { id: "m-fred", nome: "Fred", cenaculoFeito: null, grupos: [], presencas: [] },
];
const atividades = [{ id: "a1", nome: "Missa", data: new Date("2026-07-15T00:00:00Z") }];

const montar = (grupos = [salve, gabaon, antigo], extra: Partial<Parameters<typeof PainelAbasFrequencia>[0]> = {}) => {
  const acoes = {
    cadastrarMembro: vi.fn().mockResolvedValue({ sucesso: true }),
    cadastrarAtividade: vi.fn().mockResolvedValue(undefined),
    salvarChamada: vi.fn().mockResolvedValue(undefined),
    editarMembro: vi.fn().mockResolvedValue({ ok: true }),
    excluirMembro: vi.fn().mockResolvedValue(undefined),
  };
  render(<PainelAbasFrequencia membros={membros} atividades={atividades} grupos={grupos} {...acoes} {...extra} />);
  return acoes;
};
const aba = (nome: RegExp) => fireEvent.click(screen.getByRole("button", { name: nome }));
const opcoes = (select: HTMLElement) => Array.from((select as HTMLSelectElement).options).map((o) => o.text);

describe("chamada", () => {
  const escolher = () => {
    const [atividade, grupo] = screen.getAllByRole("combobox");
    fireEvent.change(atividade, { target: { value: "a1" } });
    return grupo;
  };

  it("o seletor de grupo oferece só os grupos ATIVOS, pelo nome", () => {
    montar();
    const grupo = escolher();
    expect(opcoes(grupo)).toEqual(["Selecione um grupo para abrir a lista...", "Salve Maria", "Gabaon"]); // sem "Grupo Antigo"
  });

  it("ao escolher o grupo, lista só os membros dele (quem está em vários grupos aparece em todos)", () => {
    montar();
    fireEvent.change(escolher(), { target: { value: "g-salve" } });
    expect(screen.getByText("Lista de Chamada: Salve Maria")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy(); // Ana está em Gabaon e Salve Maria
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.queryByText("Davi")).toBeNull(); // só do Gabaon
    expect(screen.getByText("1 de 2 presentes")).toBeTruthy(); // a Ana já tinha presença nessa atividade

    fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "g-gabaon" } });
    expect(screen.getByText("Lista de Chamada: Gabaon")).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Davi")).toBeTruthy();
    expect(screen.queryByText("Bia")).toBeNull();
  });

  it("Salvar manda a atividade, os presentes e os membros do grupo mostrado", async () => {
    const { salvarChamada } = montar();
    fireEvent.change(escolher(), { target: { value: "g-salve" } });
    fireEvent.click(screen.getByLabelText(/Bia/)); // marca a Bia (a Ana já vinha marcada)
    fireEvent.click(screen.getByRole("button", { name: "Salvar Presenças do Grupo" }));

    await waitFor(() => expect(salvarChamada).toHaveBeenCalledTimes(1));
    const [atividadeId, presentes, doGrupo] = salvarChamada.mock.calls[0];
    expect(atividadeId).toBe("a1");
    expect([...presentes].sort()).toEqual(["m-ana", "m-bia"]);
    expect([...doGrupo].sort()).toEqual(["m-ana", "m-bia"]); // só os do Salve Maria: não mexe nas presenças de outros grupos
  });

  it("sem nenhum grupo ativo, avisa e aponta para a tela de Grupos", () => {
    montar([antigo]);
    const link = screen.getByRole("link", { name: "Grupos" });
    expect(link.getAttribute("href")).toBe("/painelmmc/grupos");
  });
});

describe("gerenciar membros", () => {
  it("o cadastro oferece os grupos ativos como caixas, e o valor enviado é o id do grupo", () => {
    montar();
    aba(/Gerenciar Membros/);
    const caixas = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(caixas.map((c) => c.name)).toEqual(["grupo", "grupo"]);
    expect(caixas.map((c) => c.value)).toEqual(["g-salve", "g-gabaon"]); // ids, só os ativos
    const formulario = within(document.getElementById("form-membro") as HTMLElement);
    expect(formulario.getByText("Salve Maria")).toBeTruthy();
    expect(formulario.queryByText("Grupo Antigo")).toBeNull(); // desativado não é oferecido para membros novos
  });

  it("sem grupo ativo, o cadastro avisa e leva à tela de Grupos", () => {
    montar([]);
    aba(/Gerenciar Membros/);
    expect(screen.getByText(/Nenhum grupo ativo para marcar/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Grupos" }).getAttribute("href")).toBe("/painelmmc/grupos");
  });

  it("cada membro do elenco mostra os grupos dele pelo nome; quem não tem grupo aparece como 'Sem grupo'", () => {
    montar();
    aba(/Gerenciar Membros/);
    const ana = screen.getByText("Ana").closest("div")!.parentElement as HTMLElement;
    expect(within(ana).getByText("Gabaon")).toBeTruthy();
    expect(within(ana).getByText("Salve Maria")).toBeTruthy();
    const fred = screen.getByText("Fred").closest("div")!.parentElement as HTMLElement;
    expect(within(fred).getByText("Sem grupo")).toBeTruthy();
  });
});

describe("relatório", () => {
  it("o filtro lista TODOS os grupos (o desativado ainda tem história) e o link da planilha leva o id do grupo escolhido", () => {
    montar();
    aba(/Relatórios/);
    const filtro = screen.getByRole("combobox");
    expect(opcoes(filtro)).toEqual(["Todos os Grupos", "Salve Maria", "Gabaon", "Grupo Antigo (desativado)"]);

    const exportar = () => screen.getByRole("link", { name: /Exportar Excel/ }).getAttribute("href");
    expect(exportar()).toBe("/api/painelmmc/exportar/frequencia");
    fireEvent.change(filtro, { target: { value: "g-gabaon" } });
    expect(exportar()).toBe("/api/painelmmc/exportar/frequencia?grupoId=g-gabaon");
  });

  it("filtra as linhas pelo grupo escolhido e mostra os grupos de cada membro", () => {
    montar();
    aba(/Relatórios/);
    expect(screen.getByRole("cell", { name: "Gabaon, Salve Maria" })).toBeTruthy(); // a Ana, nos dois
    expect(screen.getByText("Fred")).toBeTruthy(); // sem filtro, todos aparecem

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "g-salve" } });
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.queryByText("Davi")).toBeNull();
    expect(screen.queryByText("Fred")).toBeNull();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "g-antigo" } });
    expect(screen.getByText("Eva")).toBeTruthy(); // o histórico do grupo desativado continua consultável
  });
});
