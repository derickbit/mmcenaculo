// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen, waitFor } from "@testing-library/react";
import EditarFichaAdulto from "./EditarFichaAdulto";
import EditarFichaKids from "./EditarFichaKids";
import TabelaInscritos from "./TabelaInscritos";
import * as acoes from "./actions";
import type { InscricaoAdmin } from "./tipos";

// Os formulários de edição "por fora". As ações do servidor são trocadas por versões simuladas: aqui interessa o que a tela
// mostra e deixa mudar e envia. (Que os três cargos conseguem salvar é testado em editar-fichas.test.ts.)
vi.mock("./actions", () => ({
  editarInscricao: vi.fn(),
  editarInscricaoKids: vi.fn(),
  adicionarNota: vi.fn(),
  adicionarNotaKids: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.mocked(acoes.editarInscricao).mockReset();
  vi.mocked(acoes.editarInscricaoKids).mockReset();
});

const sucesso = { ok: true as const, alterados: ["Cidade"] };

const fichaAdulto = {
  id: "i1",
  nomeCompleto: "Maria da Silva",
  email: "maria@email.com",
  telefone: "(53) 99999-9999",
  cidade: "Pelotas",
  dataNascimento: new Date("1990-05-20T00:00:00Z"),
  instagram: "@maria",
  jaFezCenaculo: "Fez o 82º" as string | null,
  paroquiaAtuante: "Paróquia Nossa Senhora da Luz (Pelotas)" as string | null,
  problemaSaude: "Asma leve" as string | null,
  medicacaoControlada: null as string | null,
  restricaoAlimentar: null as string | null,
  atendimentoEspecial: null as string | null,
  comoConheceu: "Folder/Cartaz" as string | null,
};

const abrirAdulto = (extra: Partial<typeof fichaAdulto> = {}) => {
  render(<EditarFichaAdulto ficha={{ ...fichaAdulto, ...extra }} />);
  fireEvent.click(screen.getByRole("button", { name: "Editar ficha" }));
};
const salvar = () => fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
const valor = (rotulo: string) => (screen.getByLabelText(rotulo) as HTMLInputElement).value;

describe("editar ficha de adulto", () => {
  it("o formulário só existe depois de clicar, e abre com os dados atuais da ficha", () => {
    render(<EditarFichaAdulto ficha={fichaAdulto} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Editar ficha" }));

    expect(screen.getByRole("dialog", { name: "Editar ficha de inscrição" })).toBeTruthy();
    expect(valor("Nome completo")).toBe("Maria da Silva");
    expect(valor("E-mail")).toBe("maria@email.com");
    expect(valor("Telefone")).toBe("(53) 99999-9999");
    expect(valor("Cidade")).toBe("Pelotas");
    expect(valor("Data de nascimento")).toBe("1990-05-20");
    expect(valor("Instagram")).toBe("@maria");
    expect(valor("Paróquia")).toBe("Paróquia Nossa Senhora da Luz (Pelotas)");
    expect(valor("Problemas de saúde")).toBe("Asma leve");
    expect(valor("Número do Cenáculo que fez")).toBe("82");
  });

  it("envia tudo, com o telefone mascarado, e fecha a janela quando o servidor aceita", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto();
    fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "53988887777" } });
    fireEvent.change(screen.getByLabelText("Cidade"), { target: { value: "Capão do Leão" } });
    salvar();

    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalledTimes(1));
    const [id, dados] = vi.mocked(acoes.editarInscricao).mock.calls[0];
    expect(id).toBe("i1");
    expect(dados).toMatchObject({
      nomeCompleto: "Maria da Silva",
      email: "maria@email.com",
      telefone: "(53) 98888-7777",
      cidade: "Capão do Leão",
      dataNascimento: "1990-05-20",
      jaFezCenaculo: "Fez o 82º",
      paroquiaAtuante: "Paróquia Nossa Senhora da Luz (Pelotas)",
      problemaSaude: "Asma leve",
      comoConheceu: "Folder/Cartaz",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("não manda evento nem consentimento (a ficha continua no mesmo evento e com o mesmo aceite)", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto();
    salvar();
    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalled());
    const dados = vi.mocked(acoes.editarInscricao).mock.calls[0][1] as Record<string, unknown>;
    expect(dados).not.toHaveProperty("eventoId");
    expect(dados).not.toHaveProperty("consentimento");
  });

  it("erro do servidor aparece ao lado do campo, e a janela continua aberta com o que foi digitado", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue({ ok: false, erros: { email: "Já existe outra inscrição com este e-mail neste evento." } });
    abrirAdulto();
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "outra@email.com" } });
    salvar();

    expect(await screen.findByText("Já existe outra inscrição com este e-mail neste evento.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(valor("E-mail")).toBe("outra@email.com");
    expect(screen.getByLabelText("E-mail").getAttribute("aria-invalid")).toBe("true");
  });

  it("erro geral (ficha excluída) e falha da ação (sem permissão) aparecem no topo da janela", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValueOnce({ ok: false, erros: { _geral: "Ficha não encontrada. Ela pode ter sido excluída." } });
    abrirAdulto();
    salvar();
    expect(await screen.findByText(/Ficha não encontrada/)).toBeTruthy();

    vi.mocked(acoes.editarInscricao).mockRejectedValueOnce(new Error("Não autorizado"));
    salvar();
    expect(await screen.findByText(/Não foi possível salvar/)).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("cancelar e o X fecham sem enviar nada; ao reabrir, volta aos dados da ficha (descarta o que foi digitado)", () => {
    abrirAdulto();
    fireEvent.change(screen.getByLabelText("Cidade"), { target: { value: "Mudei e desisti" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Editar ficha" }));
    expect(valor("Cidade")).toBe("Pelotas");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(acoes.editarInscricao).not.toHaveBeenCalled();
  });

  it("o Cenáculo que já fez muda para 'Não fez' e volta ao formato que o formulário público grava", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto();
    fireEvent.change(screen.getByLabelText("Já fez Cenáculo?"), { target: { value: "NAO" } });
    expect(screen.queryByLabelText("Número do Cenáculo que fez")).toBeNull(); // o número some
    salvar();
    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalled());
    expect(vi.mocked(acoes.editarInscricao).mock.calls[0][1]).toMatchObject({ jaFezCenaculo: "Não fez" });
  });

  it("trocar o número do Cenáculo envia 'Fez o Nº'", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto({ jaFezCenaculo: "Não fez" });
    fireEvent.change(screen.getByLabelText("Já fez Cenáculo?"), { target: { value: "SIM" } });
    fireEvent.change(screen.getByLabelText("Número do Cenáculo que fez"), { target: { value: "83" } });
    salvar();
    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalled());
    expect(vi.mocked(acoes.editarInscricao).mock.calls[0][1]).toMatchObject({ jaFezCenaculo: "Fez o 83º" });
  });

  it("valores antigos fora do padrão (Cenáculo, paróquia, como conheceu) são mantidos se a pessoa não mexer", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto({ jaFezCenaculo: "Sim, no ano passado", paroquiaAtuante: "Paróquia Antiga (Outra)", comoConheceu: "Rádio" });

    expect(screen.getByRole("option", { name: "Manter: Sim, no ano passado" })).toBeTruthy();
    salvar();
    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalled());
    expect(vi.mocked(acoes.editarInscricao).mock.calls[0][1]).toMatchObject({
      jaFezCenaculo: "Sim, no ano passado",
      paroquiaAtuante: "Paróquia Antiga (Outra)",
      comoConheceu: "Rádio",
    });
  });

  it("campos opcionais vazios são enviados vazios (é assim que a ficha apaga o que estava gravado)", async () => {
    vi.mocked(acoes.editarInscricao).mockResolvedValue(sucesso);
    abrirAdulto();
    fireEvent.change(screen.getByLabelText("Instagram"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Problemas de saúde"), { target: { value: "" } });
    salvar();
    await waitFor(() => expect(acoes.editarInscricao).toHaveBeenCalled());
    expect(vi.mocked(acoes.editarInscricao).mock.calls[0][1]).toMatchObject({ instagram: "", problemaSaude: "", medicacaoControlada: "" });
  });
});

const fichaKids = {
  id: "k1",
  criancaNome: "Pedro",
  criancaNascimento: new Date("2017-03-10T00:00:00Z"),
  saudeObservacao: "Alergia a amendoim" as string | null,
  saudeComEquipe: false,
  responsavelNome: "Ana Souza",
  responsavelTelefone: "(53) 98888-7777",
  responsavelEmail: "ana@email.com",
  parentesco: "MAE",
};

const abrirKids = (extra: Partial<typeof fichaKids> = {}) => {
  render(<EditarFichaKids ficha={{ ...fichaKids, ...extra }} />);
  fireEvent.click(screen.getByRole("button", { name: "Editar ficha" }));
};

describe("editar ficha Kids", () => {
  it("abre com os dados da criança e do responsável", () => {
    abrirKids();
    expect(screen.getByRole("dialog", { name: "Editar ficha Kids" })).toBeTruthy();
    expect(valor("Primeiro nome da criança")).toBe("Pedro");
    expect(valor("Data de nascimento")).toBe("2017-03-10");
    expect(valor("Observação de saúde (alergia, restrição, medicação)")).toBe("Alergia a amendoim");
    expect(valor("Nome do responsável")).toBe("Ana Souza");
    expect(valor("Parentesco")).toBe("MAE");
    expect(valor("Telefone")).toBe("(53) 98888-7777");
    expect(valor("E-mail")).toBe("ana@email.com");
  });

  it("envia os dados e fecha quando o servidor aceita", async () => {
    vi.mocked(acoes.editarInscricaoKids).mockResolvedValue(sucesso);
    abrirKids();
    fireEvent.change(screen.getByLabelText("Parentesco"), { target: { value: "AVO" } });
    fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "53977770000" } });
    salvar();

    await waitFor(() => expect(acoes.editarInscricaoKids).toHaveBeenCalledTimes(1));
    const [id, dados] = vi.mocked(acoes.editarInscricaoKids).mock.calls[0];
    expect(id).toBe("k1");
    expect(dados).toMatchObject({
      criancaNome: "Pedro",
      criancaNascimento: "2017-03-10",
      saudeComEquipe: false,
      saudeObservacao: "Alergia a amendoim",
      responsavelTelefone: "(53) 97777-0000",
      parentesco: "AVO",
    });
    expect(dados).not.toHaveProperty("eventoId");
    expect(dados).not.toHaveProperty("consentimento");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("'falar com a equipe' esconde o campo de saúde e envia o texto vazio", async () => {
    vi.mocked(acoes.editarInscricaoKids).mockResolvedValue(sucesso);
    abrirKids();
    fireEvent.click(screen.getByLabelText(/Prefere falar sobre a saúde direto com a equipe/));
    expect(screen.queryByLabelText("Observação de saúde (alergia, restrição, medicação)")).toBeNull();
    salvar();
    await waitFor(() => expect(acoes.editarInscricaoKids).toHaveBeenCalled());
    expect(vi.mocked(acoes.editarInscricaoKids).mock.calls[0][1]).toMatchObject({ saudeComEquipe: true, saudeObservacao: "" });
  });

  it("erro do servidor aparece e a janela continua aberta", async () => {
    vi.mocked(acoes.editarInscricaoKids).mockResolvedValue({ ok: false, erros: { criancaNome: "Informe apenas o primeiro nome, usando só letras." } });
    abrirKids();
    fireEvent.change(screen.getByLabelText("Primeiro nome da criança"), { target: { value: "Pedro Souza Lima" } });
    salvar();
    expect(await screen.findByText("Informe apenas o primeiro nome, usando só letras.")).toBeTruthy();
    expect(valor("Primeiro nome da criança")).toBe("Pedro Souza Lima");
  });

  it("erro geral (ficha igual a outra) aparece no topo", async () => {
    vi.mocked(acoes.editarInscricaoKids).mockResolvedValue({ ok: false, erros: { _geral: "Já existe uma inscrição igual (mesma criança e responsável) neste evento." } });
    abrirKids();
    salvar();
    expect(await screen.findByText(/Já existe uma inscrição igual/)).toBeTruthy();
  });
});

describe("o que cada cargo vê na lista de inscritos", () => {
  const nota = { id: "n1", texto: "Ficha editada: Cidade.", criadoEm: new Date("2027-04-02T12:00:00Z"), usuario: { nome: "sec-teste" } };
  const inscricao = (id: string, nome: string, observacoes: unknown[] = []) =>
    ({
      ...fichaAdulto,
      id,
      nomeCompleto: nome,
      email: `${id}@email.com`,
      criadoEm: new Date("2027-04-01T12:00:00Z"),
      consentimentoEm: new Date("2027-04-01T12:00:00Z"),
      eventoId: "e1",
      evento: { id: "e1", nome: "83º Cenáculo", dataInicio: new Date("2027-05-30T12:00:00Z") },
      observacoes,
    }) as unknown as InscricaoAdmin;
  const lista = [inscricao("a", "Ana", [nota]), inscricao("b", "Bruno")];
  const excluir = vi.fn();

  const abrirNotas = () => fireEvent.click(screen.getAllByRole("button", { name: /Notas Internas/ })[0]);

  it("admin e coordenação (podeGerir): editam, excluem e escrevem notas", () => {
    render(<TabelaInscritos inscricoes={lista} excluirInscricao={excluir} podeGerir />);
    expect(screen.getAllByRole("button", { name: "Editar ficha" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Excluir" })).toHaveLength(2);
    abrirNotas();
    expect(screen.getByPlaceholderText("Adicionar observação...")).toBeTruthy();
  });

  it("a secretaria edita e LÊ as notas, mas não vê Excluir nem o campo para escrever nota", () => {
    render(<TabelaInscritos inscricoes={lista} excluirInscricao={excluir} podeGerir={false} />);
    expect(screen.getAllByRole("button", { name: "Editar ficha" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();

    abrirNotas();
    expect(screen.getByText("Ficha editada: Cidade.")).toBeTruthy(); // lê
    expect(screen.queryByPlaceholderText("Adicionar observação...")).toBeNull(); // não escreve
  });

  it("sem a informação do cargo, o padrão é o de menos poder (sem Excluir e sem escrever nota)", () => {
    render(<TabelaInscritos inscricoes={lista} excluirInscricao={excluir} />);
    expect(screen.getAllByText("Ver ficha completa")).toHaveLength(2); // o resto da lista continua igual
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
    abrirNotas();
    expect(screen.queryByPlaceholderText("Adicionar observação...")).toBeNull();
  });
});
