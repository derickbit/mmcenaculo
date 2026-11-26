# Cronograma: quadrantes, fichas e contador

Cada passo só começa com a permissão do Derick. Marcação: ⬜ a fazer · 🟨 em andamento · ✅ feito.

## Decisões já combinadas

**Contador**
- Meta padrão de **50 inscritos** por curso, **editável no painel** (não pelo público).
- Aparece para o **público** (calendário e inscrição) e no **painel**.
- Ao bater a meta só **sinaliza de forma positiva**; as inscrições **continuam abertas**.
- Kids conta crianças (`InscricaoKids`); os demais contam `Inscricao`.
- No calendário só aparece em eventos ABERTO ou FECHADO (nos concluídos os dados somem 1 ano depois, por LGPD).

**Papéis**
- `ADMIN`: tudo. `COORDENACAO`: tudo, menos criar e editar usuários. `SECRETARIA`: só ver e editar fichas (adulto e Kids), ver a lista de espera e usar os quadrantes.
- A secretaria também baixa as planilhas de inscritos, mas **não** exclui fichas, **não** escreve notas internas (só lê) e **não** acessa eventos, galeria nem frequência.
- Os três cargos usam os quadrantes.

| | Admin | Coordenação | Secretaria |
|---|:-:|:-:|:-:|
| Ver e editar fichas (adulto e Kids) e baixar as planilhas de inscritos | ✓ | ✓ | ✓ |
| Ver a lista de espera | ✓ | ✓ | ✓ |
| Quadrantes | ✓ | ✓ | ✓ |
| Excluir ficha, escrever notas internas, excluir da lista de espera | ✓ | ✓ | |
| Eventos, galeria, frequência e grupos (e a planilha de frequência) | ✓ | ✓ | |
| Criar e editar usuários (convites, cargos, senhas) | ✓ | | |

**Quadrante: de onde vêm as pessoas**
- **Cursistas** (quem faz o retiro) vêm das **inscrições** do evento (`Inscricao`). O Cenaculão tem inscrições próprias; o "Cenáculo" da coluna vem de `jaFezCenaculo`.
- **Equipes** vêm só de **membros** (`Membro`): só entra na equipe quem já é da comunidade e tem presença cadastrada. Contato e aniversário saem da ficha do membro.
- **Serviçais do Cenaculão** são gente de fora do movimento: linhas **digitadas à mão**.

**Quadrante: estrutura**
- Dois tipos de grupo, que **não se misturam**:
  - **Grupos pós-cenáculo** (São Gabriel, Gabaon, Salve Maria, Marta e Maria...): tabela própria, com dia, local e **coordenadores por ano**. Alimentam o `Membro.grupo` e a página de grupos do quadrante.
  - **Grupos do retiro** (Nossa Senhora Rainha da Paz, Luz do Céu, Arcanjo...): são **seções do quadrante**, com nome, cor, monitor e participantes.
- O quadrante é genérico: `Quadrante` (evento, tipo, colunas) → `QuadranteSecao` (nome, cor, ordem, tipo EQUIPE/GRUPO/SERVICAIS) → `QuadranteLinha` (aponta para `Membro`, `Inscricao` ou campos digitados; pode ter função, como monitor ou coordenador).
- **Modelo por tipo de evento** cria as seções iniciais:
  - **Cenáculo:** seções e nomes **fixos** (Orientador Espiritual; Equipe de Serviço: Coordenação, Cozinheira, Externo, Espirituais, Serviçais; Equipe II – Contato: Coordenação, Sineteira, Bem Estares, Marta e Maria, Salve Maria, Secretaria, Tesouraria, Monitores; Equipe III – Intercessão: Coordenação, Intercessores; Grupos 1 a 6 com os nomes de Nossa Senhora). Colunas: nome, telefone, cidade, e-mail, aniversário.
  - **Cenaculão:** Orientador Espiritual, Conselho Gestor, Assistentes, Serviçais, e **grupos criados na hora** (nome e cor digitados). Colunas: nome, telefone, aniversário, Cenáculo feito.
- Saída: **PDF** com as faixas coloridas (principal) e **Excel** formatado (extra).

## Passos

| # | Passo | Banco | Estado |
|---|---|---|---|
| 1 | **Contador de inscrições X/50** + editor de meta no painel | `Evento.metaInscritos` | 🟨 feito e testado (335 testes passam; páginas públicas conferidas); falta conferir o painel logado no navegador |
| 2 | **Papel SECRETARIA** (permissões por papel) | `Convite.papel` | ✅ feito e testado (corrigido: secretaria é o cargo mais restrito) |
| 3 | **Editar fichas** (adulto e Kids) no painel | não | 🟨 feito e testado (429 testes + 25 e2e); falta você testar no navegador |
| 4 | **Grupos pós-cenáculo** com coordenadores por ano; `Membro.grupo` vira relação (migrar valores atuais) | `Grupo`, `MembroGrupo`, `CoordenadorGrupo` | 🟨 feito e testado (501 testes + 26 e2e); falta você testar no navegador |
| 5 | **Membros detalhados**: telefone, e-mail, cidade, nascimento (aniversário), instagram, nº do Cenáculo feito como número; editar na tela de frequência (dados e grupos) | colunas novas em `Membro`; `cenaculoFeito` vira número | 🟨 feito e testado (530 testes + 27 e2e); falta você testar no navegador |
| 6 | **Sistema de quadrantes**: modelos Cenáculo e Cenaculão, montagem por seção, puxar inscritos e membros, linhas manuais | `Quadrante`, `QuadranteSecao`, `QuadranteLinha` | 🟨 feito e testado (583 testes + 29 e2e); falta você testar no navegador |
| 7 | **Exportar o quadrante**: PDF com faixas coloridas e Excel formatado | não | ⬜ |

Ordem por dependência: 4 e 5 alimentam o 6; o 7 fecha o 6. O 2 vem antes do 3 e do 6 porque a secretaria é o cargo que só enxerga fichas e quadrantes.

## Pontos para decidir quando chegar a hora
- Passo 4 (já no ar, para você olhar): a página pública `/sobre` tem dia, horário, local e coordenadores dos grupos **escritos à mão** (cartões). Esses 6 grupos agora são a base do botão da tela Grupos (o PDF 2025 era só exemplo). Falta decidir se a `/sobre` passa a ler a tabela, para existir uma fonte só.
- Passo 4: o botão "Cadastrar os grupos da página Sobre" usa os 6 grupos dos cartões da página /sobre (o PDF 2025 era só exemplo). Os coordenadores de cada grupo ainda não foram cadastrados: dependem de os membros existirem; cadastre na tela Grupos.
- Passo 4: ideia para depois, se ajudar na virada do ano: botão "copiar a coordenação do ano anterior" como ponto de partida.
- Passo 5 (resolvido): a migration `5_membros_detalhes` converte o texto antigo de `cenaculoFeito` no primeiro número de até 3 dígitos que ele tiver ("83º Cenáculo" → 83); sem número, fica vazio. Antes de aplicar em produção, rode `npm run backup`.
- Passo 5: só o nome é obrigatório; os membros antigos ficam sem os dados novos até alguém editar. A planilha de frequência traz também telefone, e-mail, cidade, data de nascimento e Instagram.
- Passo 6: os 6 grupos do retiro do Cenáculo nascem como "Grupo 1" a "Grupo 6" (renomeáveis) porque os nomes de Nossa Senhora não estavam registrados. **Quais são os 6 nomes?** Dá para já nascerem com eles.
- Passo 6: o quadrante é sempre editável (não há "fechar"). A linha de uma pessoa de fora só se edita removendo e adicionando de novo na tela (o servidor já aceita editar).
- Passo 6: o quadrante some junto com o evento e pelo `lgpd:limpar` 1 ano depois do fim do evento (guarda dados de gente de fora).
- Passo 7 (a seguir): a página "GRUPOS – 2025" do PDF usa os coordenadores por ano (tabela do passo 4); a exportação decide se entra.
