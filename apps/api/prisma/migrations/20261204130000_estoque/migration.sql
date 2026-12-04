-- CreateEnum
CREATE TYPE "unidade_insumo" AS ENUM ('un', 'kg', 'g', 'l', 'ml');

-- CreateEnum
CREATE TYPE "tipo_movimento_estoque" AS ENUM ('entrada', 'venda', 'ajuste', 'perda');

-- CreateTable
CREATE TABLE "insumo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "unidade" "unidade_insumo" NOT NULL,
    "estoque_minimo" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "insumo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ficha_tecnica" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "produto_id" UUID NOT NULL,
    "insumo_id" UUID NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ficha_tecnica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimento_estoque" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "insumo_id" UUID NOT NULL,
    "tipo" "tipo_movimento_estoque" NOT NULL,
    "quantidade" DECIMAL(14,3) NOT NULL,
    "custo_unit_centavos" INTEGER,
    "motivo" TEXT,
    "usuario_id" UUID,
    "venda_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimento_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "insumo_restaurante_id_nome_key" ON "insumo"("restaurante_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "insumo_id_restaurante_key" ON "insumo"("id", "restaurante_id");

-- CreateIndex
CREATE INDEX "ficha_tecnica_restaurante_id_idx" ON "ficha_tecnica"("restaurante_id");

-- CreateIndex
CREATE UNIQUE INDEX "ficha_tecnica_produto_id_insumo_id_key" ON "ficha_tecnica"("produto_id", "insumo_id");

-- CreateIndex
CREATE INDEX "movimento_estoque_insumo_id_criado_em_idx" ON "movimento_estoque"("insumo_id", "criado_em");

-- CreateIndex
CREATE INDEX "movimento_estoque_restaurante_id_criado_em_idx" ON "movimento_estoque"("restaurante_id", "criado_em");

-- AddForeignKey
ALTER TABLE "insumo" ADD CONSTRAINT "insumo_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica" ADD CONSTRAINT "ficha_tecnica_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica" ADD CONSTRAINT "ficha_produto_mesmo_restaurante_fkey" FOREIGN KEY ("produto_id", "restaurante_id") REFERENCES "produto"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_tecnica" ADD CONSTRAINT "ficha_insumo_mesmo_restaurante_fkey" FOREIGN KEY ("insumo_id", "restaurante_id") REFERENCES "insumo"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_insumo_mesmo_restaurante_fkey" FOREIGN KEY ("insumo_id", "restaurante_id") REFERENCES "insumo"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_usuario_mesmo_restaurante_fkey" FOREIGN KEY ("usuario_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_venda_mesmo_restaurante_fkey" FOREIGN KEY ("venda_id", "restaurante_id") REFERENCES "venda"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ===== Regras extras (escritas à mão; o Prisma não gera estas) =====

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['insumo', 'ficha_tecnica', 'movimento_estoque'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY isolamento_restaurante ON %I USING (restaurante_id = restaurante_atual()) WITH CHECK (restaurante_id = restaurante_atual())', t);
  END LOOP;
END
$$;

-- Insumo se desativa (não apaga); ficha técnica se troca; movimento de estoque nunca muda nem some.
GRANT SELECT, INSERT, UPDATE ON "insumo" TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ficha_tecnica" TO erp_app;
GRANT SELECT, INSERT ON "movimento_estoque" TO erp_app;

ALTER TABLE "insumo" ADD CONSTRAINT "insumo_minimo_nao_negativo" CHECK ("estoque_minimo" >= 0);
ALTER TABLE "ficha_tecnica" ADD CONSTRAINT "ficha_quantidade_positiva" CHECK ("quantidade" > 0);
ALTER TABLE "movimento_estoque" ADD CONSTRAINT "movimento_estoque_sinal_coerente" CHECK (
  "quantidade" <> 0
  AND ("tipo" <> 'entrada' OR "quantidade" > 0)
  AND ("tipo" NOT IN ('venda', 'perda') OR "quantidade" < 0)
  AND ("custo_unit_centavos" IS NULL OR "custo_unit_centavos" >= 0)
);
