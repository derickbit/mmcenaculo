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
- `ADMIN`: gere contas. `SECRETARIA` (novo): edita fichas e monta quadrantes. `COORDENACAO`: como hoje.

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
| 2 | **Papel SECRETARIA** (permissões por papel) | não | ⬜ |
| 3 | **Editar fichas** (adulto e Kids) no painel | não | ⬜ |
| 4 | **Grupos pós-cenáculo** com coordenadores por ano; `Membro.grupo` vira relação (migrar valores atuais) | sim | ⬜ |
| 5 | **Membros detalhados**: telefone, e-mail, cidade, nascimento (aniversário), instagram, nº do Cenáculo feito como número; editar na tela de frequência | sim | ⬜ |
| 6 | **Sistema de quadrantes**: modelos Cenáculo e Cenaculão, montagem por seção, puxar inscritos e membros, linhas manuais | sim | ⬜ |
| 7 | **Exportar o quadrante**: PDF com faixas coloridas e Excel formatado | não | ⬜ |

Ordem por dependência: 4 e 5 alimentam o 6; o 7 fecha o 6. O 2 vem antes do 3 porque as fichas só podem ser editadas por SECRETARIA e ADMIN.

## Pontos para decidir quando chegar a hora
- Passo 2: o que exatamente a COORDENACAO continua vendo e fazendo (hoje vê tudo).
- Passo 5: como migrar o texto livre de `cenaculoFeito` ("83º Cenáculo") para número.
- Passo 6: tela de montagem (escolher pessoa de uma lista com busca) e se o quadrante é salvo como rascunho até ser "fechado" para o evento.
