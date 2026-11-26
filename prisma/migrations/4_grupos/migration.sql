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
