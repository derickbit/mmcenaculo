-- AlterTable
ALTER TABLE "Grupo" ADD COLUMN     "descricao" TEXT,
ADD COLUMN     "imagem" TEXT,
ADD COLUMN     "restrito" BOOLEAN NOT NULL DEFAULT false;

