import { describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// Guarda de segurança do painel: NENHUMA página que mostra dados pode abrir sem conferir a sessão no banco (conta ativa,
// cookie não derrubado). O proxy só olha o cookie; sem esta conferência, uma conta desativada continuaria vendo as páginas.

const RAIZ_PAGINAS = path.join(process.cwd(), "app", "painelmmc");
const RAIZ_API = path.join(process.cwd(), "app", "api", "painelmmc");

const EXCECOES_DE_PAGINA: Record<string, string> = {
  "login/page.tsx": "tela pública de entrada",
};

function achar(dir: string, nomeDoArquivo: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const caminho = path.join(dir, e.name);
    if (e.isDirectory()) return achar(caminho, nomeDoArquivo);
    return e.name === nomeDoArquivo ? [caminho] : [];
  });
}
const relativo = (base: string, arquivo: string) => path.relative(base, arquivo).split(path.sep).join("/");

describe("todas as páginas do painel conferem a sessão", () => {
  const paginas = achar(RAIZ_PAGINAS, "page.tsx");

  it("encontra as páginas do painel (para o teste não passar à toa)", () => {
    const nomes = paginas.map((p) => relativo(RAIZ_PAGINAS, p));
    for (const esperada of ["page.tsx", "eventos/page.tsx", "kids/page.tsx", "usuarios/page.tsx", "login/page.tsx"]) {
      expect(nomes).toContain(esperada);
    }
  });

  it.each(paginas.map((p) => [relativo(RAIZ_PAGINAS, p), p]))("%s", (nome, arquivo) => {
    if (EXCECOES_DE_PAGINA[nome]) return; // exceção declarada acima, com o motivo
    const fonte = readFileSync(arquivo, "utf8");

    const guarda = /await (exigirSessaoPagina|exigirGestaoPagina|exigirAdminPagina)\(\)/.exec(fonte);
    expect(guarda, `${nome} precisa chamar exigirSessaoPagina(), exigirGestaoPagina() ou exigirAdminPagina()`).not.toBeNull();

    // e a conferência vem ANTES de qualquer uso do banco
    const primeiroUsoDoBanco = fonte.indexOf("prisma.");
    if (primeiroUsoDoBanco >= 0) expect(guarda!.index).toBeLessThan(primeiroUsoDoBanco);
  });
});

// O cargo importa: a secretaria só usa fichas, lista de espera (só ver) e quadrantes. Estas páginas, e as ações que moram nelas,
// são de gestão (admin e coordenação). Se alguém trocar a exigência por uma mais fraca, o teste quebra.
describe("as áreas de gestão exigem o cargo certo", () => {
  const fonteDe = (arquivo: string) => readFileSync(path.join(RAIZ_PAGINAS, arquivo), "utf8");

  it.each(["eventos/page.tsx", "frequencia/page.tsx", "galeria/page.tsx", "grupos/page.tsx"])("%s só abre para admin e coordenação, e as ações dela também", (nome) => {
    const fonte = fonteDe(nome);
    expect(fonte, `${nome}: a página precisa de exigirGestaoPagina()`).toMatch(/await exigirGestaoPagina\(\)/);
    expect(fonte, `${nome}: nenhuma ação pode ficar só com exigirSessao()`).not.toMatch(/await exigirSessao\(\)/);
    // grupos/page.tsx não tem ações dentro: elas moram em grupos/actions.ts (conferido no teste seguinte)
    if (nome !== "grupos/page.tsx") expect(fonte, `${nome}: as ações precisam de exigirGestao()`).toMatch(/await exigirGestao\(\)/);
  });

  it("toda ação de grupos começa conferindo a gestão (nenhuma ficou sem trava)", () => {
    const fonte = readFileSync(path.join(RAIZ_PAGINAS, "grupos", "actions.ts"), "utf8");
    // Cada ação vai do "export async function" dela até o da próxima; a PRIMEIRA chamada com await dentro dela tem de ser a trava.
    const partes = fonte.split(/(?=export async function )/).filter((p) => p.startsWith("export async function "));
    expect(partes.length, "encontrou as ações de grupos").toBeGreaterThanOrEqual(7);
    for (const parte of partes) {
      const nome = /export async function (\w+)/.exec(parte)![1];
      const primeira = /await (\w+)\(/.exec(parte);
      expect(primeira, `${nome} precisa começar com uma exigência de cargo`).not.toBeNull();
      expect(primeira![1], `${nome}: a primeira coisa deve ser exigirGestao()`).toBe("exigirGestao");
    }
  });

  it("quadrantes: toda ação começa conferindo a sessão (os três cargos usam, mas nunca sem login)", () => {
    const fonte = readFileSync(path.join(RAIZ_PAGINAS, "quadrantes", "actions.ts"), "utf8");
    const partes = fonte.split(/(?=export async function )/).filter((p) => p.startsWith("export async function "));
    expect(partes.length, "encontrou as ações de quadrantes").toBeGreaterThanOrEqual(9);
    for (const parte of partes) {
      const nome = /export async function (\w+)/.exec(parte)![1];
      const primeira = /await (\w+)\(/.exec(parte);
      expect(primeira, `${nome} precisa começar conferindo a sessão`).not.toBeNull();
      expect(primeira![1], `${nome}: a primeira coisa deve ser exigirSessao()`).toBe("exigirSessao");
    }
  });

  it("cadastro rápido de membro no quadrante é só da gestão (secretaria não cadastra membros)", () => {
    const fonte = readFileSync(path.join(RAIZ_PAGINAS, "quadrantes", "novo-membro-actions.ts"), "utf8");
    const partes = fonte.split(/(?=export async function )/).filter((p) => p.startsWith("export async function "));
    expect(partes.length).toBeGreaterThanOrEqual(1);
    for (const parte of partes) expect(/await (\w+)\(/.exec(parte)![1]).toBe("exigirGestao");
  });

  it.each(["page.tsx", "espera/page.tsx"])("%s: quem vê a página nem sempre exclui (a exclusão pede gestão)", (nome) => {
    const fonte = fonteDe(nome);
    expect(fonte).toMatch(/await exigirSessaoPagina\(\)/); // a secretaria entra para ver
    expect(fonte).toMatch(/await exigirGestao\(\)/); // mas a ação de excluir é da gestão
    expect(fonte).not.toMatch(/await exigirSessao\(\)/);
  });

  it("notas e exclusão de ficha Kids pedem gestão; editar ficha pede só estar logado", () => {
    const fonte = readFileSync(path.join(RAIZ_PAGINAS, "actions.ts"), "utf8");
    const corpo = (nome: string) => new RegExp(`export async function ${nome}\\([\\s\\S]*?\\n\\}`).exec(fonte)?.[0] ?? "";
    expect(corpo("excluirInscricaoKids")).toMatch(/await exigirGestao\(\)/);
    expect(fonte).toMatch(/async function usuarioDaSessao\(\) \{\s*const sessao = await exigirGestao\(\)/); // notas
    expect(corpo("editarInscricao")).toMatch(/await exigirSessao\(\)/);
    expect(corpo("editarInscricaoKids")).toMatch(/await exigirSessao\(\)/);
  });
});

describe("toda rota de API do painel confere a sessão", () => {
  const rotas = achar(RAIZ_API, "route.ts");

  it("encontra as rotas (para o teste não passar à toa)", () => {
    expect(rotas.length).toBeGreaterThan(0);
  });

  it.each(rotas.map((r) => [relativo(RAIZ_API, r), r]))("%s", (nome, arquivo) => {
    const fonte = readFileSync(arquivo, "utf8");
    const guarda = /await lerSessao\(\)/.exec(fonte);
    expect(guarda, `${nome} precisa conferir a sessão`).not.toBeNull();
    const primeiroUsoDoBanco = fonte.indexOf("prisma.");
    if (primeiroUsoDoBanco >= 0) expect(guarda!.index).toBeLessThan(primeiroUsoDoBanco);
  });
});

describe("a lista de inscritos não carrega nada sem sessão válida", () => {
  it("conta desativada ou sem sessão: a página é interrompida antes de consultar o banco", async () => {
    const consultas = { inscricao: vi.fn(), evento: vi.fn() };
    vi.resetModules();
    vi.doMock("@/lib/prisma", () => ({ default: { inscricao: { findMany: consultas.inscricao }, evento: { findMany: consultas.evento } } }));
    vi.doMock("@/lib/auth", () => ({
      exigirSessao: vi.fn(),
      exigirSessaoPagina: vi.fn().mockRejectedValue(new Error("REDIRECT:/painelmmc/login")),
    }));

    const { default: Pagina } = await import("./page");
    await expect(Pagina({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/painelmmc/login");
    expect(consultas.inscricao).not.toHaveBeenCalled();
    expect(consultas.evento).not.toHaveBeenCalled();

    vi.doUnmock("@/lib/prisma");
    vi.doUnmock("@/lib/auth");
  });
});
