# Testes automáticos do projeto

Este documento explica os testes que existem no projeto: para que servem, o que cada um verifica e como rodar.

## Para que servem

Um teste automático é um pequeno programa que usa o código do projeto e confere se o resultado é o esperado.
Eles servem para duas coisas:

1. **Descobrir quebras na hora.** Ao mudar o código, rodar `npm test` mostra em segundos se algo que funcionava parou de funcionar.
2. **Documentar regras.** Cada teste descreve, em português, uma regra do sistema (por exemplo, "evento sem data de abertura nunca fica ABERTO").

## Como rodar

```bash
npm test
```

Isso roda todos os testes uma vez (usa o [Vitest](https://vitest.dev)). Resultado esperado:

```
 Test Files  27 passed (27)
      Tests  298 passed (298)
```

Os arquivos de teste ficam ao lado do código que testam e terminam em `.test.ts`.

## Os testes que existem hoje

### 1. Status do evento: `lib/eventos.test.ts` (22 testes)

Testa a função `getStatusReal` (`lib/eventos.ts`), que decide se um evento está
`AGUARDANDO`, `ABERTO`, `FECHADO` ou `CONCLUIDO`. É ela que define quando o formulário de inscrição aparece.

- Se a coordenação escolheu um status manual (ABERTO, FECHADO, CONCLUIDO…), esse status vale sempre.
- Se o status é `AUTOMATICO`, ele é calculado pelas datas:

| Momento | Status |
|---|---|
| antes da data de abertura | AGUARDANDO |
| da abertura até o início do evento | ABERTO |
| do início até o fim (início + duração em dias) | FECHADO |
| depois do fim | CONCLUIDO |

- Os testes cobrem os **limites exatos** (o segundo da abertura, o segundo do início, o segundo do fim),
  eventos de 1 e de 3 dias, duração 0 (tratada como 1 dia) e evento sem data de abertura.
- Cada teste roda **duas vezes**, uma com o relógio do servidor em `UTC` (é o da Vercel) e outra em
  `America/Sao_Paulo` (a sua máquina), para garantir que o resultado não depende do fuso.
  Um teste extra confirma que o fuso foi mesmo aplicado.
- A função recebe a hora atual como parâmetro opcional (`agora`). Os testes usam isso para "congelar"
  o relógio e não dependerem do dia em que são executados.

### 2. Painel de admin: `app/painelmmc/actions.test.ts` (7 testes)

Testa a ação `adicionarNota` (`app/painelmmc/actions.ts`), usada no painel para registrar uma observação sobre uma inscrição.

- **Grava a nota com o usuário logado e lista com o nome do autor.** A nota deve ficar ligada ao `id` do usuário da sessão e, ao listar, o nome dele deve aparecer.
- **Recusa e não grava nada se o usuário da sessão não existe.**
- **Texto vazio não cria nota.**
- **Notas e exclusão no Kids:** a nota de uma criança fica ligada só à inscrição Kids (nunca também a uma de adulto). Excluir uma
  inscrição Kids apaga também as notas dela, sem tocar nas outras.
- **Sem login, nada acontece:** sem sessão, as ações do painel recusam e não gravam nem apagam nada.

Este teste usa um **banco de dados de verdade**. O motivo: o bug que ele protege (a nota apontava para uma tabela
errada) era uma regra do banco (chave estrangeira), e só um banco real reproduz isso. Foi confirmado que o teste
falha se esse bug voltar.

### 3. Regras de entrada das inscrições: `lib/inscricao.test.ts` (29 testes, sem banco)

Testam os schemas de `lib/inscricao.ts` (feitos com a biblioteca `zod`), que decidem o que a API aceita.

- **Adulto:** campos obrigatórios, e-mail normalizado (minúsculas, sem espaços), telefone com 10 ou 11 dígitos, tamanho máximo dos
  textos, data inválida (`2020-02-31`, futuro, antes de 1900) vira mensagem de erro e não erro 500. Campos desconhecidos são ignorados.
- **Kids:** só os campos combinados são aceitos; **qualquer campo extra é rejeitado** (assim nada além do mínimo da criança entra).
  Só o primeiro nome da criança, parentesco de uma lista fechada, consentimento do responsável obrigatório.
  Se o responsável marca "prefiro falar com a equipe", o texto de saúde é descartado.
- **Lista de espera:** nome, e-mail e telefone válidos, e o retiro só pode ser Cenáculo, Kids ou Cenaculão. O telefone aceita o
  código do país (`+55`) na frente.
- **Faixa de 8 a 10 anos:** a criança fora da faixa é aceita (podem existir exceções), e `foraDaFaixaKids` calcula o aviso para a
  equipe usando a idade **na data do evento**.

### 4. API de inscrição: `app/api/inscricao/route.test.ts` (21 testes, com banco)

Chamam a rota `POST /api/inscricao` de verdade, contra o banco de testes.

- **O servidor confere se o evento está aberto** (evento fechado responde 403 e não grava nada; evento inexistente, 404).
- **Resposta sem dados:** o sucesso devolve só uma mensagem, nunca os dados da inscrição nem de saúde.
- **Duplicidade garantida pelo banco:** adulto por e-mail (mesmo com letras maiúsculas diferentes); Kids por evento + e-mail do
  responsável + nome + nascimento da criança. Irmãos podem se inscrever; a mesma criança, não. O aviso é genérico e **não confirma**
  que um e-mail ou uma criança já está inscrita.
- **Limite de tentativas:** a 11ª tentativa do mesmo IP em 10 minutos recebe erro 429 e não grava; outro IP continua liberado;
  envios inválidos também contam.
- **Robôs (honeypot):** campo escondido preenchido, formulário enviado em menos de 1 segundo ou envio direto sem o formulário recebem
  um sucesso falso e **nada é gravado**.
- **Kids:** campo extra, falta de consentimento ou cadastro de adulto em evento Kids são recusados (400) e nada é gravado.
  O momento do aceite é registrado pelo servidor.

### 5. Lista de espera: `app/inscricao/actions.test.ts` (8 testes, com banco)

Testa `salvarPreCadastro`, que devolve um resultado (`ok` ou `erro` com o aviso de cada campo): grava e normaliza o e-mail; repetir o
mesmo e-mail e retiro não cria outra linha (e responde igual); dados inválidos não gravam nada e devolvem o aviso do campo errado; a
6ª tentativa do mesmo IP é recusada; robôs (campo escondido preenchido, envio rápido demais ou sem o horário de abertura) recebem
sucesso falso sem gravar.

### 6. Limitador de tentativas: `lib/limite.test.ts` (8 testes, com banco) e `lib/ip.test.ts` (4 testes)

O limitador (`lib/limite.ts`) conta tentativas por chave (por exemplo, o IP) numa janela de tempo, no Postgres.

- Permite até o máximo e recusa a tentativa seguinte, dizendo em quantos segundos tentar de novo.
- Chaves diferentes não interferem entre si; depois da janela volta a liberar.
- **20 envios simultâneos não furam o limite** (a contagem é feita numa única operação do banco).
- `estaBloqueado` só consulta, sem contar; `limpar` zera; `limparVencidas` apaga só o que tem mais de um dia.
- `lib/ip.ts` lê o IP do visitante (primeiro IP do `x-forwarded-for`; valor padrão se não houver).

### 7. Login: `app/api/login/route.test.ts` (11 testes, com banco)

O login conta só as senhas **erradas**, em duas contagens separadas, ambas numa janela de 15 minutos (valores em `LIMITES`, em
`lib/limite.ts`):

- **Por usuário: 5 erros.**
- **Por IP: 10 erros.** Um teto maior que o de um usuário só: na coordenação todos usam o mesmo Wi-Fi, e um usuário que erra bastante
  **não** trava os outros do mesmo IP. Já um IP que erra com vários nomes diferentes esbarra nos 15 e fica bloqueado para todos.

O que os testes conferem:

- Login certo entra e entrega o cookie; senha errada e usuário inexistente dão a mesma resposta.
- Depois do máximo de erros no mesmo usuário, bloqueia (429) mesmo com a senha certa, e o bloqueio vale em qualquer IP.
- O bloqueio de um usuário **não** trava outros usuários do mesmo IP.
- Um IP que erra com muitos nomes diferentes é bloqueado para todos os usuários.
- O bloqueio vale também para nomes que não existem, sem revelar quais usuários existem.
- Um login certo zera as falhas daquele usuário.
- **Conta desativada não entra**, mesmo com a senha certa, e a resposta é igual à de senha errada (não revela que a conta existe).
  Reativada, volta a entrar.
- O nome do usuário vale em maiúsculas ou minúsculas (e com espaços nas pontas).
- O cookie de sessão guarda o **identificador da conta**, e não o nome.
- **Não existe senha provisória:** uma conta cuja senha foi gravada em texto puro (sem criptografia) **não entra**, nem digitando
  exatamente essa senha. Foi confirmado que o teste falha se esse caminho voltar.

### 8. Honeypot: `lib/honeypot.test.ts` (7 testes, sem banco)

Campo escondido preenchido é robô; formulário enviado em menos de 1 segundo é robô; sem o horário de abertura só é robô quando
o horário é exigido; pessoa de verdade passa.

### 9. Telefone: `lib/telefone.test.ts` (7 testes, sem banco)

A regra do telefone (DDD + número, 10 ou 11 dígitos, aceita o `55` do país na frente) e a máscara que formata enquanto a pessoa
digita: fixo vira `(53) 3333-4444` e celular `(53) 99999-9999`. O DDD 55 (Santa Maria) não é confundido com o código do país.

### 10. Telas dos formulários: `app/inscricao/formularios.test.tsx` (11 testes, sem banco)

Abrem o formulário de verdade (num navegador simulado, o `jsdom`), digitam como uma pessoa e conferem **o que seria enviado** e **o
que aparece na tela**, para adulto, Kids e lista de espera.

- **O horário em que o formulário foi aberto vai junto no envio**, mesmo depois de a pessoa digitar. Foi esse teste que reproduziu um
  bug sério: o horário era apagado a cada tecla, e o servidor tratava todo mundo como robô e descartava a inscrição.
- **Telefone inválido não é enviado:** o aviso aparece ao lado do campo e o que foi digitado continua na tela. Corrigindo só o
  telefone, o aviso some e o envio passa.
- **Avisos do servidor** aparecem ao lado do campo certo, sem apagar o resto.
- **Kids:** só os campos combinados são enviados; o botão "prefiro informar à equipe" desabilita o texto de saúde e vira um aviso.

Esses testes não precisam de banco.

### 11. Planilhas exportadas: `lib/planilha.test.ts` (15 testes, sem banco)

Testam `lib/planilha.ts`, que monta as planilhas `.xlsx` do painel: inscritos adultos, inscritos Kids e frequência.

- **O conteúdo:** cabeçalho em negrito e uma linha por inscrição, com os dados como foram digitados; `-` nos campos vazios; notas
  internas juntas com ` | `; número de colunas igual ao do cabeçalho.
- **Datas sem erro de fuso:** a data de nascimento não anda um dia, e a hora da inscrição aparece no horário de Brasília mesmo com o
  servidor em UTC (a Vercel).
- **Kids:** idade **na data do evento**, aviso "fora da faixa 8-10", saúde como texto, como "Falar com a equipe no dia" ou `-`, e o
  parentesco por extenso ("Mãe").

- **Cabeçalhos claros:** na planilha do Kids, telefone e e-mail aparecem como "Telefone do responsável" e "E-mail do responsável".
- **Nome do arquivo:** sem acentos nem símbolos (inclusive quebras de linha, que poderiam atrapalhar o cabeçalho do download) e com o
  dia de hoje em Brasília.

**O teste de segurança (importante).** Um texto digitado no formulário público como `=HYPERLINK("http://golpe.example","clique")`,
`=1+1`, `@SUM(1,2)`, `+55 53 99999-9999` ou `-2+3` poderia ser executado por um programa de planilha **se** fosse gravado como
fórmula. O teste gera uma planilha com todos esses textos, **abre o arquivo `.xlsx` por dentro** (ele é um zip; o teste tem um
leitor mínimo, sem bibliotecas) e confere três coisas:

1. não existe nenhuma célula de fórmula no arquivo (a marca `<f>`);
2. toda célula é do tipo **texto**;
3. o conteúdo está lá **exatamente como foi digitado** (os dados não são alterados, nada de apóstrofo na frente).

Isso vale para as três planilhas. Foi confirmado que o teste **falha** se uma célula virar fórmula de verdade.

*Por que não "neutralizamos" os dados:* o conselho comum de colocar um `'` na frente de textos que começam com `=`, `+`, `-` ou `@`
vale para arquivos **CSV**. Num `.xlsx`, texto é gravado como texto, e só vira fórmula se o código pedir de propósito. Colocar o
apóstrofo estragaria dados de verdade (por exemplo, um telefone começando com `+55`) para evitar um risco que não existe. O teste
acima é a garantia no lugar disso: se uma troca futura de biblioteca mudar esse comportamento, ele avisa.

### 12. Rotas de exportação: `app/api/painelmmc/exportar/[tipo]/route.test.ts` (9 testes, com banco)

Chamam `GET /api/painelmmc/exportar/inscritos`, `/kids` e `/frequencia` de verdade, contra o banco de testes, e **abrem o `.xlsx` que
voltou** para conferir o conteúdo.

- **Quem pode baixar:** sem login, nenhuma das três planilhas é entregue (erro 401). A rota confere o login por conta própria, sem depender só do proxy.
- **Inscritos adultos:** entrega o evento escolhido, com as notas e o nome de quem escreveu, sem as inscrições de outros eventos e sem
  nenhuma criança. Sem escolher evento, entrega todos. O nome do arquivo e o tipo (`.xlsx`) vêm certos, e a resposta não fica em cache.
- **Texto perigoso** digitado no formulário (`=1+1`, `=HYPERLINK(...)`) sai como texto, sem fórmula, também por este caminho.
- **Kids:** entrega a criança com o contato do responsável (telefone e e-mail), o aviso "Falar com a equipe no dia" e o parentesco por
  extenso, e nenhum adulto.
- **Frequência:** entrega os membros com as presenças, e filtra por grupo.
- Evento inexistente e relatório desconhecido dão 404.

### 13. Convites para contas do painel: `lib/convite-regras.test.ts` (24 testes, sem banco) e `lib/convite.test.ts` (21 testes, com banco)

O admin gera um **link de uso único** para uma pessoa criar a conta dela: ele escolhe o **usuário** e a pessoa só define a senha.

*Regras sem banco* (`lib/convite-regras.ts`):

- O **código do link** é aleatório (256 bits), nunca se repete e só usa caracteres seguros para um link. No banco fica apenas o **hash**
  do código.
- **Usuário** reservado: 3 a 30 caracteres, só letras sem acento, números, ponto, hífen e sublinhado.
- **Senha:** no mínimo 10 caracteres e, no máximo, 72 *bytes* (o bcrypt ignoraria o resto em silêncio).
- O convite vale **48 horas** e vence exatamente na hora marcada; "usado" e "revogado" valem mais que o prazo.

*Com banco* (`lib/convite.ts`):

- **Criar:** o código aparece só no retorno; o banco guarda o hash (o teste confirma que o código não está em nenhum campo). Recusa
  usuário inválido, usuário que já existe (**sem diferenciar maiúsculas de minúsculas**) e um segundo convite pendente para o mesmo
  usuário (que volta a ser possível depois de revogar ou de vencer).
- **Aceitar:** cria a conta **COORDENACAO**, ativa, com a senha em hash, e marca o convite como usado. O mesmo link não funciona duas
  vezes; convite vencido, revogado ou com código errado não cria nada.
- **Cargo no convite:** sem dizer o cargo, vale COORDENACAO; com **SECRETARIA**, a conta nasce secretaria. **ADMIN** (ou um cargo
  inventado) é recusado, e se o convite aparecesse adulterado no banco com ADMIN, a conta nasceria com o cargo de menos poder.
- **Senha fraca** é recusada e o convite continua livre para tentar de novo. Se o usuário foi ocupado no meio do caminho, a conta não é
  criada e o convite **não é gasto** (a transação é desfeita).
- **Vários cliques ao mesmo tempo** no mesmo link criam, no máximo, uma conta.
- **Revogar:** só convites livres (não os já usados nem os já revogados).

*Redefinição de senha* (o admin gera um link para uma conta que já existe):

- **Gerar o link já invalida a senha atual** (a antiga para de funcionar na hora) e **derruba as sessões abertas** da conta.
- Aceitar o link dá a senha nova à **mesma conta** (nenhuma conta nova é criada), o link não funciona de novo, e as sessões abertas
  desde que o link foi gerado também caem.
- Gerar outro link revoga o anterior que ainda estava pendente.
- Não redefine senha de **administrador**, de conta **desativada** nem de conta que não existe (e nesses casos a senha fica intacta).
- Se a conta for desativada depois de gerado o link, o link não vale e a senha não muda.

Há duas proteções sobrepostas contra reuso de convite (a checagem do estado e a condição dentro da transação). Foi confirmado que os
testes falham se **as duas** forem removidas.

### 14. Página do convite: `app/convite/[codigo]/actions.test.ts` (5 testes, com banco) e `convite.test.tsx` (9 testes, de tela)

A pessoa convidada abre o link, vê o **usuário que o admin escolheu** já preenchido (só para leitura) e define apenas a senha.

*A ação do servidor (com banco):*

- Cria a conta, **já entra no painel** (o cookie de sessão gravado é válido e é do usuário certo) e manda para `/painelmmc`.
- Senhas diferentes ou senha curta: o aviso volta ao lado do campo e o convite **não é gasto**.
- Link inválido ou já usado: a mesma mensagem, sem conta e sem cookie.
- **Limite de tentativas** por IP (10 a cada 15 minutos): a 11ª é recusada mesmo com um convite válido, que continua livre; outro IP não é afetado.

*As telas (num navegador simulado):*

- O formulário mostra o usuário só para leitura; senha curta ou senhas diferentes **avisam ao lado do campo sem enviar nada**; uma senha
  boa envia o código do convite e a senha; o aviso do servidor aparece **sem apagar o que foi digitado**.
- A página mostra o formulário para um convite válido. Para link inexistente, vencido, já usado ou revogado, mostra **exatamente a
  mesma mensagem**, sem o nome do usuário e sem formulário: ninguém descobre se um código já existiu.

- O **link de redefinição** usa a mesma página, com o texto "Definir nova senha" e o usuário que já existe (em vez de "Criar sua conta").

A página também pede ao navegador para **não repassar o código do endereço** a outros sites (`no-referrer`) e fica fora dos buscadores.
O link inválido responde com o mesmo status de um válido (200), para o código de resposta também não entregar nada.

### 15. Sessão e contas: `lib/session.test.ts` (7 testes, sem banco) e `lib/auth.test.ts` (10 testes, com banco)

O cookie de login (a "sessão") guarda o **identificador da conta**, o momento em que foi emitido e quando vence, tudo assinado.

*O cookie (`lib/session.ts`):*

- Não aceita cookie ausente, malformado, **adulterado** (trocar a conta dentro dele invalida a assinatura), assinado com **outro
  segredo**, vencido, ou de formato antigo (assinado direito, mas sem o momento de emissão). Sem o segredo configurado, falha de forma
  explícita.

*Conferência no banco (`lib/auth.ts`):*

- **Conta desativada não tem sessão**, mesmo com o cookie dentro da validade, e isso vale **na hora**; reativar devolve o acesso.
- Cookie de conta que não existe não vale.
- **Redefinir a senha derruba os cookies anteriores:** um cookie emitido antes não vale mais; um novo login vale.
- **Renomear não passa o acesso para outra pessoa:** como o cookie guarda a conta (e não o nome), quem ficar com o nome antigo de alguém
  não herda a sessão dele.
- `exigirSessao` barra quem não entrou e conta desativada.
- **Só o ADMIN:** `exigirAdmin` (ações) barra a coordenação; `exigirAdminPagina` leva a coordenação de volta ao painel e quem não entrou
  ao login. Nem a **coordenação** nem a **secretaria** passam por essas exigências (só o admin gere contas).
- **Gestão:** `exigirGestao` (ações) e `exigirGestaoPagina` (páginas) deixam passar ADMIN e COORDENACAO e barram a SECRETARIA (a ação lança
  "Não autorizado"; a página volta às inscrições; sem login vai ao login). **Um cargo desconhecido no banco também não gere nada.**
  `exigirSessao` deixa passar os três cargos (editar fichas e usar quadrantes só pedem estar logado). Trocar o cargo de uma conta vale
  **na hora**, com a mesma sessão aberta.
- **Cargos** (`lib/papeis.test.ts`, sem banco): só ADMIN e COORDENACAO gerem; só COORDENACAO e SECRETARIA podem ser dadas a uma conta.
  Em `lib/usuarios.test.ts`: trocar coordenação ↔ secretaria mantém a senha e a sessão; nunca promove a ADMIN; não rebaixa o administrador.
  Em `actions.test.ts`: sem login ou como coordenação, nem convidar com cargo nem trocar cargo funcionam.
- **Guarda do código** (`app/painelmmc/protecao.test.ts`): eventos, galeria e frequência (página **e** ações) usam a exigência de gestão e nenhuma
  ficou só com `exigirSessao`; excluir ficha e lista de espera, notas e excluir Kids também; editar ficha pede só estar logado. Se alguém trocar
  por uma exigência mais fraca, o teste quebra.

### 16. Painel escondido: `proxy.test.ts` (5 testes, sem banco)

O proxy é a primeira porta do painel (`/painelmmc`). Ele confere só o cookie; a conferência completa, no banco, é feita em cada página
e em cada ação.

- **Sem sessão, o painel finge que não existe:** qualquer endereço do painel (menos a tela de login) responde "não encontrado", igual a
  um endereço que nunca existiu, e **não redireciona ao login**. Assim, quem digita um endereço do painel não descobre que ele existe.
  Só a tela de login (`/painelmmc/login`) se mostra. Foi conferido com o site compilado: a resposta é idêntica, byte a byte, à de uma
  rota inexistente.
- Cookie falso, vazio ou **adulterado** (trocar a conta dentro dele) é tratado como sem sessão.
- Com sessão válida, o painel abre.
- **Fora dos buscadores:** as páginas e a API do painel mandam o cabeçalho `X-Robots-Tag: noindex, nofollow`. (Não se usa o
  `robots.txt` de propósito: ele anunciaria o endereço do painel.) As páginas públicas não recebem esse cabeçalho.

Efeito a ter em mente: quem estiver deslogado e abrir um endereço salvo do painel (por exemplo `/painelmmc`) vê "não encontrado"; o
caminho de entrada é `/painelmmc/login` (é para onde o cadeado do rodapé aponta).

### 17. Gestão de contas: `lib/usuarios.test.ts` (12), `app/painelmmc/usuarios/actions.test.ts` (6), `usuarios.test.tsx` (16), `page.test.tsx` (2) e `app/painelmmc/PainelShell.test.tsx` (6)

A tela `/painelmmc/usuarios`, **só para o ADMIN**: convidar pessoas, redefinir senhas, renomear e desativar contas. Os nomes em maiúsculas,
como ADMIN, são o cargo no banco; "excluir" uma conta é **desativar**: o histórico dela fica intacto.

*Lógica (`lib/usuarios.ts`, com banco):*

- **Renomear:** as notas antigas passam a mostrar o nome novo (o histórico continua lá). Recusa nome inválido, nome de outra conta (sem
  diferenciar maiúsculas; mudar só as maiúsculas da própria conta é permitido) e nome reservado por um convite pendente. Um link de
  redefinição ainda pendente passa a mostrar o nome novo.
- **Desativar:** a conta deixa de entrar na hora, as sessões abertas caem, os links de redefinição pendentes são revogados e **nada é
  apagado**. **Reativar** devolve o acesso, mas os cookies de antes da desativação **continuam mortos**.
- A conta de **administrador nunca é alterada** por aqui (renomear, desativar, reativar), nem conta que não existe.
- As listas da tela: o admin vem primeiro, **a senha nunca é devolvida**, e o código do link de convite nunca aparece (no banco há só o hash).

*As ações do servidor (`actions.test.ts`, com banco):*

- **Sem login ou como coordenação, NENHUMA ação funciona e nada muda no banco** (nem convite novo, nem senha, nem desativação). Cada
  ação confere o ADMIN antes de qualquer coisa; foi confirmado, uma a uma, que o teste falha se uma delas deixar de conferir.
- Como ADMIN: gerar convite devolve o link **uma vez**; redefinir a senha devolve o link e a senha antiga para de funcionar; revogar,
  renomear, desativar e reativar fazem o que dizem e recusam a conta de administrador.

*A tela (`usuarios.test.tsx`, num navegador simulado):*

- A conta de administrador aparece **protegida, sem botões**; as de coordenação têm Renomear, Redefinir senha e Desativar; a desativada
  oferece Reativar.
- O **link aparece uma única vez** (com o endereço do site e o aviso), o botão Copiar usa a área de transferência, e "Fechar" faz o link
  sumir. Erros (por exemplo, usuário que já existe) aparecem ao lado do campo, sem apagar o que foi digitado.
- Redefinir senha e desativar **perguntam antes**, avisando que a senha atual deixa de valer e que o histórico fica intacto; cancelar
  não faz nada. Renomear abre um campo com o nome atual e, se o servidor recusar, mostra o motivo na linha e mantém o campo aberto.
- A lista de convites mostra tipo, situação e quem usou; **só o pendente tem Revogar**.
- **A página** só abre para o ADMIN: quem não é ADMIN é mandado embora **sem sequer carregar a lista de usuários**.
- **O menu** mostra o item **"Usuários" só para o ADMIN** (a coordenação vê o resto do menu), mostra quem está logado e o cargo, e na
  tela de login não há menu.

### 18. Todas as páginas conferem a sessão: `app/painelmmc/protecao.test.ts` (12 testes, sem banco)

O proxy só olha o cookie. Se uma página não conferir a sessão **no banco**, uma conta desativada (com a pessoa logada) continua vendo
os dados. Isso aconteceu de verdade e foi descoberto num teste com o site compilado: a lista de inscritos, eventos, lista de espera,
galeria e frequência abriam mesmo com a conta desativada, enquanto a exportação e as ações já barravam. Foi corrigido, e este teste
**impede que volte**:

- **Varre todas as páginas do painel** e exige que cada uma (menos a de login, que é pública) chame
  `exigirSessaoPagina()` ou `exigirAdminPagina()` **antes de qualquer uso do banco**. Uma página nova, criada sem essa conferência, faz o
  teste falhar com uma mensagem apontando qual.
- Faz o mesmo para toda **rota de API** do painel (exige `lerSessao()` antes do banco).
- Prova, na lista de inscritos, que sem sessão válida a página é interrompida **antes de consultar o banco**.

### 19. Script do primeiro administrador: `lib/primeiro-admin.test.ts` (7 testes, sem banco)

O administrador é o dono do sistema: **só um**, e ele **não** nasce por convite nem pelo painel, só pelo terminal (`npm run admin:criar`).
Para esquecer a senha dele, há `npm run admin:redefinir-senha` (a tela de usuários não mexe na conta de administrador, de propósito).
A lógica (`lib/primeiro-admin.ts`) é testada contra um banco **falso, em memória**: um banco de verdade compartilhado com os outros
testes já tem administradores criados por eles, e o que se testa aqui é a regra.

- **Criar:** a conta é ADMIN, ativa, com a senha em **hash** (nunca em texto puro). Recusa se **já existe** um administrador (só pode
  haver um), usuário inválido, senha fraca (menos de 10 caracteres) e usuário já usado por outra conta (sem diferenciar maiúsculas); nesses
  casos nada é criado.
- **Redefinir:** troca a senha, **derruba as sessões abertas** e não mexe em outras contas. Recusa senha fraca; avisa quando não há
  administrador ou quando há mais de um (pede para informar qual); e **nunca altera uma conta que não seja ADMIN**.

*O script de terminal em si* (`scripts/primeiro-admin.ts`) foi conferido rodando de verdade, com as respostas simuladas, contra um banco
temporário: responder "não" na confirmação não muda nada; senhas diferentes ou curtas são recusadas; criar funciona; o **segundo admin é
recusado**; redefinir funciona. Depois, com o site compilado, a senha nova entra, a antiga não, e a tela de gestão de usuários abre para
esse administrador. O script mostra qual banco vai mexer e pede confirmação antes.

### 20. Edição de fichas: `lib/fichas.test.ts` (15, com banco), `app/painelmmc/editar-fichas.test.ts` (4, com banco), `app/painelmmc/EditarFicha.test.tsx` (17, de tela), `lib/fichas-form.test.ts` (6) e parte de `lib/inscricao.test.ts`

Os três cargos (administrador, coordenação e secretaria) corrigem fichas de adulto e Kids pelo painel. As regras (em `lib/fichas.ts`) são conferidas contra o banco:

- **Mesmas regras da inscrição pública** (`edicaoAdultoSchema` e `edicaoKidsSchema`): telefone, e-mail, data de nascimento, tamanhos. Kids continua
  **rejeitando campo extra** e sobrenome da criança. A edição **não aceita evento nem consentimento** (mesmo que venham no pedido): a ficha fica no
  mesmo evento e com o mesmo aceite (LGPD).
- **Grava só o que mudou** e devolve os nomes dos campos. Campo opcional **esvaziado é apagado** (vira vazio no banco), não ignorado. Sem nenhuma mudança
  (inclusive e-mail em maiúsculas ou com espaços), nada é gravado e **nenhuma nota** é criada.
- **Nota automática:** cada edição que muda algo deixa "Ficha editada: Telefone, Cidade." em nome de quem editou, **sem os valores** (dado de saúde
  não é copiado para as notas). Atualização e nota são **uma transação só**: se uma falha, a outra também não acontece.
- **E-mail repetido** no mesmo evento é recusado com aviso e **nada muda**; o mesmo e-mail em outro evento é permitido. Ficha Kids igual a outra
  (mesma criança, responsável e nascimento) também é recusada. Ficha excluída com a tela aberta volta com aviso, sem erro.
- Marcar "falar com a equipe" numa ficha Kids **apaga o texto de saúde**, como na inscrição.

*As ações* (`editarInscricao`, `editarInscricaoKids`) começam conferindo o cargo: **sem login ou como coordenação, nenhuma funciona e nada muda no
banco**; com qualquer um dos três cargos, funcionam e a nota fica no nome de quem editou. Dado inválido volta como erro de campo (não lança).

*Notas e exclusão* (`editar-fichas.test.ts`): a **secretaria é barrada** em escrever nota (adulto e Kids) e em excluir a ficha Kids, e nada muda no
banco; coordenação e administrador conseguem. A secretaria **lê** as notas (inclusive a automática de edição). Na planilha
(`exportar/[tipo]/route.test.ts`): a secretaria baixa inscritos e Kids, mas a de **frequência dá 403**, também para um cargo ausente ou desconhecido.

*A tela:* o botão **Editar ficha** aparece para os três cargos; **Excluir** e o campo de nota só para administrador e coordenação. O formulário abre com os dados atuais, mascara o telefone, mostra o
erro ao lado do campo e continua aberto com o que foi digitado; cancelar descarta. Valores antigos fora do padrão (Cenáculo, paróquia, como
conheceu) **são mantidos** se a pessoa não mexer, em vez de serem trocados ou apagados sem querer.

*No navegador* (`e2e/painel.spec.ts`): o administrador convida uma secretaria escolhendo o cargo. Ela entra com o menu reduzido (inscrições, Kids e
lista de espera), é mandada de volta às inscrições ao digitar eventos, galeria, frequência ou usuários, baixa a planilha de inscritos mas leva 403 na de
frequência, edita a ficha, lê a nota automática e **não tem** Excluir nem campo de nota. Já a coordenação vê todos os itens, **tem** editar, excluir e
nota, abre eventos e baixa a frequência, e só não consegue abrir Usuários.

### 21. Grupos pós-cenáculo: `lib/grupos-regras.test.ts` (12), `lib/grupos.test.ts` (22, com banco), `app/painelmmc/grupos/actions.test.ts` (4, com banco), `GerenciadorGrupos.test.tsx` (19, de tela) e `app/painelmmc/frequencia/PainelAbasFrequencia.test.tsx` (9, de tela)

Os grupos de oração da comunidade (Salve Maria, Gabaon...) deixaram de ser um texto no membro e viraram tabela, com coordenadores **por ano**. Não são os grupos internos do retiro (Nossa Senhora Rainha da Paz...), que serão seções do quadrante.

*Regras sem banco* (`lib/grupos-regras.ts`): o nome vale como o mesmo grupo **sem diferenciar acento, maiúscula nem espaços** ("São Gabriel" = "sao  gabriel"); o dia só pode ser um dia da semana; limites de tamanho; o ano de coordenação vai de 2000 a 2100; o ano atual é o de **Brasília** (perto da virada, o de UTC seria outro). Os 6 grupos da página Sobre não se repetem e incluem os nomes que a frequência já usava.

*Com banco* (`lib/grupos.ts`):
- **Criar** recusa nome repetido (mesmo com outro acento ou caixa) e dado inválido sem gravar nada; **três cliques ao mesmo tempo criam um grupo só**.
- **Editar** não aceita o nome de outro grupo, mas aceita mudar só as maiúsculas do próprio nome. Grupo excluído com a tela aberta volta com aviso, sem erro.
- **Desativar** mantém membros e coordenadores. **Excluir** apaga o grupo e as ligações, mas **não as pessoas nem as presenças**; excluir um *membro* também o tira das coordenações.
- **Coordenadores:** o mesmo membro pode coordenar em outro ano e em outro grupo; repetido no mesmo grupo e ano é recusado dizendo quem e quando; um grupo pode ter vários no mesmo ano; ano inválido, grupo ou membro inexistente não grava nada.
- **Listas da tela:** coordenadores só do ano pedido, em ordem alfabética; os anos oferecidos juntam os que têm coordenadores, o atual e o próximo.
- **Grupos da página Sobre:** cadastra os 6 e pode ser repetido sem duplicar; um grupo que já existe (mesmo com outro acento ou caixa) só é **completado** nos campos vazios, **sem sobrescrever** o que já estava preenchido, e os membros dele não são tocados.

*As ações* (`grupos/actions.ts`): sem login ou como **secretaria**, nenhuma das 7 funciona e nada muda no banco; coordenação e administrador fazem o ciclo todo. Um teste de código confere que **toda** ação do arquivo começa com `exigirGestao()` (uma ação nova sem trava quebra o teste).

*A tela de grupos:* mostra dia, horário, local, total de membros e coordenadores do ano; o seletor de coordenador não oferece quem já coordena; Excluir pergunta explicando o que some e o que fica, e lembra de Desativar; erros do servidor aparecem no cartão do grupo.

*A tela de frequência* usa os grupos da tabela: a chamada e o cadastro de membros oferecem **só os grupos ativos** (o valor enviado é o id); quem está em vários grupos aparece em todos; o relatório lista **todos** os grupos (o desativado ainda tem história) e o link da planilha leva `grupoId`. Na planilha (`route.test.ts`), os grupos de cada membro saem por nome, o filtro é por id e um grupo inexistente dá 404.

*A migration* `4_grupos` foi conferida à parte, num banco descartável, com dados antigos difíceis: grupos em minúscula, vírgula sem espaço, espaços nas pontas, item vazio ou repetido, membro sem grupo. Resultado: 5 grupos sem duplicar por caixa, cada membro ligado aos grupos certos, **nenhum membro nem presença perdido**, coluna antiga removida. O Prisma confirmou que as migrations produzem exatamente o schema (sem divergência).

*No navegador* (`e2e/painel.spec.ts`): a coordenação cadastra os 6 grupos pelo botão (repetir não duplica), cadastra um membro em dois grupos (sem marcar nenhum é recusado), o grupo passa a contar o membro, ela o escolhe como coordenador (fica gravado ao recarregar), outro ano começa sem coordenadores, edita o horário, desativa um grupo (some do cadastro de membros), baixa a planilha do grupo; e a **secretaria** não vê o item no menu nem abre a página.

### 22. Membros detalhados: `lib/membros-regras.test.ts` (11), `lib/membros.test.ts` (11, com banco) e `app/painelmmc/frequencia/EditarMembro.test.tsx` (7, de tela)

O membro ganhou telefone, e-mail, cidade, data de nascimento (de onde sai o aniversário), Instagram e o número do Cenáculo como **número**. Só o nome é obrigatório: os membros antigos não têm os demais dados.

*Regras sem banco:* telefone precisa de DDD e é guardado formatado; e-mail em minúsculas e com formato válido; nascimento é data real, de 1900 em diante e fora do futuro; Instagram aceita `@usuario`, `usuario` e o endereço do perfil (vira só o usuário); o Cenáculo é inteiro de 1 a 999; campo vazio vira nulo; todos os erros vêm juntos; o aniversário sai como dia/mês, sem depender do fuso.

*Com banco:* cadastrar grava tudo e liga os grupos; recusa dado inválido, falta de grupo, grupo inexistente ou desativado e nome repetido ou parecido (acento, caixa, espaços), **sem gravar nada**. Editar troca os dados e os grupos (sai um, entra outro, um continua); campo apagado vira vazio; **presenças e coordenações não se perdem** ao trocar de grupo; um grupo já desativado em que a pessoa estava é mantido, mas ela não entra em outro desativado; um membro antigo pode ficar sem grupo; mudar só a caixa do próprio nome é aceito, usar o nome de outra pessoa não; membro inexistente é recusado.

*A janela de edição:* abre com os dados atuais (vazios nos membros antigos), marca os grupos atuais e mostra o desativado em que a pessoa já está; Salvar envia dados e grupos e fecha; erro do servidor aparece no campo; falha de rede avisa sem fechar; Cancelar descarta o rascunho.

*A migration* `5_membros_detalhes` converte o texto antigo do Cenáculo ("83", "83º Cenáculo", "Fez o 82º") no número, e deixa vazio o que não tem número (conferido com esses casos).

*No navegador* (`e2e/painel.spec.ts`): a coordenação cadastra um membro com contato e aniversário (aparecem no cartão), a edição recusa e-mail inválido sem fechar, e ao salvar a cidade nova e o segundo grupo ficam gravados no banco.

### 23. Quadrantes: `lib/quadrantes-regras.test.ts` (12), `lib/quadrantes.test.ts` (16, com banco), `app/painelmmc/quadrantes/MontagemQuadrante.test.tsx` (21, de tela) e `lib/retencao.test.ts`

O quadrante é a lista de quem serve e de quem faz o retiro, em seções com faixa colorida. Um por evento (só Cenáculo e Cenaculão). Cursistas vêm das inscrições, equipes dos membros e serviçais de fora do movimento são digitados.

*Modelos e regras:* o Cenáculo nasce com as seções do quadrante oficial (Orientador; Equipe de Serviço; Equipe II – Equipe de Contato; Equipe III – Equipe de Intercessão; os 6 grupos de Nossa Senhora), tudo fixo: só a cor da faixa muda; o Cenaculão nasce com Orientador, Conselho Gestor, Assistentes e Serviçais, e os grupos se criam na hora. Colunas por tipo (Cenáculo: nome, telefone, cidade, e-mail, aniversário; Cenaculão: nome, telefone, aniversário, Cenáculo feito). Cor só em #rrggbb; nome de seção e função com limites; a pessoa de fora precisa só do nome.

*Com banco:* criar recusa evento inexistente, Kids e repetido (**dois cliques criam um quadrante só**); o membro pode servir em várias seções, mas não duas vezes na mesma; o inscrito precisa ser do **mesmo evento** e aparece uma vez só no quadrante; os dados exibidos vêm sempre do cadastro (editar o membro reflete no quadrante); o número do Cenáculo do inscrito sai da ficha ("Fez o 82º" → 82); membro e inscrito só mudam de função (dados se editam na ficha); remover da lista **não apaga o cadastro**; apagar o membro ou a inscrição tira a pessoa do quadrante; excluir o evento apaga o quadrante.

*Limpeza da LGPD* (`retencao.test.ts`): o quadrante de um evento com mais de 1 ano é apagado junto com as pessoas de fora que ele guardava; o de um evento recente fica.

*A tela de montagem:* mostra blocos, colunas do modelo, aniversário sem ano; seção do modelo sem Renomear/Excluir; troca de cor; excluir grupo pede confirmação; a função se edita no lugar; a busca de pessoa ignora acento e não oferece quem já está na seção; inscritos e pessoa de fora têm abas próprias (telefone com máscara); erros do servidor aparecem sem fechar o painel.

*Cadastro rápido de membro:* na aba Membro, "Não achou? Cadastrar novo membro" abre uma janela (dados e grupos); ao salvar, o membro já entra **selecionado** na lista de todas as seções. É só da gestão (admin e coordenação): a secretaria não vê o botão e a ação recusa (teste de código).

*Permissões:* os três cargos usam; um teste de código confere que **toda** ação de quadrantes começa com `exigirSessao()`. Sem login o painel responde "não encontrado".

*No navegador* (`e2e/painel.spec.ts`): a coordenação cadastra um membro dentro do quadrante e o escolhe; a **secretaria** cria o quadrante do Cenáculo (22 seções, com os grupos de Nossa Senhora fixos), põe um membro com função (cidade e aniversário vêm do cadastro), um cursista em um grupo (some da lista depois), uma pessoa de fora, renomeia um grupo, recarrega e tudo continua lá, e tirar da lista não apaga o membro.

### 24. Exportar o quadrante: `lib/quadrante-export.test.ts` (14), `app/api/painelmmc/quadrantes/[eventoId]/[formato]/route.test.ts` (5, com banco) e o e2e dos quadrantes

*Preparo:* colunas por modelo (Cenaculão: nome, telefone, aniversário, Cenáculo; Cenáculo: nome, telefone, cidade, e-mail, aniversário); nome em maiúsculas; aniversário dia/mês ("20/mai"); campo sem dado fica vazio; faixa em maiúsculas e grupo do retiro com "Grupo:" na frente (sem repetir se o nome já começa com Grupo); seções do mesmo bloco sob um título; página de grupos com "A combinar"/"A definir" quando falta dado; nome de arquivo sem acento; texto escuro sobre faixa clara (amarelo).

*PDF:* arquivo válido, A4, com título; a página "Grupos – ANO" só entra se pedida; lista longa continua nas páginas seguintes (com a faixa repetida como "continuação"); letras que a fonte padrão não tem (emoji, outros alfabetos) e nomes enormes não derrubam a geração; logo inválido não derruba; quadrante vazio sai.

*Excel:* aba do quadrante com as faixas na cor de cada seção e aba "Grupos ANO"; texto vindo do cadastro nunca vira fórmula.

*A rota:* sem login 401; **admin, coordenação e secretaria** baixam; PDF baixa por padrão e abre no navegador com `?ver=1`; `?grupos=0` tira a página/aba de grupos; os coordenadores são os do **ano do evento**; evento sem quadrante, inexistente ou formato desconhecido dão 404. Nos testes de aparência, o PDF foi desenhado e conferido página por página contra as fotos do quadrante impresso.

*Quadrante novo e coordenadores* (`lib/quadrantes.test.ts`): **qualquer** seção com o nome de um grupo pós-cenáculo (as do modelo e as criadas na hora, ex.: Gabaon, sem diferenciar acento ou caixa) nasce com os coordenadores do ano do evento; mudar a coordenação depois **não** altera o quadrante existente, mas o próximo já nasce com a nova.

*No navegador:* os botões Ver PDF / Baixar PDF / Baixar Excel levam a arquivos de verdade, e desmarcar "Incluir a página Grupos" muda o link.

### 25. Página Sobre lendo os grupos do banco: `lib/grupos-publico.test.ts` (10, 2 com banco), `app/sobre/GruposPosCenaculo.test.tsx` (4, de tela), `lib/grupos-regras.test.ts` e `GerenciadorGrupos.test.tsx`

O grupo ganhou **descrição**, **restrito para Cenantes** e **imagem** do cartão. A tela Grupos edita a descrição e o aviso; os 6 grupos de fábrica já trazem os textos da página.

*Regras:* a descrição vai até 200 caracteres e vazia vira nula; `restrito` só vale se vier exatamente `true`; os 6 grupos de fábrica têm descrição e arte e só Salve Maria e Marta e Maria são restritos. A tela envia descrição e restrito junto.

*Dados da página:* coordenação pelo **primeiro nome** (o sobrenome do membro não vai para a página pública) **com o contato do cadastro**: telefone (para ligar), link do **WhatsApp** (só quando o telefone vale, com o 55 do Brasil) e e-mail, em ordem alfabética; quem não tem contato aparece só com o nome; a ordem dos cartões é a de sempre (os de fábrica primeiro, mesmo com outro acento ou caixa; os demais por nome); com o banco sem nenhum grupo, aparecem os 6 de fábrica (sem coordenação); com grupos, aparecem só os do banco. Com banco: só **grupos ativos**, coordenação do **ano atual**, e mudar o horário ou desativar o grupo muda o que a página mostra na hora (uma fonte só).

*A tela pública:* abre no primeiro grupo com descrição, aviso, dia e horário, local, coordenação e arte; cada coordenador mostra telefone, "Chamar no WhatsApp" (abre em outra aba) e e-mail, só o que existe; ao trocar de aba o que falta no cadastro some ou vira "A combinar" (nunca "undefined" nem "null"); sem grupos não desenha nada.

*No navegador:* depois de a coordenação editar o horário do Salve Maria e desativar o Gabaon, a página `/sobre` mostra o horário novo, o aviso de restrito e a coordenação pelo primeiro nome **com telefone e WhatsApp**, e a aba do Gabaon some.

## Dados de exemplo (`npm run seed:exemplo`)

Popula o **banco local** (recusa qualquer banco que não seja localhost) para testar os quadrantes como se fossem reais. Separa quem é quem, como no sistema: **membros** são a equipe da comunidade (Conselho Gestor, assistentes, coordenadores, monitores) e **inscritos** são os cursistas, que vêm das inscrições do evento. Cria: os 6 grupos da página Sobre (completa dia/horário/local vazios) e os coordenadores de cada um no ano atual; o evento "Cenaculão (exemplo)" com os inscritos e o quadrante montado como o impresso; e o "Cenáculo (exemplo)", com cursistas de mentira e o quadrante já preenchido (padre, equipes, monitores dos grupos e cursistas nos 6 grupos de Nossa Senhora; Salve Maria e Marta e Maria já com os coordenadores). Pode rodar de novo sem duplicar nada; `npm run seed:exemplo -- --refazer` apaga e recria só os dois quadrantes de exemplo. Reconhece quem você já cadastrou pelo primeiro e último nome. Os dados pessoais ficam em `prisma/seed-dados/*.local.json`, que está no `.gitignore` (não vão para o repositório); os e-mails de exemplo usam o domínio `.teste`.

### Privacidade e consentimento (`lib/privacidade.test.ts`, `lib/inscricao.test.ts`, `app/api/inscricao/route.test.ts`, `app/inscricao/formularios.test.tsx`)

- Os textos de consentimento (adulto e Kids) trazem o e-mail de contato e o prazo de guarda que vêm das mesmas constantes da página `/privacidade`, e dizem que a informação de saúde só serve para o cuidado no evento.
- O adulto só se inscreve **marcando o consentimento** (há dado de saúde no formulário): o servidor recusa `false`, ausente, `"true"`, `1` e `"on"` e não grava nada.
- A **data do aceite é marcada pelo servidor**: uma data enviada pelo navegador é ignorada.
- O formulário não envia sem a caixinha marcada, avisa ao lado dela e mantém o que a pessoa digitou; marcada, o aceite vai junto com a inscrição.

Conferidos por quebra proposital: o servidor não exigir o consentimento, não gravar a data do aceite e o formulário não conferir a caixinha; cada um derruba pelo menos um teste.

### Limpeza por prazo de guarda (`lib/retencao.test.ts`)

Contra o banco de testes, com um "agora" fixo (os testes não envelhecem) e dados criados e apagados pelo próprio teste.

- O limite é 12 meses antes de agora, e o evento termina no início mais a duração em dias.
- Um evento já vencido tem as inscrições (adultos e Kids), as notas e a lista de espera antiga apagadas; o evento em si fica.
- Conta o **fim** do evento, não o início: um evento de 3 dias que terminou depois do limite não vence.
- O que ainda está no prazo não é tocado; só olhar (`levantarVencidos`) não apaga nada.

Conferidos por quebra proposital: contar o início em vez do fim, apagar Kids sem filtro, a lista de espera nunca vencer e o prazo errado (6 meses); cada um derruba pelo menos um teste. O script (`npm run lgpd:limpar`) foi conferido à mão num banco temporário: sem `--apagar` não apaga, respondendo "nao" não apaga, respondendo "sim" apaga só o vencido.

### Backup e restauração (`lib/backup.test.ts`)

Rodam contra um banco falso em memória. A ida e volta com banco de verdade foi conferida à mão num banco temporário (ver `docs/BACKUP.md`).

- A ordem das tabelas põe cada "pai" antes das "filhas" (senão a restauração quebra por chave estrangeira); recusa dependência circular.
- O backup inclui todas as tabelas do schema (uma tabela nova entra sozinha) e deixa de fora só os contadores de limite.
- As datas vão para o arquivo como texto e voltam como data.
- Restaurar num banco que já tem dados é **recusado** e não altera nada.
- Arquivo inválido ou com tabela desconhecida é recusado.
- Se a restauração falhar no meio, nada fica pela metade.

Conferidos por quebra proposital: ignorar "banco não vazio", ignorar a ordem e não converter datas, e cada um derruba pelo menos um teste.

## Testes de ponta a ponta (Playwright)

Um navegador de verdade (Chromium) abre o site e faz o que uma pessoa faz, do começo ao fim. Pegam o tipo de erro que os outros testes não pegam:
peças que funcionam sozinhas mas não juntas (como o bug do campo escondido do formulário, que descartava inscrições reais em silêncio).

**Como rodar:** `npm run test:e2e` (na primeira vez, `npx playwright install chromium`). Leva cerca de 1 a 2 minutos: compila o site, sobe um
servidor próprio na porta 3100 e roda os 24 cenários, um de cada vez. O relatório (com capturas de tela dos que falharem) fica em `playwright-report/`
(`npx playwright show-report`).

**Onde rodam:** num banco só deles, `cenaculodb_e2e_test`, no mesmo servidor do banco de testes. O comando cria o banco sozinho, aplica as migrations e
cada arquivo de teste começa esvaziando e recriando o cenário (um Cenáculo aberto, um Kids aberto, a conta de administrador). **Não toca no seu banco local**
nem no do Supabase. Pode deixar o `npm run dev` aberto: o Next separa as pastas do dev e do build.

**Os cenários** (pasta `e2e/`):

- *Público* (`publico.spec.ts`): com dois retiros abertos a pessoa escolhe qual; adulto sem o consentimento não envia e, com ele, a inscrição é gravada com e-mail
  normalizado e data do aceite; o link da política abre a página de privacidade; robô que preenche o campo escondido recebe "sucesso" mas nada é gravado; Kids com
  o termo do responsável; sem retiro aberto aparece a lista de espera e o cadastro é gravado.
- *Painel* (`painel.spec.ts`): sem login o painel e a planilha parecem não existir (404); senha errada mostra a mensagem genérica; o administrador entra e vê a inscrição
  com o evento; já logado, o endereço do login leva ao painel; a busca acha por e-mail; a planilha baixa como arquivo do Excel; "Sair do Sistema" fecha o painel; o admin gera
  um convite, a pessoa cria a conta, a coordenação não vê "Usuários" e o link não vale uma segunda vez.

- *Celular* (`celular.spec.ts`, tela de 390 px como um iPhone): o menu do site e o do painel são listas suspensas que abrem, levam à página e fecham; no painel, os inscritos viram cartões (sem colunas); nenhuma página, pública ou do painel, fica mais larga que a tela (sem rolagem para o lado).
- *Segurança* (`seguranca.spec.ts`): todas as páginas trazem os cabeçalhos de segurança (CSP, nosniff, anti-embutir, referrer); o painel continua fora dos buscadores; nenhuma página pública nem do painel (inclusive onde o Cloudinary carrega) gera violação da política de conteúdo; a hidratação do Next funciona (a máscara de telefone só existe se o JavaScript rodou); outra página não consegue embutir o site.

**Conferidos por quebra proposital:** tirar o redirecionamento do login, fazer o honeypot nunca barrar, tirar o `'unsafe-inline'` dos scripts da CSP e tirar o Cloudinary da CSP; cada um derruba o cenário correspondente.

**No GitHub:** o `ci.yml` tem um segundo trabalho (`e2e`) que baixa o Chromium e roda os mesmos cenários; se falhar, o relatório fica para baixar na aba Actions.

**Cuidados ao escrever um cenário novo:** o formulário só aceita envios com mais de 1 segundo (honeypot), então o teste espera um instante antes de enviar;
os limites de tentativas são por IP, então não repita o mesmo envio muitas vezes no mesmo arquivo (a lista é zerada a cada arquivo, junto com o resto do cenário).

## O banco de testes

Os testes de banco **não usam o seu banco de desenvolvimento** nem o de produção. Usam um banco separado, `cenaculodb_test`,
no mesmo Postgres do Docker.

**Criar uma vez** (com o Docker rodando):

```bash
docker exec mmcenaculo_postgres psql -U admin -d postgres -c "CREATE DATABASE cenaculodb_test;"
```

Depois aplicar o schema nele (ajuste usuário e senha se os seus forem diferentes):

```bash
DATABASE_URL="postgresql://painelmmc:adminpassword@localhost:5432/cenaculodb_test" npx prisma migrate deploy
```

(No PowerShell: `$env:DATABASE_URL="..."; npx prisma migrate deploy`.)

**Ligar nos testes:** no `.env`, adicionar

```
DATABASE_URL_TESTE="postgresql://painelmmc:adminpassword@localhost:5432/cenaculodb_test"
```

Se uma migration nova for criada, rode o `migrate deploy` de novo também no banco de testes.

**Proteções:**

- Se `DATABASE_URL_TESTE` não existir, os testes de banco são **pulados** (o `npm test` continua passando).
- Se o nome do banco **não terminar em `_test`**, o teste se recusa a rodar. Isso impede de apontar, sem querer, para o banco real.
- Cada teste cria os próprios dados e apaga tudo no final. O banco de testes fica vazio entre as execuções.

## Como os testes de banco funcionam (por dentro)

Todos os testes com banco seguem o mesmo roteiro:

1. Apontam o Prisma para o banco de testes (a variável `DATABASE_URL_TESTE`).
2. Criam os dados de que precisam: eventos, um usuário, inscrições. Cada execução usa nomes e e-mails únicos.
3. Chamam o código de verdade, sem servidor:
   - **Notas:** a ação `adicionarNota`. A parte do Next.js que só existe no servidor (a leitura da sessão e o `revalidatePath`)
     é trocada por versões simples ("mocks").
   - **Inscrição:** a função `POST` da rota, com um `Request` montado no teste.
4. Consultam o banco para ver se o resultado é o esperado (o que foi gravado, e o que **não** foi).
5. Apagam tudo no final. Apagar o evento leva junto as inscrições (cascata).

## Verificação automática no GitHub (CI)

O arquivo `.github/workflows/ci.yml` roda a cada push na `main` e a cada Pull Request, numa máquina do GitHub:
sobe um Postgres temporário, instala as dependências, gera o client do Prisma, aplica as migrations (`prisma migrate deploy`), confere que o schema não tem mudança sem migration e
roda o lint, o `npm test` e o build. O resultado aparece na aba **Actions** do repositório.

Como o CI tem o próprio banco (`DATABASE_URL_TESTE` já vem configurada no arquivo, apontando para um banco `..._test`),
**todos os 298 testes rodam lá**, inclusive os de notas. Os valores de banco e de `SESSION_SECRET` no `ci.yml` são falsos,
só para o build e os testes funcionarem; nenhum segredo real é usado.

## Como adicionar um teste novo

1. Crie um arquivo `nome.test.ts` ao lado do código.
2. Escreva casos com `describe` (o grupo), `it` (cada regra, em português) e `expect` (o que se espera).
3. Rode `npm test`.

## Glossário

- **Teste automático:** código que confere se outro código se comporta como esperado.
- **Mock:** versão falsa e simples de algo que não dá para usar no teste (por exemplo, a sessão de login).
- **Chave estrangeira:** regra do banco que obriga um registro a apontar para outro que existe (uma nota precisa ter um autor válido).
- **Fuso horário (TZ):** o relógio do servidor. A Vercel usa UTC; Pelotas é UTC-3.
- **CI:** verificação automática que o GitHub roda a cada envio de código.
- **Lint:** programa que lê o código e avisa de erros e maus hábitos sem executá-lo.
