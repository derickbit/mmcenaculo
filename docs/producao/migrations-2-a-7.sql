-- Migrations 2 a 7 juntas, para rodar UMA VEZ no SQL Editor do Supabase (produção), DEPOIS do backup e ANTES do deploy.
-- Tudo ou nada: se qualquer comando falhar, o banco volta ao que era. Não rode duas vezes.
-- A 4 converte o texto de grupos de cada membro em ligações com a tabela Grupo e REMOVE a coluna Membro.grupo;
-- a 5 troca Membro.cenaculoFeito de texto para número. Por isso o backup é obrigatório.

BEGIN;

-- ===== 2_meta_inscritos =====
-- AlterTable
ALTER TABLE "Evento" ADD COLUMN     "metaInscritos" INTEGER NOT NULL DEFAULT 50;

-- ===== 3_papel_convite =====
-- AlterTable
ALTER TABLE "Convite" ADD COLUMN     "papel" TEXT NOT NULL DEFAULT 'COORDENACAO';

-- ===== 4_grupos =====
-- CreateTable
CREATE TABLE "Grupo" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "dia" TEXT,
    "horario" TEXT,
    "local" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Grupo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembroGrupo" (
    "membroId" TEXT NOT NULL,
    "grupoId" TEXT NOT NULL,

    CONSTRAINT "MembroGrupo_pkey" PRIMARY KEY ("membroId","grupoId")
);

-- CreateTable
CREATE TABLE "CoordenadorGrupo" (
    "id" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "grupoId" TEXT NOT NULL,
    "membroId" TEXT NOT NULL,

    CONSTRAINT "CoordenadorGrupo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Grupo_nome_key" ON "Grupo"("nome");

-- CreateIndex
CREATE INDEX "MembroGrupo_grupoId_idx" ON "MembroGrupo"("grupoId");

-- CreateIndex
CREATE INDEX "CoordenadorGrupo_ano_idx" ON "CoordenadorGrupo"("ano");

-- CreateIndex
CREATE INDEX "CoordenadorGrupo_membroId_idx" ON "CoordenadorGrupo"("membroId");

-- CreateIndex
CREATE UNIQUE INDEX "CoordenadorGrupo_grupoId_membroId_ano_key" ON "CoordenadorGrupo"("grupoId", "membroId", "ano");

-- AddForeignKey
ALTER TABLE "MembroGrupo" ADD CONSTRAINT "MembroGrupo_membroId_fkey" FOREIGN KEY ("membroId") REFERENCES "Membro"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembroGrupo" ADD CONSTRAINT "MembroGrupo_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "Grupo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordenadorGrupo" ADD CONSTRAINT "CoordenadorGrupo_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "Grupo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordenadorGrupo" ADD CONSTRAINT "CoordenadorGrupo_membroId_fkey" FOREIGN KEY ("membroId") REFERENCES "Membro"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------------------------------
-- Conversão dos dados que já existem: o texto "Salve Maria, Gabaon" de cada membro vira ligações com a tabela Grupo.
-- (Não se cadastram grupos "de fábrica" aqui: o restaurar do backup exige um banco vazio. Os grupos do documento 2025
--  entram pelo botão da tela Grupos.)
-- ---------------------------------------------------------------------------------------------------------------------

-- 1) Um grupo para cada nome diferente que aparece nos membros (sem diferenciar maiúsculas de minúsculas).
INSERT INTO "Grupo" ("id", "nome")
SELECT gen_random_uuid()::text, t."nome"
FROM (
    SELECT DISTINCT ON (lower(btrim(x."nome"))) btrim(x."nome") AS "nome"
    FROM (SELECT regexp_split_to_table("grupo", '\s*,\s*') AS "nome" FROM "Membro") x
    WHERE btrim(x."nome") <> ''
    ORDER BY lower(btrim(x."nome")), btrim(x."nome")
) t;

-- 2) Liga cada membro aos grupos que ele tinha.
INSERT INTO "MembroGrupo" ("membroId", "grupoId")
SELECT DISTINCT m."id", g."id"
FROM "Membro" m
CROSS JOIN LATERAL regexp_split_to_table(m."grupo", '\s*,\s*') AS t("nome")
JOIN "Grupo" g ON lower(btrim(g."nome")) = lower(btrim(t."nome"));

-- 3) O texto antigo não é mais usado.
ALTER TABLE "Membro" DROP COLUMN "grupo";

-- ===== 5_membros_detalhes =====
-- Passo 5: dados de contato do membro e número do Cenáculo como número.
-- O texto antigo de cenaculoFeito ("83", "83º Cenáculo"...) vira o primeiro número de até 3 dígitos que ele contiver; sem número, fica vazio.
ALTER TABLE "Membro" ADD COLUMN "telefone" TEXT,
ADD COLUMN "email" TEXT,
ADD COLUMN "cidade" TEXT,
ADD COLUMN "dataNascimento" DATE,
ADD COLUMN "instagram" TEXT;

ALTER TABLE "Membro" ALTER COLUMN "cenaculoFeito" TYPE INTEGER
USING NULLIF(substring("cenaculoFeito" from '[0-9]{1,3}'), '')::integer;

-- ===== 6_quadrantes =====
-- CreateTable
CREATE TABLE "Quadrante" (
    "id" TEXT NOT NULL,
    "eventoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quadrante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuadranteSecao" (
    "id" TEXT NOT NULL,
    "quadranteId" TEXT NOT NULL,
    "bloco" TEXT,
    "nome" TEXT NOT NULL,
    "cor" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "fixa" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL,

    CONSTRAINT "QuadranteSecao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuadranteLinha" (
    "id" TEXT NOT NULL,
    "secaoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "funcao" TEXT,
    "membroId" TEXT,
    "inscricaoId" TEXT,
    "nome" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "cidade" TEXT,
    "dataNascimento" DATE,
    "cenaculoFeito" INTEGER,

    CONSTRAINT "QuadranteLinha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Quadrante_eventoId_key" ON "Quadrante"("eventoId");

-- CreateIndex
CREATE INDEX "QuadranteSecao_quadranteId_ordem_idx" ON "QuadranteSecao"("quadranteId", "ordem");

-- CreateIndex
CREATE INDEX "QuadranteLinha_secaoId_ordem_idx" ON "QuadranteLinha"("secaoId", "ordem");

-- CreateIndex
CREATE INDEX "QuadranteLinha_membroId_idx" ON "QuadranteLinha"("membroId");

-- CreateIndex
CREATE INDEX "QuadranteLinha_inscricaoId_idx" ON "QuadranteLinha"("inscricaoId");

-- AddForeignKey
ALTER TABLE "Quadrante" ADD CONSTRAINT "Quadrante_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuadranteSecao" ADD CONSTRAINT "QuadranteSecao_quadranteId_fkey" FOREIGN KEY ("quadranteId") REFERENCES "Quadrante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuadranteLinha" ADD CONSTRAINT "QuadranteLinha_secaoId_fkey" FOREIGN KEY ("secaoId") REFERENCES "QuadranteSecao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuadranteLinha" ADD CONSTRAINT "QuadranteLinha_membroId_fkey" FOREIGN KEY ("membroId") REFERENCES "Membro"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuadranteLinha" ADD CONSTRAINT "QuadranteLinha_inscricaoId_fkey" FOREIGN KEY ("inscricaoId") REFERENCES "Inscricao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===== 7_grupos_pagina_publica =====
-- AlterTable
ALTER TABLE "Grupo" ADD COLUMN     "descricao" TEXT,
ADD COLUMN     "imagem" TEXT,
ADD COLUMN     "restrito" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
