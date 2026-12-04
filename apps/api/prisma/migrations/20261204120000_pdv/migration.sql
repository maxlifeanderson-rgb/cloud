-- CreateEnum
CREATE TYPE "forma_pagamento" AS ENUM ('dinheiro', 'cartao_credito', 'cartao_debito', 'pix_manual');

-- CreateEnum
CREATE TYPE "tipo_movimento_caixa" AS ENUM ('sangria', 'suprimento');

-- CreateTable
CREATE TABLE "caixa" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "aberto_por_id" UUID NOT NULL,
    "aberto_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valor_inicial_centavos" INTEGER NOT NULL,
    "fechado_por_id" UUID,
    "fechado_em" TIMESTAMPTZ(3),
    "valor_esperado_centavos" INTEGER,
    "valor_contado_centavos" INTEGER,
    "observacao_fechamento" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "caixa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimento_caixa" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "caixa_id" UUID NOT NULL,
    "tipo" "tipo_movimento_caixa" NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimento_caixa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venda" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "caixa_id" UUID NOT NULL,
    "comanda_id" UUID NOT NULL,
    "operador_id" UUID NOT NULL,
    "subtotal_centavos" INTEGER NOT NULL,
    "taxa_servico_centavos" INTEGER NOT NULL,
    "desconto_centavos" INTEGER NOT NULL,
    "total_centavos" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "venda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "venda_id" UUID NOT NULL,
    "forma" "forma_pagamento" NOT NULL,
    "valor_centavos" INTEGER NOT NULL,
    "recebido_centavos" INTEGER,
    "troco_centavos" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "caixa_restaurante_id_aberto_em_idx" ON "caixa"("restaurante_id", "aberto_em");

-- CreateIndex
CREATE UNIQUE INDEX "caixa_id_restaurante_key" ON "caixa"("id", "restaurante_id");

-- CreateIndex
CREATE INDEX "movimento_caixa_caixa_id_idx" ON "movimento_caixa"("caixa_id");

-- CreateIndex
CREATE INDEX "venda_restaurante_id_criado_em_idx" ON "venda"("restaurante_id", "criado_em");

-- CreateIndex
CREATE INDEX "venda_caixa_id_idx" ON "venda"("caixa_id");

-- CreateIndex
CREATE UNIQUE INDEX "venda_id_restaurante_key" ON "venda"("id", "restaurante_id");

-- CreateIndex
CREATE UNIQUE INDEX "venda_uma_por_comanda" ON "venda"("comanda_id", "restaurante_id");

-- CreateIndex
CREATE INDEX "pagamento_venda_id_idx" ON "pagamento"("venda_id");

-- CreateIndex
CREATE INDEX "pagamento_restaurante_id_forma_idx" ON "pagamento"("restaurante_id", "forma");

-- AddForeignKey
ALTER TABLE "caixa" ADD CONSTRAINT "caixa_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caixa" ADD CONSTRAINT "caixa_aberto_por_mesmo_restaurante_fkey" FOREIGN KEY ("aberto_por_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caixa" ADD CONSTRAINT "caixa_fechado_por_mesmo_restaurante_fkey" FOREIGN KEY ("fechado_por_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_caixa" ADD CONSTRAINT "movimento_caixa_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_caixa" ADD CONSTRAINT "movimento_caixa_caixa_mesmo_restaurante_fkey" FOREIGN KEY ("caixa_id", "restaurante_id") REFERENCES "caixa"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_caixa" ADD CONSTRAINT "movimento_caixa_usuario_mesmo_restaurante_fkey" FOREIGN KEY ("usuario_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venda" ADD CONSTRAINT "venda_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venda" ADD CONSTRAINT "venda_caixa_mesmo_restaurante_fkey" FOREIGN KEY ("caixa_id", "restaurante_id") REFERENCES "caixa"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venda" ADD CONSTRAINT "venda_comanda_mesmo_restaurante_fkey" FOREIGN KEY ("comanda_id", "restaurante_id") REFERENCES "comanda"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venda" ADD CONSTRAINT "venda_operador_mesmo_restaurante_fkey" FOREIGN KEY ("operador_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_venda_mesmo_restaurante_fkey" FOREIGN KEY ("venda_id", "restaurante_id") REFERENCES "venda"("id", "restaurante_id") ON DELETE CASCADE ON UPDATE CASCADE;



-- ===== Regras extras (escritas à mão; o Prisma não gera estas) =====

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['caixa', 'movimento_caixa', 'venda', 'pagamento'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY isolamento_restaurante ON %I USING (restaurante_id = restaurante_atual()) WITH CHECK (restaurante_id = restaurante_atual())', t);
  END LOOP;
END
$$;

-- Caixa, vendas e pagamentos não se apagam (histórico do dinheiro).
GRANT SELECT, INSERT, UPDATE ON "caixa", "venda" TO erp_app;
GRANT SELECT, INSERT ON "movimento_caixa", "pagamento" TO erp_app;

-- Só um caixa aberto por restaurante.
CREATE UNIQUE INDEX "caixa_um_aberto_por_restaurante" ON "caixa"("restaurante_id") WHERE "fechado_em" IS NULL;

ALTER TABLE "caixa" ADD CONSTRAINT "caixa_valores_nao_negativos"
  CHECK ("valor_inicial_centavos" >= 0 AND ("valor_contado_centavos" IS NULL OR "valor_contado_centavos" >= 0));
ALTER TABLE "movimento_caixa" ADD CONSTRAINT "movimento_caixa_valor_positivo" CHECK ("valor_centavos" > 0);
ALTER TABLE "venda" ADD CONSTRAINT "venda_valores_coerentes" CHECK (
  "subtotal_centavos" >= 0 AND "taxa_servico_centavos" >= 0 AND "desconto_centavos" >= 0 AND "total_centavos" >= 0
  AND "total_centavos" = "subtotal_centavos" + "taxa_servico_centavos" - "desconto_centavos"
);
ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_valores_coerentes" CHECK (
  "valor_centavos" > 0 AND "troco_centavos" >= 0
  AND ("recebido_centavos" IS NULL OR "recebido_centavos" = "valor_centavos" + "troco_centavos")
  AND ("forma" = 'dinheiro' OR "troco_centavos" = 0)
);
