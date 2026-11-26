import { test, expect, type Page } from "@playwright/test";
import { ADMIN } from "./ambiente";
import { consulta, criarConta, criarInscricaoAdulto, resetar, type Cenario } from "./banco";

// O painel da coordenação, como uma pessoa usa: painel escondido sem login, entrar, ver as inscrições, baixar a planilha,
// convidar uma conta nova e conferir que a coordenação não enxerga a gestão de usuários.

test.describe.configure({ mode: "serial" });

let cenario: Cenario;
test.beforeAll(async () => {
  cenario = await resetar();
  await criarInscricaoAdulto(cenario.adultoId, "Maria Painel", "maria.painel@teste.com");
});

async function entrar(page: Page, usuario: string, senha: string) {
  await page.goto("/painelmmc/login");
  await page.getByPlaceholder("Ex: Joao").fill(usuario);
  await page.locator('input[type="password"]').fill(senha);
  await page.getByRole("button", { name: "Entrar no Painel" }).click();
}

test("sem login, o painel parece não existir (404), inclusive a planilha", async ({ page }) => {
  for (const caminho of ["/painelmmc", "/painelmmc/usuarios", "/painelmmc/kids"]) {
    const resposta = await page.goto(caminho);
    expect(resposta?.status(), caminho).toBe(404);
  }
  const planilha = await page.request.get("/api/painelmmc/exportar/inscritos");
  expect([401, 404]).toContain(planilha.status());
});

test("senha errada não entra e mostra a mensagem genérica", async ({ page }) => {
  await entrar(page, ADMIN.nome, "senha-errada-123");
  await expect(page.getByText("Usuário ou senha incorretos.")).toBeVisible();
  await expect(page).toHaveURL(/\/painelmmc\/login/);
});

test("administrador entra e vê as inscrições com o evento de cada uma", async ({ page }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/);
  await expect(page.getByRole("heading", { name: "Inscrições Recebidas" })).toBeVisible();

  await expect(page.getByRole("columnheader", { name: "Evento" })).toBeVisible();
  const linha = page.getByRole("row", { name: /Maria Painel/ });
  await expect(linha).toContainText("Cenáculo E2E");
  await expect(linha).toContainText("maria.painel@teste.com");
});

test("já logado, o endereço do login leva direto ao painel", async ({ page }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/);

  await page.goto("/painelmmc/login");
  await expect(page).toHaveURL(/\/painelmmc$/);
});

test("a busca acha por e-mail e avisa quando não há resultado", async ({ page }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  const busca = page.getByPlaceholder("Digite para buscar...");

  await busca.fill("maria.painel@");
  await expect(page.getByRole("row", { name: /Maria Painel/ })).toBeVisible();

  await busca.fill("ninguem-com-esse-nome");
  await expect(page.getByText("Nenhum inscrito corresponde aos filtros selecionados.")).toBeVisible();
});

test("a planilha de inscritos baixa como um arquivo do Excel", async ({ page }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/);

  const resposta = await page.request.get("/api/painelmmc/exportar/inscritos");
  expect(resposta.status()).toBe(200);
  expect(resposta.headers()["content-type"]).toContain("spreadsheetml");
  const corpo = await resposta.body();
  expect(corpo.subarray(0, 2).toString()).toBe("PK"); // um .xlsx é um zip
  expect(corpo.byteLength).toBeGreaterThan(1000);
});

test("sair do sistema fecha o painel de novo", async ({ page }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/);

  await page.getByRole("button", { name: "Sair do Sistema" }).click();
  await expect(page).toHaveURL(/\/painelmmc\/login/);

  const resposta = await page.goto("/painelmmc");
  expect(resposta?.status()).toBe(404);
});

test("convite: o admin gera o link, a pessoa cria a conta e a coordenação não vê a gestão de usuários", async ({ page, browser }) => {
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/); // espera o login terminar antes de seguir para outra página
  await page.goto("/painelmmc/usuarios");
  await page.getByPlaceholder("ex.: mateus").fill("coord-e2e");
  await page.getByRole("button", { name: "Gerar convite" }).click();
  const link = await page.getByLabel("Link", { exact: true }).inputValue();
  expect(link).toMatch(/\/convite\/.+/);

  // a pessoa convidada, noutro navegador (sem a sessão do admin)
  const contexto = await browser.newContext({ baseURL: new URL(link).origin });
  const convidada = await contexto.newPage();
  await convidada.goto(link);
  await expect(convidada.getByRole("heading", { name: /Criar sua conta/ })).toBeVisible();
  await expect(convidada.locator('input[name="usuario"]')).toHaveValue("coord-e2e"); // escolhido pelo admin, não editável
  await convidada.locator('input[name="senha"]').fill("senha-da-coord-123");
  await convidada.locator('input[name="confirmacao"]').fill("senha-da-coord-123");
  await convidada.getByRole("button", { name: "Criar conta e entrar" }).click();
  await expect(convidada).toHaveURL(/\/painelmmc$/);

  // coordenação vê as inscrições, mas não "Usuários"
  await expect(convidada.getByRole("heading", { name: "Inscrições Recebidas" })).toBeVisible();
  await expect(convidada.getByRole("link", { name: "Usuários" })).toHaveCount(0);
  await convidada.goto("/painelmmc/usuarios");
  await expect(convidada).toHaveURL(/\/painelmmc$/);

  // o link só vale uma vez
  const outra = await browser.newContext({ baseURL: new URL(link).origin });
  const reuso = await outra.newPage();
  await reuso.goto(link);
  await expect(reuso.getByRole("heading", { name: "Convite inválido ou expirado" })).toBeVisible();

  await contexto.close();
  await outra.close();
});

test("cargos: a secretaria só mexe em fichas (edita e lê notas); a coordenação gere tudo, menos usuários", async ({ page, browser }) => {
  await criarConta("coord-fichas", "senha-da-coord-123", "COORDENACAO");

  // o admin convida com o cargo Secretaria
  await entrar(page, ADMIN.nome, ADMIN.senha);
  await expect(page).toHaveURL(/\/painelmmc$/);
  await page.goto("/painelmmc/usuarios");
  await page.getByPlaceholder("ex.: mateus").fill("sec-e2e");
  await page.getByLabel("Cargo", { exact: true }).selectOption("SECRETARIA");
  await page.getByRole("button", { name: "Gerar convite" }).click();
  const link = await page.getByLabel("Link", { exact: true }).inputValue();
  await expect(page.getByRole("row", { name: /sec-e2e/ })).toContainText("Nova conta (Secretaria)");

  // a secretaria aceita o convite e entra
  const contextoSec = await browser.newContext({ baseURL: new URL(link).origin });
  const sec = await contextoSec.newPage();
  await sec.goto(link);
  await sec.locator('input[name="senha"]').fill("senha-da-sec-123");
  await sec.locator('input[name="confirmacao"]').fill("senha-da-sec-123");
  await sec.getByRole("button", { name: "Criar conta e entrar" }).click();
  await expect(sec).toHaveURL(/\/painelmmc$/);
  await expect(sec.getByText("sec-e2e · Secretaria")).toBeVisible();

  // o menu dela tem só o que ela pode usar
  for (const item of ["Inscrições", "Inscrições Kids", "Lista de Espera"]) await expect(sec.getByRole("link", { name: item, exact: true })).toBeVisible();
  for (const item of ["Gerenciar Eventos", "Galeria de Fotos", "Frequência e Presença", "Usuários"]) await expect(sec.getByRole("link", { name: item })).toHaveCount(0);

  // digitar o endereço das áreas de gestão não adianta: volta para as inscrições
  for (const caminho of ["/painelmmc/eventos", "/painelmmc/galeria", "/painelmmc/frequencia", "/painelmmc/usuarios"]) {
    await sec.goto(caminho);
    await expect(sec, caminho).toHaveURL(/\/painelmmc$/);
  }
  // planilha de inscritos ela baixa; a de frequência é barrada
  expect((await sec.request.get("/api/painelmmc/exportar/inscritos")).status()).toBe(200);
  expect((await sec.request.get("/api/painelmmc/exportar/frequencia")).status()).toBe(403);

  // sem Excluir na ficha; edita a ficha da Maria
  const linha = sec.getByRole("row", { name: /Maria Painel/ });
  await expect(linha.getByRole("button", { name: "Excluir" })).toHaveCount(0);
  await linha.getByRole("button", { name: "Editar ficha" }).click();
  const janela = sec.getByRole("dialog", { name: "Editar ficha de inscrição" });
  await expect(janela.getByLabel("Nome completo")).toHaveValue("Maria Painel");
  await janela.getByLabel("Cidade").fill("Capão do Leão");
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela).toBeHidden();
  await expect(sec.getByRole("row", { name: /Maria Painel/ })).toContainText("Capão do Leão");

  // a nota automática registra o campo (sem o valor) e quem editou; ela LÊ a nota mas não tem campo para escrever
  await sec.getByRole("row", { name: /Maria Painel/ }).getByRole("button", { name: /Notas Internas/ }).click();
  await expect(sec.getByText("Ficha editada: Cidade.")).toBeVisible();
  await expect(sec.getByText(/Por sec-e2e/)).toBeVisible();
  await expect(sec.getByPlaceholder("Adicionar observação...")).toHaveCount(0);
  const notas = await consulta<{ texto: string }>(`SELECT texto FROM "Observacao" WHERE texto LIKE 'Ficha editada%'`);
  expect(notas.map((n) => n.texto)).toEqual(["Ficha editada: Cidade."]);

  // dado inválido: o aviso aparece ao lado do campo e a janela continua aberta
  await sec.getByRole("row", { name: /Maria Painel/ }).getByRole("button", { name: "Editar ficha" }).click();
  const janela2 = sec.getByRole("dialog", { name: "Editar ficha de inscrição" });
  await janela2.getByLabel("Telefone").fill("12");
  await janela2.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela2.getByText(/Telefone inválido/)).toBeVisible();
  await janela2.getByRole("button", { name: "Cancelar" }).click();

  // a coordenação: vê tudo, edita, escreve nota e exclui; só não tem Usuários
  const contextoCoord = await browser.newContext({ baseURL: new URL(link).origin });
  const coord = await contextoCoord.newPage();
  await entrar(coord, "coord-fichas", "senha-da-coord-123");
  await expect(coord).toHaveURL(/\/painelmmc$/);
  await expect(coord.getByText("coord-fichas · Coordenação")).toBeVisible();
  for (const item of ["Gerenciar Eventos", "Galeria de Fotos", "Frequência e Presença", "Lista de Espera"]) await expect(coord.getByRole("link", { name: item })).toBeVisible();
  await expect(coord.getByRole("link", { name: "Usuários" })).toHaveCount(0);

  const linhaCoord = coord.getByRole("row", { name: /Maria Painel/ });
  await expect(linhaCoord).toContainText("Capão do Leão");
  await expect(linhaCoord.getByRole("button", { name: "Editar ficha" })).toBeVisible();
  await expect(linhaCoord.getByRole("button", { name: "Excluir" })).toBeVisible();
  await linhaCoord.getByRole("button", { name: /Notas Internas/ }).click();
  await expect(coord.getByPlaceholder("Adicionar observação...")).toBeVisible();

  expect((await coord.goto("/painelmmc/eventos"))?.status()).toBe(200);
  await expect(coord).toHaveURL(/\/painelmmc\/eventos$/);
  expect((await coord.request.get("/api/painelmmc/exportar/frequencia")).status()).toBe(200);
  await coord.goto("/painelmmc/usuarios");
  await expect(coord).toHaveURL(/\/painelmmc$/);

  await contextoSec.close();
  await contextoCoord.close();
});

test("grupos pós-cenáculo: a coordenação cadastra os grupos, põe um membro neles, define coordenadores por ano; a secretaria não acessa", async ({ page, browser }) => {
  await criarConta("coord-grupos", "senha-da-coord-123", "COORDENACAO");
  await criarConta("sec-grupos", "senha-da-sec-123", "SECRETARIA");
  await entrar(page, "coord-grupos", "senha-da-coord-123");
  await expect(page).toHaveURL(/\/painelmmc$/);
  await expect(page.getByRole("link", { name: "Grupos", exact: true })).toBeVisible();

  // os 6 grupos da página Sobre, com dia, horário e local
  await page.goto("/painelmmc/grupos");
  await expect(page.getByText(/Nenhum grupo cadastrado ainda/)).toBeVisible();
  await page.getByRole("button", { name: "Cadastrar os grupos da página Sobre" }).click();
  await expect(page.getByText("6 grupo(s) cadastrado(s).")).toBeVisible();
  const salve = page.getByRole("article", { name: "Salve Maria" });
  await expect(salve).toContainText("Quarta-feira às 19h30 · Igreja Nossa Senhora de Fátima (R. Frederico Trebbi, 68)");
  await expect(page.getByRole("article")).toHaveCount(6);

  // repetir o botão não duplica nada
  await page.getByRole("button", { name: "Cadastrar os grupos da página Sobre" }).click();
  await expect(page.getByText("0 grupo(s) cadastrado(s).")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(6);

  // um membro novo na frequência, marcado em dois grupos (os grupos vêm da tabela)
  await page.goto("/painelmmc/frequencia");
  await page.getByRole("button", { name: /Gerenciar Membros/ }).click();
  await page.getByPlaceholder("Ex: João da Silva").fill("Ana Grupos");
  await page.getByLabel("Telefone", { exact: true }).fill("53999998888"); // o contato dela aparece na página Sobre quando ela coordena
  await page.getByLabel("Salve Maria", { exact: true }).check();
  await page.getByLabel("Gabaon", { exact: true }).check();
  await page.getByRole("button", { name: "+ Adicionar Membro" }).click();
  await expect(page.getByText("Membro cadastrado com sucesso!")).toBeVisible();

  // sem marcar nenhum grupo, o cadastro é recusado
  await page.getByPlaceholder("Ex: João da Silva").fill("Sem Grupo");
  await page.getByRole("button", { name: "+ Adicionar Membro" }).click();
  await expect(page.getByText(/Marque pelo menos um grupo/)).toBeVisible();

  // a tela de grupos conta o membro e permite escolhê-lo como coordenador do ano
  await page.goto("/painelmmc/grupos");
  const salve2 = page.getByRole("article", { name: "Salve Maria" });
  await expect(salve2).toContainText("1 membro(s)");
  await salve2.getByLabel(/Membro para coordenar Salve Maria/).selectOption({ label: "Ana Grupos" });
  await salve2.getByRole("button", { name: "Adicionar coordenador a Salve Maria" }).click();
  await expect(salve2.getByRole("listitem").filter({ hasText: "Ana Grupos" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("article", { name: "Salve Maria" }).getByRole("listitem").filter({ hasText: "Ana Grupos" })).toBeVisible(); // ficou gravado

  // outro ano começa sem coordenadores (eles mudam todo ano)
  await page.getByRole("link", { name: /^\d{4}$/ }).first().click(); // o ano mais novo da lista
  await expect(page).toHaveURL(/ano=\d{4}/);
  await expect(page.getByRole("article", { name: "Salve Maria" })).toContainText("Nenhum coordenador definido para");

  // editar o horário de um grupo
  const cartaoSalve = page.getByRole("article", { name: "Salve Maria" });
  await cartaoSalve.getByRole("button", { name: "Editar" }).click();
  await cartaoSalve.getByLabel("Horário").fill("20h30");
  await cartaoSalve.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("article", { name: "Salve Maria" })).toContainText("Quarta-feira às 20h30");

  // desativar o Gabaon: some do cadastro de membros novos (o histórico fica)
  await page.getByRole("article", { name: "Gabaon" }).getByRole("button", { name: "Desativar" }).click();
  await expect(page.getByRole("article", { name: "Gabaon" })).toContainText("Desativado");
  await page.goto("/painelmmc/frequencia");
  await page.getByRole("button", { name: /Gerenciar Membros/ }).click();
  await expect(page.getByLabel("Salve Maria", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Gabaon", { exact: true })).toHaveCount(0);

  // a página pública Sobre lê os MESMOS grupos: mostra o horário editado, o aviso de restrito, a coordenação (só o primeiro nome)
  // e não mostra o grupo desativado
  await page.goto("/sobre");
  await expect(page.getByRole("tab", { name: "Salve Maria" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Gabaon" })).toHaveCount(0);
  const painelSobre = page.getByRole("tabpanel");
  await expect(painelSobre).toContainText("Quarta-feira às 20h30");
  await expect(painelSobre).toContainText("Restrito para Cenantes.");
  await expect(painelSobre).toContainText("Coordenação");
  await expect(painelSobre).toContainText("Ana");
  await expect(painelSobre).not.toContainText("Ana Grupos"); // sobrenome de membro não vai para a página pública
  // e o contato de quem coordena, para quem quer falar com o grupo
  await expect(painelSobre.getByRole("link", { name: "(53) 99999-8888" })).toHaveAttribute("href", "tel:53999998888");
  await expect(painelSobre.getByRole("link", { name: "Chamar no WhatsApp" })).toHaveAttribute("href", "https://wa.me/5553999998888");

  // a planilha de frequência do grupo traz o nome do grupo no arquivo
  const salveId = await consulta<{ id: string }>(`SELECT id FROM "Grupo" WHERE nome = 'Salve Maria'`);
  const resposta = await page.request.get(`/api/painelmmc/exportar/frequencia?grupoId=${salveId[0].id}`);
  expect(resposta.status()).toBe(200);
  expect(resposta.headers()["content-disposition"]).toContain("Salve_Maria");

  // a secretaria não vê o item no menu e, se digitar o endereço, volta para as inscrições
  const contextoSec = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const sec = await contextoSec.newPage();
  await entrar(sec, "sec-grupos", "senha-da-sec-123");
  await expect(sec).toHaveURL(/\/painelmmc$/);
  await expect(sec.getByRole("link", { name: "Grupos", exact: true })).toHaveCount(0);
  await sec.goto("/painelmmc/grupos");
  await expect(sec).toHaveURL(/\/painelmmc$/);
  await contextoSec.close();
});

test("membros detalhados: cadastra com contato e aniversário, edita os dados e troca os grupos", async ({ page }) => {
  await entrar(page, "coord-grupos", "senha-da-coord-123");
  await expect(page).toHaveURL(/\/painelmmc$/);
  await page.goto("/painelmmc/frequencia");
  await page.getByRole("button", { name: /Gerenciar Membros/ }).click();

  // cadastro com os dados novos
  await page.getByPlaceholder("Ex: João da Silva").fill("Carla Detalhes");
  await page.getByLabel("Salve Maria", { exact: true }).check();
  await page.getByLabel("Telefone", { exact: true }).fill("53999998888");
  await page.getByLabel("E-mail", { exact: true }).fill("carla@teste.com");
  await page.getByLabel("Cidade", { exact: true }).fill("Pelotas");
  await page.getByLabel("Data de nascimento", { exact: true }).fill("1990-05-20");
  await page.getByLabel("Instagram", { exact: true }).fill("@carla.mmc");
  await page.getByLabel("Cenáculo (Só nº)").fill("83");
  await page.getByRole("button", { name: "+ Adicionar Membro" }).click();
  await expect(page.getByText("Membro cadastrado com sucesso!")).toBeVisible();

  const contato = page.getByRole("list", { name: "Contato de Carla Detalhes" });
  await expect(contato).toContainText("(53) 99999-8888");
  await expect(contato).toContainText("carla@teste.com");
  await expect(contato).toContainText("Pelotas");
  await expect(contato).toContainText("Aniversário: 20/05");
  await expect(contato).toContainText("@carla.mmc");

  // e-mail inválido é recusado na edição, sem fechar a janela
  await page.getByRole("button", { name: "Editar Carla Detalhes" }).click();
  const janela = page.getByRole("dialog");
  await janela.getByLabel("E-mail", { exact: true }).fill("sem-arroba");
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela.getByText("E-mail inválido.")).toBeVisible();

  // edição certa: muda a cidade e põe a pessoa também no Marta e Maria
  await janela.getByLabel("E-mail", { exact: true }).fill("carla@teste.com");
  await janela.getByLabel("Cidade", { exact: true }).fill("Canguçu");
  await janela.getByLabel("Marta e Maria", { exact: true }).check();
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Contato de Carla Detalhes" })).toContainText("Canguçu");

  // ficou gravado no banco: dados e os dois grupos
  const m = await consulta<{ cidade: string; cenaculoFeito: number; instagram: string }>(`SELECT cidade, "cenaculoFeito", instagram FROM "Membro" WHERE nome = 'Carla Detalhes'`);
  expect(m[0]).toMatchObject({ cidade: "Canguçu", cenaculoFeito: 83, instagram: "carla.mmc" });
  const grupos = await consulta<{ nome: string }>(
    `SELECT g.nome FROM "MembroGrupo" mg JOIN "Grupo" g ON g.id = mg."grupoId" JOIN "Membro" m ON m.id = mg."membroId" WHERE m.nome = 'Carla Detalhes' ORDER BY g.nome`
  );
  expect(grupos.map((g) => g.nome)).toEqual(["Marta e Maria", "Salve Maria"]);
});

test("quadrantes: a secretaria cria o quadrante do Cenáculo e monta com membro, inscrito e pessoa de fora", async ({ page }) => {
  await entrar(page, "sec-grupos", "senha-da-sec-123");
  await expect(page).toHaveURL(/\/painelmmc$/);
  await page.getByRole("link", { name: "Quadrantes", exact: true }).click();
  await expect(page).toHaveURL(/\/painelmmc\/quadrantes$/);

  // cria o quadrante do evento a partir do modelo do Cenáculo
  await page.getByRole("button", { name: "Criar quadrante de Cenáculo E2E" }).click();
  await expect(page).toHaveURL(/\/painelmmc\/quadrantes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Equipe II – Equipe de Contato" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Sineteira" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(22); // 1 + 5 + 8 + 2 + 6 seções do modelo

  // um membro da comunidade na equipe, com função
  const sineteira = page.getByRole("article", { name: "Sineteira" });
  await sineteira.getByRole("button", { name: "Adicionar pessoa em Sineteira" }).click();
  const painel = sineteira.getByRole("group", { name: "Adicionar pessoa em Sineteira" });
  await painel.getByLabel("Pessoa").selectOption({ label: "Carla Detalhes" });
  await painel.getByLabel("Função (opcional)").fill("Titular");
  await painel.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(sineteira.getByRole("row", { name: /Carla Detalhes/ })).toContainText("Canguçu"); // cidade vem do cadastro dela
  await expect(sineteira.getByRole("row", { name: /Carla Detalhes/ })).toContainText("20/05"); // aniversário, sem o ano

  // um cursista (inscrito) em um grupo do retiro; ele some da lista de candidatos depois
  const grupo1 = page.getByRole("article", { name: "Grupo 1" });
  await grupo1.getByRole("button", { name: "Adicionar pessoa em Grupo 1" }).click();
  const painelG = grupo1.getByRole("group", { name: "Adicionar pessoa em Grupo 1" });
  await painelG.getByRole("button", { name: "Inscrito (cursista)" }).click();
  await painelG.getByLabel("Pessoa").selectOption({ label: "Maria Painel" });
  await painelG.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(grupo1.getByRole("row", { name: /Maria Painel/ })).toBeVisible();
  await expect(painelG.getByLabel("Pessoa").locator("option")).toHaveCount(0);

  // uma pessoa de fora (serviçal) digitada à mão
  const servicais = page.getByRole("article", { name: "Serviçais" });
  await servicais.getByRole("button", { name: "Adicionar pessoa em Serviçais" }).click();
  const painelS = servicais.getByRole("group", { name: "Adicionar pessoa em Serviçais" });
  await painelS.getByRole("button", { name: "Pessoa de fora" }).click();
  await painelS.getByLabel("Nome", { exact: true }).fill("João de Fora");
  await painelS.getByLabel("Telefone", { exact: true }).fill("53988887777");
  await painelS.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(servicais.getByRole("row", { name: /João de Fora/ })).toContainText("(53) 98888-7777");

  // os grupos de Nossa Senhora do modelo são padrão: sem Renomear nem Excluir (só a cor da faixa muda)
  await expect(sineteira.getByText("Renomear")).toHaveCount(0);
  await expect(grupo1).toContainText("Nossa Senhora Rainha da Paz");
  await expect(grupo1.getByText("Renomear")).toHaveCount(0);
  await expect(grupo1.getByText("Excluir seção")).toHaveCount(0);
  await grupo1.getByRole("button", { name: "Cor #be123c" }).click();
  await expect(grupo1.getByRole("button", { name: "Cor #be123c" })).toHaveAttribute("aria-pressed", "true");

  // uma seção criada na hora se renomeia
  await page.getByLabel("Novo grupo ou seção").fill("Luz do Céu");
  await page.getByRole("button", { name: "+ Criar seção" }).click();
  const nova = page.getByRole("article", { name: "Luz do Céu" });
  await nova.getByText("Renomear").click();
  await nova.getByLabel("Novo nome da seção Luz do Céu").fill("Luz da Manhã");
  await nova.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("article", { name: "Luz da Manhã" })).toBeVisible();

  // tudo ficou gravado (recarregando a página)
  await page.reload();
  await expect(page.getByRole("article", { name: "Grupo 1" }).getByRole("row", { name: /Maria Painel/ })).toBeVisible();
  await expect(page.getByRole("article", { name: "Luz da Manhã" })).toBeVisible();
  await expect(page.getByLabel("Função de Carla Detalhes")).toHaveValue("Titular");
  await expect(page.getByRole("article", { name: "Serviçais" }).getByRole("row", { name: /João de Fora/ })).toBeVisible();

  // exportar: os botões levam a um PDF e a um Excel de verdade (a secretaria também pode)
  const exportar = page.getByRole("region", { name: "Exportar o quadrante" });
  await expect(exportar.getByRole("link", { name: "Ver PDF" })).toHaveAttribute("target", "_blank");
  const pdf = await page.request.get((await exportar.getByRole("link", { name: "Baixar PDF" }).getAttribute("href"))!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const xlsx = await page.request.get((await exportar.getByRole("link", { name: "Baixar Excel" }).getAttribute("href"))!);
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-disposition"]).toContain(".xlsx");
  await exportar.getByLabel(/Incluir a página/).uncheck(); // sem a página de grupos o link muda
  await expect(exportar.getByRole("link", { name: "Baixar PDF" })).toHaveAttribute("href", /grupos=0/);

  // tirar uma pessoa da lista não apaga o cadastro dela
  await page.getByRole("button", { name: "Tirar Carla Detalhes de Sineteira" }).click();
  await expect(page.getByRole("article", { name: "Sineteira" }).getByRole("row", { name: /Carla Detalhes/ })).toHaveCount(0);
  expect((await consulta(`SELECT 1 FROM "Membro" WHERE nome = 'Carla Detalhes'`)).length).toBe(1);

  // fora do login, o quadrante não abre
  const sem = await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin });
  const anonimo = await sem.newPage();
  const resposta = await anonimo.goto("/painelmmc/quadrantes");
  expect(resposta?.status()).toBe(404); // o painel finge que não existe para quem não entrou
  await expect(anonimo.getByText("Maria Painel")).toHaveCount(0);
  await sem.close();
});

test("quadrantes: a coordenação cadastra um membro novo sem sair do quadrante e já o escolhe; a secretaria não vê esse botão", async ({ page, browser }) => {
  await entrar(page, "coord-grupos", "senha-da-coord-123");
  await expect(page).toHaveURL(/\/painelmmc$/);
  await page.goto("/painelmmc/quadrantes");
  await page.getByRole("link", { name: "Abrir quadrante" }).click();

  const tesouraria = page.getByRole("article", { name: "Tesouraria" });
  await tesouraria.getByRole("button", { name: "Adicionar pessoa em Tesouraria" }).click();
  await tesouraria.getByText("Não achou? Cadastrar novo membro").click();

  const janela = page.getByRole("dialog", { name: "Cadastrar novo membro" });
  await janela.getByLabel("Nome completo").fill("Zélia Quadrante");
  await janela.getByLabel("Cidade", { exact: true }).fill("Jaguarão");
  await janela.getByLabel("Salve Maria", { exact: true }).check();
  await janela.getByRole("button", { name: "Cadastrar membro" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // o membro novo já está selecionado na lista; é só confirmar
  const painel = tesouraria.getByRole("group", { name: "Adicionar pessoa em Tesouraria" });
  await expect(painel.getByLabel("Pessoa")).toHaveValue(/.+/);
  await painel.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(tesouraria.getByRole("row", { name: /Zélia Quadrante/ })).toContainText("Jaguarão");

  // ficou cadastrado de verdade (aparece também na frequência), com o grupo
  const m = await consulta<{ n: number }>(
    `SELECT count(*)::int AS n FROM "Membro" m JOIN "MembroGrupo" mg ON mg."membroId" = m.id JOIN "Grupo" g ON g.id = mg."grupoId" WHERE m.nome = 'Zélia Quadrante' AND g.nome = 'Salve Maria'`
  );
  expect(m[0].n).toBe(1);

  // a secretaria monta quadrantes, mas não cadastra membros
  const contexto = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const sec = await contexto.newPage();
  await entrar(sec, "sec-grupos", "senha-da-sec-123");
  await expect(sec).toHaveURL(/\/painelmmc$/);
  await sec.goto("/painelmmc/quadrantes");
  await sec.getByRole("link", { name: "Abrir quadrante" }).click();
  await sec.getByRole("button", { name: "Adicionar pessoa em Tesouraria" }).click();
  await expect(sec.getByText("Não achou? Cadastrar novo membro")).toHaveCount(0);
  await contexto.close();
});
