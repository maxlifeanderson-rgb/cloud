-- AlterTable
ALTER TABLE "comanda" ADD COLUMN     "para_viagem" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "senha" INTEGER,
ADD COLUMN     "senha_chamada_em" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "comanda_restaurante_id_aberta_em_idx" ON "comanda"("restaurante_id", "aberta_em");


-- ===== Regras extras (escritas à mão) =====
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_senha_positiva" CHECK ("senha" IS NULL OR "senha" > 0);
