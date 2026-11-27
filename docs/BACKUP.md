# Backup e restauração do banco

O plano grátis do Supabase **não faz backup automático** (a aba Database → Backups pede o plano Pro). Por isso o projeto tem um
backup manual: um comando que copia **todas as tabelas** para um arquivo, e outro que devolve esse arquivo para um banco vazio.

## Fazer um backup

No terminal, na pasta do projeto:

```powershell
npm run backup
```

- Salva `backups/backup-AAAA-MM-DD-HHMM.json` e mostra quantas linhas há em cada tabela.
- **Só lê o banco**: não altera nada. Pode rodar quando quiser.
- Usa o banco do `.env` (o de desenvolvimento). Para fazer backup da **produção**, aponte o terminal para ela só naquela janela:

```powershell
$env:DATABASE_URL = "COLE_AQUI_A_URL_DO_SUPABASE"
npm run backup
Remove-Item Env:DATABASE_URL
```

(A URL está no Supabase em **Connect**; a senha é a do banco, a mesma do `DATABASE_URL` da Vercel. Nunca cole a URL em chat, e-mail ou arquivo do projeto.)

**Quando fazer:** antes de qualquer mudança no banco de produção, antes de cada evento e, depois dele, quando as inscrições fecharem.

## Backup da produção em um comando

Configure **uma vez só**; depois é sempre:

```powershell
npm run backup:producao
```

Esse comando lê a URL do banco de produção de um arquivo chamado `.env.producao`, que fica **só no seu computador** (o `.gitignore` já bloqueia qualquer `.env*`, então ele nunca vai para o GitHub). Se o arquivo não existir, o comando **para** em vez de usar o banco de desenvolvimento, para você nunca achar que fez backup da produção sem ter feito. Ele só serve para **salvar** (restaurar continua sendo um passo consciente, ver abaixo).

**Criar o `.env.producao` (uma vez só).** Crie o arquivo `.env.producao` na pasta do projeto (no VS Code: clique com o botão direito na lista de arquivos → New File) com **uma única linha**:

```
DATABASE_URL="COLE_AQUI_A_URL_DO_SUPABASE"
```

A URL está no Supabase, em **Connect** (a que começa com `postgresql://`); onde aparecer `[YOUR-PASSWORD]`, troque pela senha do banco. Salve o arquivo.

> **Não adianta usar `vercel env pull` para isso.** A Vercel esconde as variáveis marcadas como secretas (a `DATABASE_URL` é uma): o arquivo vem com `[SENSITIVE]` no lugar do valor, e o backup não tem como funcionar. Se você já rodou o `env pull` e o arquivo `.env.producao` existe, é só abri-lo, apagar tudo e deixar apenas a linha acima (ele traz também um token da Vercel que não é necessário aqui).

Se um dia você trocar a senha do banco, atualize essa linha.

O comando mostra `Banco de dados (PRODUÇÃO): ...` com o endereço (sem a senha) antes de salvar, para você conferir.

## Guardar o arquivo

O arquivo tem **dados pessoais (inclusive de crianças) e os hashes das senhas**. A pasta `backups/` não vai para o Git (está no `.gitignore`).

- Guarde em lugar seguro (um pendrive ou uma pasta sua protegida) e apague os antigos que não precisa mais.
- Não envie por e-mail, WhatsApp ou chat.
- Um backup que só existe no mesmo computador do projeto não protege de perder o computador: copie para um segundo lugar.

## Restaurar

A restauração **só funciona num banco vazio**: se qualquer tabela já tiver dados, o comando recusa e não mexe em nada. É de propósito,
para nunca misturar nem apagar dados por engano.

1. Crie o banco novo e vazio com as tabelas (por exemplo, um projeto novo no Supabase ou um banco local) e aplique as migrations:

```powershell
$env:DATABASE_URL = "URL_DO_BANCO_NOVO"
npx prisma migrate deploy
```

2. Restaure o arquivo:

```powershell
npm run backup:restaurar -- backups/backup-2026-10-22-2106.json
```

O comando mostra o banco de destino e pede para você digitar `sim`. A restauração é feita numa transação: ou volta tudo, ou não volta nada.

3. Aponte o site para o banco novo (variável `DATABASE_URL` na Vercel) e faça um novo deploy.

## Antes de mudar a estrutura do banco

Toda vez que uma migration **converter ou apagar dados** (não só criar tabela), faça um backup da produção **antes** de aplicá-la. Foi o caso da migration `4_grupos`: ela transforma o texto de grupos de cada membro ("Salve Maria, Gabaon") em ligações com a tabela de grupos e **remove a coluna antiga** `Membro.grupo`. Ela foi conferida num banco descartável com dados difíceis (espaços, maiúsculas, vírgula sem espaço, itens vazios, membro sem grupo) e não perdeu nenhum membro nem presença, mas o backup é o seguro:

```powershell
npm run backup
```

As tabelas novas (grupos, membros por grupo e coordenadores) entram no backup sozinhas, porque a lista de tabelas vem do próprio schema. Por isso a migration **não cadastra grupos de fábrica**: a restauração exige um banco vazio, e grupos criados pela migration quebrariam isso. Os grupos da página Sobre entram pelo botão da tela **Grupos**.

## O que fica de fora

- Os contadores de limite de tentativas (login, inscrição). São passageiros e se recriam sozinhos.
- As **fotos da galeria** em si ficam no Cloudinary, não no banco; o backup guarda só os endereços delas.
- As sessões de login: depois de restaurar, quem estava logado entra de novo.

## Como foi testado

- Backup do banco local (3 eventos, 5 inscrições, 25 presenças etc.) restaurado num banco temporário vazio: o backup do banco restaurado ficou **idêntico** ao original.
- Restaurar uma segunda vez no mesmo banco foi **recusado**, sem alterar nada.
- Testes automáticos em `lib/backup.test.ts` (ordem das tabelas, datas, recusa de banco com dados, restauração sem deixar nada pela metade).

## Backup de um banco mais antigo que o código

O backup lê as tabelas que **existem de fato no banco** (com SQL direto), e não as do schema do código. Por isso ele funciona também antes de aplicar uma migration nova (por exemplo, a produção ainda sem as tabelas e colunas novas): um backup desse tipo traz as colunas antigas e não inventa as novas. Isso é testado com um banco temporário só com as migrations 0 e 1 (`lib/backup-banco-antigo.test.ts`).

**Restaurar** continua só para banco vazio e **na versão do código**: um backup tirado **antes** de uma migration serve como cópia de segurança dos dados; para devolvê-lo, o banco de destino precisa estar na mesma versão em que o backup foi tirado.
