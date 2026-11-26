// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen, waitFor, within } from "@testing-library/react";
import MontagemQuadrante, { type Acoes, type SecaoDaTela } from "./MontagemQuadrante";
import type { CadastrarMembro } from "./NovoMembro";

afterEach(cleanup);

const pessoa = (nome: string, extra = {}) => ({ nome, telefone: "(53) 99999-8888", email: `${nome.toLowerCase()}@x.com`, cidade: "Pelotas", dataNascimento: new Date("1990-05-20T00:00:00Z"), cenaculoFeito: 83, origem: "MEMBRO" as const, ...extra });

const secoes: SecaoDaTela[] = [
  { id: "s-orient", bloco: null, nome: "Orientador Espiritual", cor: "#b45309", tipo: "ORIENTADOR", fixa: true, linhas: [] },
  { id: "s-coord", bloco: "Equipe II – Contato", nome: "Coordenação", cor: "#0f766e", tipo: "EQUIPE", fixa: true, linhas: [{ id: "l1", funcao: "Coordenadora", membroId: "m-ana", inscricaoId: null, pessoa: pessoa("Ana") }] },
  { id: "s-sine", bloco: "Equipe II – Contato", nome: "Sineteira", cor: "#0f766e", tipo: "EQUIPE", fixa: true, linhas: [] },
  { id: "s-g1", bloco: "Grupos", nome: "Grupo 1", cor: "#7c3aed", tipo: "GRUPO", fixa: false, linhas: [{ id: "l2", funcao: null, membroId: null, inscricaoId: null, pessoa: pessoa("Carlos", { origem: "MANUAL", cidade: null, cenaculoFeito: null }) }] },
];
const membros = [{ id: "m-ana", nome: "Ana" }, { id: "m-bia", nome: "Bia Souza" }, { id: "m-davi", nome: "Davi" }];
const inscritos = [{ id: "i-eva", nome: "Eva Cursista" }, { id: "i-fred", nome: "Fred Cursista" }];

const grupos = [{ id: "g-salve", nome: "Salve Maria" }, { id: "g-gabaon", nome: "Gabaon" }];

const montar = (tipo: "CENACULO" | "CENACULAO" = "CENACULO", lista = secoes, extra: { gere?: boolean; cadastrar?: CadastrarMembro } = {}) => {
  const ok = () => vi.fn().mockResolvedValue({ ok: true });
  const acoes = {
    criar: ok(), novaSecao: ok(), alterarSecao: ok(), apagarSecao: ok(), incluirMembro: ok(), incluirInscrito: ok(), incluirManual: ok(), alterarLinha: ok(), tirarLinha: ok(),
  };
  render(
    <MontagemQuadrante
      quadranteId="q1"
      tipo={tipo}
      secoes={lista}
      membros={membros}
      inscritos={inscritos}
      acoes={acoes as unknown as Acoes}
      podeCadastrarMembro={extra.gere ?? false}
      gruposAtivos={grupos}
      cadastrarMembro={extra.cadastrar}
    />
  );
  return acoes;
};
const cartao = (nome: string) => screen.getByRole("article", { name: nome });

describe("montagem do quadrante", () => {
  it("mostra os blocos, as seções e as colunas do modelo Cenáculo", () => {
    montar();
    expect(screen.getByRole("heading", { name: "Equipe II – Contato" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Grupos" })).toBeTruthy();
    const c = cartao("Coordenação");
    for (const col of ["Nome", "Telefone", "Cidade", "E-mail", "Aniversário", "Função"]) expect(within(c).getByRole("columnheader", { name: col })).toBeTruthy();
    expect(within(c).queryByRole("columnheader", { name: "Cenáculo" })).toBeNull();
    expect(within(c).getByText("20/05")).toBeTruthy(); // aniversário sem o ano
    expect(within(c).getByText("Pelotas")).toBeTruthy();
    expect(within(cartao("Sineteira")).getByText("Ninguém nesta seção ainda.")).toBeTruthy();
  });

  it("modelo Cenaculão: colunas nome, telefone, aniversário e Cenáculo feito (sem cidade nem e-mail)", () => {
    montar("CENACULAO", [secoes[1]]);
    const c = cartao("Coordenação");
    expect(within(c).getByRole("columnheader", { name: "Cenáculo" })).toBeTruthy();
    expect(within(c).getByText("83º")).toBeTruthy();
    expect(within(c).queryByRole("columnheader", { name: "Cidade" })).toBeNull();
    expect(within(c).queryByRole("columnheader", { name: "E-mail" })).toBeNull();
  });

  it("linha digitada é marcada como 'de fora'; campos vazios aparecem com traço", () => {
    montar();
    const c = cartao("Grupo 1");
    expect(within(c).getByText("(de fora)")).toBeTruthy();
    expect(within(c).getAllByText("-").length).toBeGreaterThan(0);
  });

  it("seção do modelo não tem Renomear nem Excluir; grupo tem", () => {
    montar();
    expect(within(cartao("Coordenação")).queryByText("Renomear")).toBeNull();
    expect(within(cartao("Coordenação")).queryByText("Excluir seção")).toBeNull();
    expect(within(cartao("Grupo 1")).getByText("Renomear")).toBeTruthy();
    expect(within(cartao("Grupo 1")).getByText("Excluir seção")).toBeTruthy();
  });

  it("trocar a cor chama a ação (vale para qualquer seção)", async () => {
    const acoes = montar();
    fireEvent.click(within(cartao("Coordenação")).getByRole("button", { name: "Cor #be123c" }));
    await waitFor(() => expect(acoes.alterarSecao).toHaveBeenCalledWith("s-coord", { cor: "#be123c" }));
  });

  it("renomear um grupo envia o nome novo", async () => {
    const acoes = montar();
    const c = cartao("Grupo 1");
    fireEvent.click(within(c).getByText("Renomear"));
    fireEvent.change(within(c).getByLabelText("Novo nome da seção Grupo 1"), { target: { value: "Nossa Senhora Aparecida" } });
    fireEvent.click(within(c).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(acoes.alterarSecao).toHaveBeenCalledWith("s-g1", { nome: "Nossa Senhora Aparecida" }));
  });

  it("excluir um grupo pede confirmação antes", async () => {
    const acoes = montar();
    const c = cartao("Grupo 1");
    fireEvent.click(within(c).getByText("Excluir seção"));
    expect(acoes.apagarSecao).not.toHaveBeenCalled();
    fireEvent.click(within(c).getByText("Sim, excluir"));
    await waitFor(() => expect(acoes.apagarSecao).toHaveBeenCalledWith("s-g1"));
  });

  it("tirar uma pessoa chama a ação com o id da linha", async () => {
    const acoes = montar();
    fireEvent.click(screen.getByRole("button", { name: "Tirar Ana de Coordenação" }));
    await waitFor(() => expect(acoes.tirarLinha).toHaveBeenCalledWith("l1"));
  });

  it("a função se edita no lugar e salva ao sair do campo (só se mudou)", async () => {
    const acoes = montar();
    const campo = screen.getByLabelText("Função de Ana") as HTMLInputElement;
    fireEvent.blur(campo);
    expect(acoes.alterarLinha).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: "Monitora" } });
    fireEvent.blur(campo);
    await waitFor(() => expect(acoes.alterarLinha).toHaveBeenCalledWith("l1", { funcao: "Monitora" }));
  });

  it("adicionar membro: busca sem acento, não oferece quem já está na seção, envia com a função", async () => {
    const acoes = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pessoa em Coordenação" }));
    const painel = screen.getByRole("group", { name: "Adicionar pessoa em Coordenação" });
    const opcoes = () => Array.from((within(painel).getByLabelText("Pessoa") as HTMLSelectElement).options).map((o) => o.text);
    expect(opcoes()).toEqual(["Bia Souza", "Davi"]); // a Ana já está nesta seção
    fireEvent.change(within(painel).getByLabelText("Buscar pelo nome"), { target: { value: "sOúZa" } });
    expect(opcoes()).toEqual(["Bia Souza"]);
    fireEvent.change(within(painel).getByLabelText("Pessoa"), { target: { value: "m-bia" } });
    fireEvent.change(within(painel).getByLabelText("Função (opcional)"), { target: { value: "Monitor" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(acoes.incluirMembro).toHaveBeenCalledWith("s-coord", "m-bia", "Monitor"));
  });

  it("Adicionar fica desligado até escolher alguém", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pessoa em Sineteira" }));
    const painel = screen.getByRole("group", { name: "Adicionar pessoa em Sineteira" });
    expect((within(painel).getByRole("button", { name: "Adicionar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("adicionar inscrito (cursista) usa a lista de inscritos do evento", async () => {
    const acoes = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pessoa em Grupo 1" }));
    const painel = screen.getByRole("group", { name: "Adicionar pessoa em Grupo 1" });
    fireEvent.click(within(painel).getByRole("button", { name: "Inscrito (cursista)" }));
    expect(Array.from((within(painel).getByLabelText("Pessoa") as HTMLSelectElement).options).map((o) => o.text)).toEqual(["Eva Cursista", "Fred Cursista"]);
    fireEvent.change(within(painel).getByLabelText("Pessoa"), { target: { value: "i-fred" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(acoes.incluirInscrito).toHaveBeenCalledWith("s-g1", "i-fred", ""));
  });

  it("pessoa de fora: formulário com os campos, telefone com máscara", async () => {
    const acoes = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pessoa em Grupo 1" }));
    const painel = screen.getByRole("group", { name: "Adicionar pessoa em Grupo 1" });
    fireEvent.click(within(painel).getByRole("button", { name: "Pessoa de fora" }));
    fireEvent.change(within(painel).getByLabelText("Nome"), { target: { value: "Maria de Fora" } });
    fireEvent.change(within(painel).getByLabelText("Telefone"), { target: { value: "53999998888" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(acoes.incluirManual).toHaveBeenCalledWith("s-g1", expect.objectContaining({ nome: "Maria de Fora", telefone: "(53) 99999-8888" }), ""));
  });

  it("erro do servidor aparece em um aviso e o painel de adicionar continua aberto", async () => {
    const acoes = montar();
    acoes.incluirMembro.mockResolvedValue({ ok: false, mensagem: "Bia já está nesta seção." });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar pessoa em Sineteira" }));
    const painel = screen.getByRole("group", { name: "Adicionar pessoa em Sineteira" });
    fireEvent.change(within(painel).getByLabelText("Pessoa"), { target: { value: "m-bia" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Adicionar" }));
    expect(await screen.findByText("Bia já está nesta seção.")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Adicionar pessoa em Sineteira" })).toBeTruthy();
  });

  it("falha na chamada (sessão caiu) avisa em vez de quebrar", async () => {
    const acoes = montar();
    acoes.tirarLinha.mockRejectedValue(new Error("Não autorizado"));
    fireEvent.click(screen.getByRole("button", { name: "Tirar Ana de Coordenação" }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeTruthy();
  });

  it("nova seção: nome e cor; o botão só liga com nome", async () => {
    const acoes = montar();
    const form = screen.getByRole("form", { name: "Nova seção" });
    const botao = within(form).getByRole("button", { name: "+ Criar seção" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText("Novo grupo ou seção"), { target: { value: "Luz do Céu" } });
    fireEvent.click(within(form).getByRole("button", { name: "Nova seção, cor #be123c" }));
    fireEvent.click(botao);
    await waitFor(() => expect(acoes.novaSecao).toHaveBeenCalledWith("q1", "Luz do Céu", "#be123c"));
  });
});

describe("cadastrar membro sem sair do quadrante", () => {
  const abrirPainel = (nomeSecao: string) => {
    fireEvent.click(screen.getByRole("button", { name: `Adicionar pessoa em ${nomeSecao}` }));
    return screen.getByRole("group", { name: `Adicionar pessoa em ${nomeSecao}` });
  };

  it("quem não gere (secretaria) não vê o botão", () => {
    montar();
    expect(within(abrirPainel("Sineteira")).queryByText(/Cadastrar novo membro/)).toBeNull();
  });

  it("o botão só existe na aba de membros", () => {
    montar("CENACULO", secoes, { gere: true });
    const painel = abrirPainel("Sineteira");
    expect(within(painel).getByText(/Cadastrar novo membro/)).toBeTruthy();
    fireEvent.click(within(painel).getByRole("button", { name: "Pessoa de fora" }));
    expect(within(painel).queryByText(/Cadastrar novo membro/)).toBeNull();
  });

  it("cadastra na janela; o membro novo já entra na lista, selecionado, em todas as seções", async () => {
    const cadastrar = vi.fn().mockResolvedValue({ ok: true, id: "m-novo", nome: "Zélia Nova" });
    const acoes = montar("CENACULO", secoes, { gere: true, cadastrar });
    const painel = abrirPainel("Sineteira");
    fireEvent.click(within(painel).getByText(/Cadastrar novo membro/));

    const janela = screen.getByRole("dialog", { name: "Cadastrar novo membro" });
    fireEvent.change(within(janela).getByLabelText("Nome completo"), { target: { value: "Zélia Nova" } });
    fireEvent.change(within(janela).getByLabelText("Telefone"), { target: { value: "53999998888" } });
    fireEvent.click(within(janela).getByLabelText("Salve Maria"));
    fireEvent.click(within(janela).getByRole("button", { name: "Cadastrar membro" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(cadastrar).toHaveBeenCalledWith(expect.objectContaining({ nome: "Zélia Nova", telefone: "(53) 99999-8888" }), ["g-salve"]);

    const select = within(painel).getByLabelText("Pessoa") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.text)).toContain("Zélia Nova");
    expect(select.value).toBe("m-novo");

    fireEvent.click(within(painel).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(acoes.incluirMembro).toHaveBeenCalledWith("s-sine", "m-novo", ""));

    // outra seção também já oferece o membro novo
    const outro = abrirPainel("Coordenação");
    expect(Array.from((within(outro).getByLabelText("Pessoa") as HTMLSelectElement).options).map((o) => o.text)).toContain("Zélia Nova");
  });

  it("erro (nome repetido, sem grupo...) aparece na janela e ela continua aberta", async () => {
    const cadastrar = vi.fn().mockResolvedValue({ ok: false, mensagem: "Dados incompletos. Marque pelo menos um grupo." });
    montar("CENACULO", secoes, { gere: true, cadastrar });
    fireEvent.click(within(abrirPainel("Sineteira")).getByText(/Cadastrar novo membro/));
    const janela = screen.getByRole("dialog");
    fireEvent.change(within(janela).getByLabelText("Nome completo"), { target: { value: "Fulano" } });
    fireEvent.click(within(janela).getByRole("button", { name: "Cadastrar membro" }));
    expect(await within(janela).findByText("Dados incompletos. Marque pelo menos um grupo.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("Cancelar fecha sem cadastrar", () => {
    const cadastrar = vi.fn();
    montar("CENACULO", secoes, { gere: true, cadastrar });
    fireEvent.click(within(abrirPainel("Sineteira")).getByText(/Cadastrar novo membro/));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(cadastrar).not.toHaveBeenCalled();
  });
});
