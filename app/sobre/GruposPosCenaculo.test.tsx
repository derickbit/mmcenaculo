// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, fireEvent, cleanup, screen, within } from "@testing-library/react";
import type { GrupoPublico } from "@/lib/grupos-publico";

// O componente de imagem do Next não precisa funcionar de verdade aqui: vira um <img> simples.
// eslint-disable-next-line @next/next/no-img-element
vi.mock("next/image", () => ({ default: (props: { src: string; alt: string }) => <img src={props.src} alt={props.alt} /> }));

import GruposPosCenaculo from "./GruposPosCenaculo";

afterEach(cleanup);

const salve: GrupoPublico = { id: "g1", nome: "Salve Maria", descricao: "Animação, Música, Oração e partilha.", restrito: true, dia: "Quarta-feira", horario: "19h30", local: "Igreja Nossa Senhora de Fátima", coordenadores: [{ nome: "Daiane", telefone: "(53) 98114-9831", whatsapp: "https://wa.me/5553981149831", email: "daiane@x.com" }, { nome: "Francisco", telefone: null, whatsapp: null, email: null }], imagem: "/images/cardSalve.jpg" };
const gabaon: GrupoPublico = { id: "g2", nome: "Gabaon", descricao: null, restrito: false, dia: "Sexta-feira", horario: null, local: null, coordenadores: [], imagem: null };

describe("grupos pós-cenáculo na página Sobre", () => {
  it("abre no primeiro grupo, com descrição, aviso de restrito, dia e horário, local, coordenação e a arte", () => {
    render(<GruposPosCenaculo grupos={[salve, gabaon]} />);
    const painel = screen.getByRole("tabpanel");
    expect(painel.textContent).toContain("Animação, Música, Oração e partilha.");
    expect(painel.textContent).toContain("Restrito para Cenantes.");
    expect(painel.textContent).toContain("Quarta-feira às 19h30");
    expect(painel.textContent).toContain("Igreja Nossa Senhora de Fátima");
    expect(painel.textContent).toContain("Daiane");
    expect(painel.textContent).toContain("Francisco");
    expect((screen.getByAltText("Salve Maria") as HTMLImageElement).getAttribute("src")).toBe("/images/cardSalve.jpg");
    expect(screen.getByRole("tab", { name: "Salve Maria" }).getAttribute("aria-selected")).toBe("true");
  });

  it("coordenação com contato: telefone (para ligar), WhatsApp e e-mail, só do que o cadastro tem", () => {
    render(<GruposPosCenaculo grupos={[salve, gabaon]} />);
    const painel = screen.getByRole("tabpanel");
    expect((within(painel).getByRole("link", { name: "(53) 98114-9831" }) as HTMLAnchorElement).getAttribute("href")).toBe("tel:53981149831");
    const zap = within(painel).getByRole("link", { name: "Chamar no WhatsApp" }) as HTMLAnchorElement;
    expect(zap.getAttribute("href")).toBe("https://wa.me/5553981149831");
    expect(zap.getAttribute("target")).toBe("_blank");
    expect(zap.getAttribute("rel")).toContain("noopener");
    expect((within(painel).getByRole("link", { name: "daiane@x.com" }) as HTMLAnchorElement).getAttribute("href")).toBe("mailto:daiane@x.com");
    // o Francisco não tem contato no cadastro: aparece só o nome, sem links vazios
    expect(within(painel).getAllByRole("link", { name: "Chamar no WhatsApp" })).toHaveLength(1);
    expect(within(painel).getByText("Francisco")).toBeTruthy();
  });

  it("trocar de aba mostra o outro grupo; o que falta no cadastro some ou vira 'A combinar' (sem 'undefined')", () => {
    render(<GruposPosCenaculo grupos={[salve, gabaon]} />);
    fireEvent.click(screen.getByRole("tab", { name: "Gabaon" }));
    const painel = screen.getByRole("tabpanel");
    expect(painel.textContent).toContain("Sexta-feira"); // só o dia, sem " às null"
    expect(painel.textContent).not.toContain("null");
    expect(painel.textContent).not.toContain("undefined");
    expect(painel.textContent).toContain("A combinar"); // local
    expect(painel.textContent).not.toContain("Restrito para Cenantes");
    expect(painel.textContent).not.toContain("Coordenação"); // sem coordenador no ano, a linha some
    expect(screen.queryByRole("link", { name: "Chamar no WhatsApp" })).toBeNull();
    expect(screen.queryByAltText("Gabaon")).toBeNull(); // sem arte, só o botão do Instagram
    expect(screen.getByRole("link", { name: "Falar no Instagram" })).toBeTruthy();
  });

  it("sem nenhum grupo, não desenha nada (sem quebrar)", () => {
    const { container } = render(<GruposPosCenaculo grupos={[]} />);
    expect(container.textContent).toBe("");
  });
});
