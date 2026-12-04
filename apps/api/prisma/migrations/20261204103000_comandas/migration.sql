-- CreateEnum
CREATE TYPE "status_comanda" AS ENUM ('aberta', 'conta_pedida', 'fechada', 'cancelada', 'juntada');

-- CreateEnum
CREATE TYPE "origem_comanda" AS ENUM ('salao', 'balcao', 'ifood');

-- CreateEnum
CREATE TYPE "status_item" AS ENUM ('pendente', 'novo', 'em_preparo', 'pronto', 'entregue', 'cancelado');

-- DropForeignKey
ALTER TABLE "adicional" DROP CONSTRAINT "adicional_grupo_id_fkey";

-- DropForeignKey
ALTER TABLE "adicional" DROP CONSTRAINT "adicional_grupo_mesmo_restaurante_fkey";

-- DropForeignKey
ALTER TABLE "grupo_adicional" DROP CONSTRAINT "grupo_adicional_produto_id_fkey";

-- DropForeignKey
ALTER TABLE "grupo_adicional" DROP CONSTRAINT "grupo_adicional_produto_mesmo_restaurante_fkey";

-- DropForeignKey
ALTER TABLE "produto" DROP CONSTRAINT "produto_categoria_id_fkey";

-- DropForeignKey
ALTER TABLE "produto" DROP CONSTRAINT "produto_categoria_mesmo_restaurante_fkey";

-- DropForeignKey
ALTER TABLE "sessao" DROP CONSTRAINT "sessao_usuario_id_fkey";

-- DropForeignKey
ALTER TABLE "sessao" DROP CONSTRAINT "sessao_usuario_mesmo_restaurante_fkey";

-- CreateTable
CREATE TABLE "mesa" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mesa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comanda" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "mesa_id" UUID,
    "garcom_id" UUID NOT NULL,
    "status" "status_comanda" NOT NULL DEFAULT 'aberta',
    "origem" "origem_comanda" NOT NULL DEFAULT 'salao',
    "nome_cliente" TEXT,
    "juntada_em_id" UUID,
    "aberta_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "conta_pedida_em" TIMESTAMPTZ(3),
    "fechada_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "comanda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_comanda" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "comanda_id" UUID NOT NULL,
    "produto_id" UUID NOT NULL,
    "nome_produto" TEXT NOT NULL,
    "preco_unit_centavos" INTEGER NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "observacao" TEXT,
    "setor_preparo" "setor_preparo" NOT NULL,
    "status" "status_item" NOT NULL DEFAULT 'pendente',
    "lancado_por_id" UUID NOT NULL,
    "enviado_em" TIMESTAMPTZ(3),
    "preparo_em" TIMESTAMPTZ(3),
    "pronto_em" TIMESTAMPTZ(3),
    "entregue_em" TIMESTAMPTZ(3),
    "cancelado_em" TIMESTAMPTZ(3),
    "cancelado_por_id" UUID,
    "motivo_cancelamento" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "item_comanda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_comanda_adicional" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "adicional_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "preco_centavos" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "item_comanda_adicional_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mesa_restaurante_id_numero_key" ON "mesa"("restaurante_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "mesa_id_restaurante_key" ON "mesa"("id", "restaurante_id");

-- CreateIndex
CREATE INDEX "comanda_restaurante_id_status_idx" ON "comanda"("restaurante_id", "status");

-- CreateIndex
CREATE INDEX "comanda_mesa_id_idx" ON "comanda"("mesa_id");

-- CreateIndex
CREATE UNIQUE INDEX "comanda_restaurante_id_numero_key" ON "comanda"("restaurante_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "comanda_id_restaurante_key" ON "comanda"("id", "restaurante_id");

-- CreateIndex
CREATE INDEX "item_comanda_restaurante_id_status_idx" ON "item_comanda"("restaurante_id", "status");

-- CreateIndex
CREATE INDEX "item_comanda_comanda_id_idx" ON "item_comanda"("comanda_id");

-- CreateIndex
CREATE UNIQUE INDEX "item_comanda_id_restaurante_key" ON "item_comanda"("id", "restaurante_id");

-- CreateIndex
CREATE INDEX "item_comanda_adicional_item_id_idx" ON "item_comanda_adicional"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "adicional_id_restaurante_key" ON "adicional"("id", "restaurante_id");

-- AddForeignKey
ALTER TABLE "sessao" ADD CONSTRAINT "sessao_usuario_mesmo_restaurante_fkey" FOREIGN KEY ("usuario_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produto" ADD CONSTRAINT "produto_categoria_mesmo_restaurante_fkey" FOREIGN KEY ("categoria_id", "restaurante_id") REFERENCES "categoria"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_produto_mesmo_restaurante_fkey" FOREIGN KEY ("produto_id", "restaurante_id") REFERENCES "produto"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adicional" ADD CONSTRAINT "adicional_grupo_mesmo_restaurante_fkey" FOREIGN KEY ("grupo_id", "restaurante_id") REFERENCES "grupo_adicional"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mesa" ADD CONSTRAINT "mesa_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_mesa_mesmo_restaurante_fkey" FOREIGN KEY ("mesa_id", "restaurante_id") REFERENCES "mesa"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_garcom_mesmo_restaurante_fkey" FOREIGN KEY ("garcom_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comanda" ADD CONSTRAINT "comanda_juntada_mesmo_restaurante_fkey" FOREIGN KEY ("juntada_em_id", "restaurante_id") REFERENCES "comanda"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_comanda_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_comanda_comanda_mesmo_restaurante_fkey" FOREIGN KEY ("comanda_id", "restaurante_id") REFERENCES "comanda"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_comanda_produto_mesmo_restaurante_fkey" FOREIGN KEY ("produto_id", "restaurante_id") REFERENCES "produto"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_comanda_lancado_mesmo_restaurante_fkey" FOREIGN KEY ("lancado_por_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_comanda_cancelado_mesmo_restaurante_fkey" FOREIGN KEY ("cancelado_por_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda_adicional" ADD CONSTRAINT "item_comanda_adicional_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda_adicional" ADD CONSTRAINT "item_adicional_item_mesmo_restaurante_fkey" FOREIGN KEY ("item_id", "restaurante_id") REFERENCES "item_comanda"("id", "restaurante_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_comanda_adicional" ADD CONSTRAINT "item_adicional_adicional_mesmo_restaurante_fkey" FOREIGN KEY ("adicional_id", "restaurante_id") REFERENCES "adicional"("id", "restaurante_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Regras extras (escritas à mão; o Prisma não gera estas) =====

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['mesa', 'comanda', 'item_comanda', 'item_comanda_adicional'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY isolamento_restaurante ON %I USING (restaurante_id = restaurante_atual()) WITH CHECK (restaurante_id = restaurante_atual())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO erp_app', t);
  END LOOP;
END
$$;

ALTER TABLE "mesa" ADD CONSTRAINT "mesa_numero_positivo" CHECK ("numero" > 0);
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_quantidade_positiva" CHECK ("quantidade" > 0);
ALTER TABLE "item_comanda" ADD CONSTRAINT "item_preco_nao_negativo" CHECK ("preco_unit_centavos" >= 0);
ALTER TABLE "item_comanda_adicional" ADD CONSTRAINT "item_adicional_preco_nao_negativo" CHECK ("preco_centavos" >= 0);
