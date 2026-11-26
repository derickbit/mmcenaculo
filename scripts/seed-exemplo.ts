// Script de terminal: popula o banco LOCAL com dados de exemplo para testar os quadrantes como se fossem reais.
//
//   npm run seed:exemplo                       popula (pode rodar de novo: não duplica nada nem altera o que já existe)
//   npm run seed:exemplo -- --refazer          apaga e recria SÓ os dois quadrantes de exemplo (e mais nada)
//
// Quem é quem (igual ao sistema de verdade):
//   - MEMBROS são a equipe, gente da comunidade: Conselho Gestor, assistentes, coordenadores dos grupos, monitores.
//   - INSCRITOS são os cursistas, quem se inscreveu para fazer o retiro. As pessoas dos grupos do quadrante vêm das inscrições.
//
// O que ele cria:
//   - os 6 grupos da página Sobre (completa dia, horário e local vazios) e os coordenadores de cada um no ano atual;
//   - "Cenaculão (exemplo)": inscritos e quadrante montados como o impresso (padre, conselho gestor, assistentes, serviçais e 8 grupos);
//   - "Cenáculo (exemplo)": inscritos de mentira e quadrante já preenchido (padre, equipes, monitores e cursistas nos grupos);
//     as seções Salve Maria e Marta e Maria já vêm com os coordenadores dos grupos.
//
// SEGURANÇA: só roda em banco da sua máquina (localhost). Os dados pessoais ficam em prisma/seed-dados/*.local.json, que está no
// .gitignore: nunca vão para o repositório. Sem esse arquivo, o script avisa e não faz nada.

import { readFileSync } from "node:fs";
import { chaveDoNome, anoAtualNoBrasil, GRUPOS_INICIAIS } from "../lib/grupos-regras";
import { mascararTelefone } from "../lib/telefone";
import { GRUPOS_DO_RETIRO, modeloDoTipo } from "../lib/quadrantes-regras";

type Pessoa = { nome: string; telefone: string | null; aniversario: string; cenaculo: number | null };
type Dados = {
  orientador: Pessoa;
  conselhoGestor: Pessoa[];
  assistentes: Pessoa[];
  servicais: string[];
  grupos: { nome: string; cor: string; pessoas: Pessoa[] }[];
  coordenadoresPosCenaculo: Record<string, string[]>;
  cenaculoExemplo: { membrosExtras: Pessoa[]; equipes: Record<string, string[]>; monitores: Record<string, string[]> };
};

// A foto só traz dia/mês; o ano de nascimento é um valor de mentira (1900), usado só para o aniversário aparecer.
const nascimento = (diaMes: string) => {
  const [dia, mes] = diaMes.split("/").map(Number);
  return new Date(Date.UTC(1900, mes - 1, dia));
};

// "Daiane de C. Madruga" e "Daiane de Carvalho Madruga" são a mesma pessoa: compara pelo primeiro e pelo último nome (sem acento nem caixa).
const chaveAproximada = (nome: string) => {
  const partes = chaveDoNome(nome).split(" ").filter(Boolean);
  return partes.length >= 2 ? `${partes[0]} ${partes[partes.length - 1]}` : null;
};

const emailDeExemplo = (nome: string, n = 0) =>
  `${chaveDoNome(nome).replace(/[^a-z0-9]+/g, ".")}${n ? `.${n}` : ""}@exemplo.teste`; // domínio .teste: nunca é um e-mail real

// Cursistas de mentira do "Cenáculo (exemplo)": nomes inventados, sem ninguém real.
const PRIMEIROS = ["Camila", "Rafael", "Beatriz", "Gustavo", "Larissa", "Thiago", "Júlia", "Mateus", "Isabela", "Leonardo", "Fernanda", "Diego", "Patrícia", "Henrique", "Amanda", "Lucas", "Mariana", "Pedro", "Carolina", "Vinícius", "Letícia", "Bruno", "Gabriela", "Felipe", "Renata", "André", "Aline", "Rodrigo", "Natália", "Eduardo", "Priscila", "Marcelo", "Débora", "Fábio", "Vanessa", "Ricardo", "Tatiana", "Sérgio", "Cláudia", "Otávio"];
const CIDADES = ["Pelotas", "Canguçu", "Rio Grande", "Capão do Leão"];

async function principal(): Promise<number> {
  const refazer = process.argv.includes("--refazer");
  try {
    process.loadEnvFile(".env");
  } catch {
    // sem .env: vale só o que estiver no ambiente
  }
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL não está definida (nem no ambiente, nem no .env).");
    return 1;
  }
  const banco = new URL(process.env.DATABASE_URL);
  console.log(`\nBanco de dados: ${banco.host}${banco.pathname}`);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(banco.hostname)) {
    console.error("RECUSADO: este script só roda em banco local (localhost). Ele nunca deve popular a produção.");
    return 1;
  }

  let dados: Dados;
  try {
    dados = JSON.parse(readFileSync("prisma/seed-dados/cenaculao-exemplo.local.json", "utf8"));
  } catch {
    console.error("Não achei prisma/seed-dados/cenaculao-exemplo.local.json (arquivo local, fora do repositório).");
    return 1;
  }

  const { default: prisma } = await import("../lib/prisma");
  const quadrantes = await import("../lib/quadrantes");
  try {
    // ---------- grupos pós-cenáculo ----------
    const grupoPorChave = new Map((await prisma.grupo.findMany()).map((g) => [chaveDoNome(g.nome), g]));
    let gruposCriados = 0;
    let gruposCompletados = 0;
    for (const modelo of GRUPOS_INICIAIS) {
      const existente = grupoPorChave.get(chaveDoNome(modelo.nome));
      if (!existente) {
        grupoPorChave.set(chaveDoNome(modelo.nome), await prisma.grupo.create({ data: modelo }));
        gruposCriados++;
        continue;
      }
      // só completa o que está vazio (nunca sobrescreve o que você já preencheu)
      const vazios = {
        dia: existente.dia ? undefined : modelo.dia,
        horario: existente.horario ? undefined : modelo.horario,
        local: existente.local ? undefined : modelo.local,
        imagem: existente.imagem ? undefined : modelo.imagem,
        descricao: existente.descricao ? undefined : modelo.descricao,
        restrito: existente.descricao ? undefined : modelo.restrito, // o aviso acompanha a descrição (grupo anterior aos textos da página Sobre)
      };
      if (vazios.dia || vazios.horario || vazios.local || vazios.imagem || vazios.descricao) {
        await prisma.grupo.update({ where: { id: existente.id }, data: vazios });
        gruposCompletados++;
      }
    }

    // ---------- membros (a equipe) ----------
    // Todo nome que precisa ser membro: conselho, assistentes, extras, coordenadores dos grupos, equipes e monitores do exemplo.
    const nomesDeEquipe = new Set<string>();
    const precisam: string[] = [];
    const querMembro = (nome: string) => {
      if (!nomesDeEquipe.has(chaveDoNome(nome))) {
        nomesDeEquipe.add(chaveDoNome(nome));
        precisam.push(nome);
      }
    };
    [...dados.conselhoGestor, ...dados.assistentes, ...dados.cenaculoExemplo.membrosExtras].forEach((p) => querMembro(p.nome));
    Object.values(dados.coordenadoresPosCenaculo).flat().forEach(querMembro);
    Object.values(dados.cenaculoExemplo.equipes).flat().forEach(querMembro);
    Object.values(dados.cenaculoExemplo.monitores).flat().forEach(querMembro);

    // os dados (telefone, aniversário...) de quem aparece nas fotos, mesmo na lista de cursistas
    const conhecidos = new Map<string, Pessoa>();
    for (const p of [...dados.conselhoGestor, ...dados.assistentes, ...dados.grupos.flatMap((g) => g.pessoas), ...dados.cenaculoExemplo.membrosExtras]) {
      conhecidos.set(chaveDoNome(p.nome), p);
    }

    const membros = await prisma.membro.findMany({ select: { id: true, nome: true } });
    const membroPorChave = new Map(membros.map((m) => [chaveDoNome(m.nome), m.id]));
    const aproximados = new Map<string, string | null>(); // primeiro+último nome -> id, só sem ambiguidade
    for (const m of membros) {
      const k = chaveAproximada(m.nome);
      if (k) aproximados.set(k, aproximados.has(k) ? null : m.id);
    }
    const achar = (nome: string) => {
      const exato = membroPorChave.get(chaveDoNome(nome));
      if (exato) return exato;
      const k = chaveAproximada(nome);
      return k ? (aproximados.get(k) ?? undefined) : undefined;
    };

    let membrosCriados = 0;
    for (const nome of precisam) {
      const jaExiste = achar(nome);
      if (jaExiste) {
        membroPorChave.set(chaveDoNome(nome), jaExiste); // já cadastrado (ex.: você mesmo): usa o que existe, não mexe
        continue;
      }
      const p = conhecidos.get(chaveDoNome(nome));
      const m = await prisma.membro.create({
        data: {
          nome,
          telefone: p?.telefone ? mascararTelefone(p.telefone) : null,
          dataNascimento: p?.aniversario ? nascimento(p.aniversario) : null,
          cenaculoFeito: p?.cenaculo ?? null,
        },
      });
      membroPorChave.set(chaveDoNome(nome), m.id);
      membrosCriados++;
    }
    const idDoMembro = (nome: string) => {
      const id = membroPorChave.get(chaveDoNome(nome)) ?? achar(nome);
      if (!id) throw new Error(`membro não encontrado: ${nome}`);
      return id;
    };

    // ---------- coordenadores dos grupos, no ano atual ----------
    const ano = anoAtualNoBrasil();
    let coordenacoes = 0;
    for (const [nomeGrupo, nomes] of Object.entries(dados.coordenadoresPosCenaculo)) {
      const grupo = grupoPorChave.get(chaveDoNome(nomeGrupo));
      if (!grupo) continue;
      for (const nome of nomes) {
        const membroId = idDoMembro(nome);
        const r = await prisma.coordenadorGrupo.createMany({ data: [{ grupoId: grupo.id, membroId, ano }], skipDuplicates: true });
        coordenacoes += r.count;
        await prisma.membroGrupo.createMany({ data: [{ grupoId: grupo.id, membroId }], skipDuplicates: true });
      }
    }

    // ---------- eventos ----------
    const evento = async (nome: string, tipo: string, dataInicio: Date) =>
      (await prisma.evento.findFirst({ where: { nome } })) ?? (await prisma.evento.create({ data: { nome, tipo, dataInicio, duracaoDias: 2 } }));
    const cenaculao = await evento("Cenaculão (exemplo)", "CENACULAO", new Date("2026-12-12T12:00:00Z"));
    const cenaculo = await evento("Cenáculo (exemplo)", "CENACULO", new Date("2026-12-05T12:00:00Z"));

    if (refazer) {
      await prisma.quadrante.deleteMany({ where: { eventoId: { in: [cenaculao.id, cenaculo.id] } } });
    }

    // ---------- inscritos (os cursistas) ----------
    const inscrever = async (eventoId: string, p: { nome: string; telefone: string | null; cidade: string; aniversario: Date; jaFez: string }, n = 0) => {
      const email = emailDeExemplo(p.nome, n);
      await prisma.inscricao.createMany({
        data: [
          {
            eventoId,
            nomeCompleto: p.nome,
            email,
            telefone: p.telefone ? mascararTelefone(p.telefone) : "(53) 00000-0000", // a foto não trazia (ilegível)
            cidade: p.cidade,
            dataNascimento: p.aniversario,
            jaFezCenaculo: p.jaFez,
            consentimentoEm: new Date(),
          },
        ],
        skipDuplicates: true,
      });
      return (await prisma.inscricao.findUniqueOrThrow({ where: { email_eventoId: { email, eventoId } }, select: { id: true } })).id;
    };

    // Cenaculão: as pessoas dos grupos do quadrante impresso (todas já fizeram o Cenáculo)
    const inscritosCenaculao = new Map<string, string[]>();
    for (const g of dados.grupos) {
      const ids: string[] = [];
      for (const p of g.pessoas) {
        ids.push(await inscrever(cenaculao.id, { nome: p.nome, telefone: p.telefone, cidade: "Pelotas", aniversario: nascimento(p.aniversario), jaFez: p.cenaculo ? `Fez o ${p.cenaculo}º` : "Não fez" }));
      }
      inscritosCenaculao.set(g.nome, ids);
    }

    // Cenáculo (exemplo): 6 cursistas por grupo do retiro, mais 4 que ainda não foram para nenhum grupo
    const inscritosCenaculo = new Map<string, string[]>();
    let i = 0;
    const nomeDeExemplo = (k: number) => `${PRIMEIROS[k % PRIMEIROS.length]} Exemplo${k >= PRIMEIROS.length ? ` ${Math.floor(k / PRIMEIROS.length) + 1}` : ""}`;
    const cursista = async (k: number) =>
      inscrever(cenaculo.id, {
        nome: nomeDeExemplo(k),
        telefone: `53 99000-${String(1000 + k)}`,
        cidade: CIDADES[k % CIDADES.length],
        aniversario: new Date(Date.UTC(1985 + (k % 20), k % 12, 1 + (k % 27))),
        jaFez: "Não fez",
      });
    for (const grupo of GRUPOS_DO_RETIRO) {
      const ids: string[] = [];
      for (let k = 0; k < 6; k++) ids.push(await cursista(i++));
      inscritosCenaculo.set(grupo, ids);
    }
    for (let k = 0; k < 4; k++) await cursista(i++);

    // ---------- quadrante do Cenaculão (como o impresso) ----------
    let quadranteCenaculao = "já existia (não foi alterado)";
    if (!(await prisma.quadrante.findUnique({ where: { eventoId: cenaculao.id } }))) {
      const comMembros = (pessoas: Pessoa[]) => ({ create: pessoas.map((p, ordem) => ({ membroId: idDoMembro(p.nome), ordem })) });
      const basicas = modeloDoTipo("CENACULAO");
      const basica = (nome: string) => ({ ...basicas.find((s) => s.nome === nome)!, ordem: basicas.findIndex((s) => s.nome === nome) });
      const o = dados.orientador;
      await prisma.quadrante.create({
        data: {
          eventoId: cenaculao.id,
          tipo: "CENACULAO",
          secoes: {
            create: [
              {
                ...basica("Orientador Espiritual"),
                linhas: { create: [{ nome: o.nome, telefone: mascararTelefone(o.telefone ?? ""), dataNascimento: nascimento(o.aniversario), cenaculoFeito: o.cenaculo, ordem: 0 }] },
              },
              { ...basica("Conselho Gestor"), linhas: comMembros(dados.conselhoGestor) },
              { ...basica("Assistentes"), linhas: comMembros(dados.assistentes) },
              { ...basica("Serviçais"), linhas: { create: dados.servicais.map((nome, ordem) => ({ nome, ordem })) } },
              // os grupos são de CURSISTAS: as linhas apontam para as inscrições
              ...dados.grupos.map((g, k) => ({
                bloco: null,
                nome: g.nome,
                cor: g.cor,
                tipo: "GRUPO",
                fixa: false,
                ordem: basicas.length + k,
                linhas: { create: (inscritosCenaculao.get(g.nome) ?? []).map((inscricaoId, ordem) => ({ inscricaoId, ordem })) },
              })),
            ],
          },
        },
      });
      quadranteCenaculao = "criado e montado";
    }

    // ---------- quadrante do Cenáculo (exemplo, já preenchido) ----------
    let quadranteCenaculo = "já existia (não foi alterado)";
    if (!(await prisma.quadrante.findUnique({ where: { eventoId: cenaculo.id } }))) {
      const criado = await quadrantes.criarQuadrante(cenaculo.id); // Salve Maria e Marta e Maria já nascem com os coordenadores
      if (!criado.ok) throw new Error(criado.mensagem);
      const visto = (await quadrantes.obterQuadrante(cenaculo.id))!;
      const secao = (bloco: string | null, nome: string) => {
        const s = visto.secoes.find((x) => x.nome === nome && x.bloco === bloco);
        if (!s) throw new Error(`seção não encontrada: ${bloco ?? ""} / ${nome}`);
        return s.id;
      };
      const o = dados.orientador; // o padre é padrão em todas as edições
      await quadrantes.adicionarManual(secao(null, "Orientador Espiritual"), { nome: o.nome, telefone: o.telefone, dataNascimento: "1970-03-31", cenaculoFeito: o.cenaculo });
      for (const [chave, nomes] of Object.entries(dados.cenaculoExemplo.equipes)) {
        const [bloco, nome] = chave.split(" / ");
        for (const n of nomes) await quadrantes.adicionarMembro(secao(bloco, nome), idDoMembro(n));
      }
      for (const [grupo, nomes] of Object.entries(dados.cenaculoExemplo.monitores)) {
        for (const n of nomes) await quadrantes.adicionarMembro(secao("Grupos", grupo), idDoMembro(n), "Monitor");
      }
      for (const [grupo, ids] of inscritosCenaculo) {
        for (const id of ids) await quadrantes.adicionarInscrito(secao("Grupos", grupo), id);
      }
      quadranteCenaculo = "criado e preenchido";
    }

    console.log(`\nGrupos cadastrados:      ${gruposCriados} (completados com dia/horário/local: ${gruposCompletados})`);
    console.log(`Membros cadastrados:     ${membrosCriados} (a equipe)`);
    console.log(`Coordenações (${ano}):     ${coordenacoes} novas`);
    console.log(`Quadrante do Cenaculão:  ${quadranteCenaculao}`);
    console.log(`Quadrante do Cenáculo:   ${quadranteCenaculo}`);
    console.log("\nPronto. Abra o painel em Quadrantes.");
    return 0;
  } finally {
    await prisma.$disconnect();
  }
}

principal().then(
  (codigo) => process.exit(codigo),
  (erro) => {
    console.error("Erro:", erro instanceof Error ? erro.message : erro);
    process.exit(1);
  }
);
