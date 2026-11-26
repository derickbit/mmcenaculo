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

