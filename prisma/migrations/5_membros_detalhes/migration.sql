-- Passo 5: dados de contato do membro e número do Cenáculo como número.
-- O texto antigo de cenaculoFeito ("83", "83º Cenáculo"...) vira o primeiro número de até 3 dígitos que ele contiver; sem número, fica vazio.
ALTER TABLE "Membro" ADD COLUMN "telefone" TEXT,
ADD COLUMN "email" TEXT,
ADD COLUMN "cidade" TEXT,
ADD COLUMN "dataNascimento" DATE,
ADD COLUMN "instagram" TEXT;

ALTER TABLE "Membro" ALTER COLUMN "cenaculoFeito" TYPE INTEGER
USING NULLIF(substring("cenaculoFeito" from '[0-9]{1,3}'), '')::integer;
