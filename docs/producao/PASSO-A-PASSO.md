# Colocar os quadrantes e o resto no ar (produção)

Ordem **obrigatória**: **1) backup → 2) banco → 3) site**. O build da Vercel não mexe no banco; se o site novo subir antes do banco, as telas novas dão erro.

## 1. Backup (você faz; leva 1 minuto)

No PowerShell, na pasta do projeto:

```powershell
npm run backup:producao
```

**Na primeira vez** o comando avisa que falta o arquivo `.env.producao`. Crie-o uma vez só (veja **"Backup da produção em um comando"** em `docs/BACKUP.md`): é um arquivo com uma linha, `DATABASE_URL="..."`, com a URL do Supabase (Connect). Não use `vercel env pull`: a Vercel esconde a URL do banco (vem `[SENSITIVE]`). Depois disso, o backup é sempre só esse comando. Nunca cole a URL do banco em chat.

Confira que apareceu a contagem de linhas por tabela e que existe o arquivo `backups/backup-AAAA-MM-DD-HHMM.json`. Copie esse arquivo para um segundo lugar seguro.

## 2. Banco (você faz; segundos)

1. No Supabase, abra **SQL Editor** → New query.
2. Abra o arquivo `docs/producao/migrations-2-a-7.sql` deste projeto, copie **tudo** e cole no editor.
3. Clique em **Run**. O arquivo é "tudo ou nada" (`BEGIN`/`COMMIT`): se algo falhar, o banco continua como estava. **Rode uma vez só.**
4. Em **Table Editor**, confira que existem as tabelas `Grupo`, `MembroGrupo`, `CoordenadorGrupo`, `Quadrante`, `QuadranteSecao` e `QuadranteLinha`.

> Esse SQL foi testado numa cópia de produção (banco só com as migrations 0 e 1 e dados antigos): membros com grupos em texto viraram ligações corretas, o "Cenáculo feito" em texto virou número, e presenças e inscrições ficaram intactas.
> Não rode `prisma migrate deploy` em produção depois disso: o histórico de migrations do Prisma não registra o que foi aplicado à mão.

**Atenção:** entre o passo 2 e o fim do deploy (1 a 3 minutos), a tela **Frequência** do site antigo pode dar erro, porque o SQL troca a forma de guardar o grupo e o número do Cenáculo dos membros. Inscrições, calendário e o resto do site público não são afetados. Faça num horário tranquilo.

## 3. Site (eu faço, quando você avisar que o passo 2 terminou)

Junto o código na `main` e envio (`git merge --ff-only feat/quadrantes` e `git push origin main`); a Vercel faz o deploy sozinha.

## 4. Depois do deploy (você faz, no painel do site)

1. **Grupos** → clique em **"Cadastrar os grupos da página Sobre"** (cria os 6 grupos com dia, horário, local, descrição e imagem). Sem isso, a página Sobre mostra os 6 de fábrica, sem coordenadores.
2. **Grupos** → escolha o ano e defina os **coordenadores** de cada grupo. O telefone e o e-mail deles ficam **públicos** na página Sobre: avise cada coordenador antes.
3. **Frequência → Gerenciar Membros**: confira se os membros mantiveram os grupos de antes e complete os dados (telefone, e-mail, cidade, aniversário).
4. **Quadrantes**: crie o quadrante do próximo Cenáculo (os grupos de Nossa Senhora e as equipes já vêm; Salve Maria e Marta e Maria vêm com os coordenadores do ano).
5. Abra a página **Sobre** e o **Calendário** como visitante para conferir.

## Se algo der errado

- Antes do passo 2 não há o que desfazer.
- Depois do passo 2: o banco só volta atrás restaurando o backup num banco **vazio** (ver `docs/BACKUP.md`). Por isso o passo 1 é obrigatório.
- O seeder de exemplo (`npm run seed:exemplo`) **recusa qualquer banco que não seja local**: não use em produção.
