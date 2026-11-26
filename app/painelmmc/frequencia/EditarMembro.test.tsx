// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen, waitFor } from "@testing-library/react";
import EditarMembro, { type MembroEditavel } from "./EditarMembro";

afterEach(cleanup);

const salve = { id: "g-salve", nome: "Salve Maria", ativo: true };
const gabaon = { id: "g-gabaon", nome: "Gabaon", ativo: true };
const antigo = { id: "g-antigo", nome: "Grupo Antigo", ativo: false };
const outroAntigo = { id: "g-outro", nome: "Outro Antigo", ativo: false };

const ana: MembroEditavel = {
  id: "m-ana",
  nome: "Ana",
  telefone: "(53) 99999-8888",
  email: "ana@x.com",
  cidade: "Pelotas",
  dataNascimento: new Date("1990-05-20T00:00:00Z"),
  instagram: "ana",
  cenaculoFeito: 83,
  grupos: [salve, antigo],
};

const abrir = (extra: Partial<MembroEditavel> = {}, acao = vi.fn().mockResolvedValue({ ok: true })) => {
  render(<EditarMembro membro={{ ...ana, ...extra }} grupos={[salve, gabaon, antigo, outroAntigo]} editarMembro={acao} />);
  fireEvent.click(screen.getByRole("button", { name: "Editar Ana" }));
  return acao;
};
const campo = (rotulo: string) => screen.getByLabelText(rotulo) as HTMLInputElement;

describe("editar membro", () => {
  it("abre com os dados atuais preenchidos", () => {
    abrir();
    expect(campo("Nome completo").value).toBe("Ana");
    expect(campo("Telefone").value).toBe("(53) 99999-8888");
    expect(campo("E-mail").value).toBe("ana@x.com");
    expect(campo("Cidade").value).toBe("Pelotas");
    expect(campo("Data de nascimento").value).toBe("1990-05-20");
    expect(campo("Instagram").value).toBe("ana");
    expect(campo("Cenáculo que fez (nº)").value).toBe("83");
  });

  it("membro antigo, sem os dados novos, abre com campos vazios", () => {
    abrir({ telefone: null, email: null, cidade: null, dataNascimento: null, instagram: null, cenaculoFeito: null });
    for (const r of ["Telefone", "E-mail", "Cidade", "Data de nascimento", "Instagram", "Cenáculo que fez (nº)"]) expect(campo(r).value, r).toBe("");
  });

  it("os grupos: marca os atuais, oferece os ativos e mostra o desativado em que a pessoa já está (e só esse)", () => {
    abrir();
    expect((screen.getByLabelText("Salve Maria") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Gabaon") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText(/Grupo Antigo/) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/Grupo Antigo \(desativado\)/)).toBeTruthy();
    expect(screen.queryByLabelText(/Outro Antigo/)).toBeNull();
  });

  it("Salvar envia os dados e os grupos marcados e fecha a janela", async () => {
    const acao = abrir();
    fireEvent.change(campo("Cidade"), { target: { value: "Canguçu" } });
    fireEvent.change(campo("Telefone"), { target: { value: "5333334444" } }); // a máscara formata
    fireEvent.click(screen.getByLabelText("Gabaon"));
    fireEvent.click(screen.getByLabelText("Salve Maria")); // desmarca
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    expect(acao).toHaveBeenCalledWith(
      "m-ana",
      { nome: "Ana", telefone: "(53) 3333-4444", email: "ana@x.com", cidade: "Canguçu", dataNascimento: "1990-05-20", instagram: "ana", cenaculoFeito: "83" },
      ["g-antigo", "g-gabaon"]
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("erro do servidor aparece no campo e a janela continua aberta", async () => {
    const acao = vi.fn().mockResolvedValue({ ok: false, erros: { email: "E-mail inválido.", _geral: "Corrija os campos." } });
    abrir({}, acao);
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("E-mail inválido.")).toBeTruthy();
    expect(screen.getByText("Corrija os campos.")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("falha na chamada (sessão caiu): avisa sem fechar", async () => {
    abrir({}, vi.fn().mockRejectedValue(new Error("x")));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeTruthy();
  });

  it("Cancelar fecha sem chamar o servidor, e reabrir recomeça dos dados atuais", () => {
    const acao = abrir();
    fireEvent.change(campo("Cidade"), { target: { value: "Rascunho" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(acao).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Editar Ana" }));
    expect(campo("Cidade").value).toBe("Pelotas");
  });
});
