-- CreateEnum
CREATE TYPE "setor_preparo" AS ENUM ('cozinha', 'bar', 'nenhum');

-- AlterTable
ALTER TABLE "produto" ADD COLUMN     "cest" CHAR(7),
ADD COLUMN     "cfop" CHAR(4),
ADD COLUMN     "ncm" CHAR(8),
ADD COLUMN     "ordem" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "setor_preparo" "setor_preparo" NOT NULL DEFAULT 'cozinha',
ADD COLUMN     "unidade" TEXT NOT NULL DEFAULT 'UN';

-- CreateTable
CREATE TABLE "grupo_adicional" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "produto_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "minimo" INTEGER NOT NULL DEFAULT 0,
    "maximo" INTEGER NOT NULL DEFAULT 1,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grupo_adicional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adicional" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "grupo_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "preco_centavos" INTEGER NOT NULL DEFAULT 0,
    "disponivel" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "adicional_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grupo_adicional_restaurante_id_idx" ON "grupo_adicional"("restaurante_id");

-- CreateIndex
CREATE INDEX "grupo_adicional_produto_id_idx" ON "grupo_adicional"("produto_id");

-- CreateIndex
CREATE INDEX "adicional_restaurante_id_idx" ON "adicional"("restaurante_id");

-- CreateIndex
CREATE INDEX "adicional_grupo_id_idx" ON "adicional"("grupo_id");

-- AddForeignKey
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_produto_id_fkey" FOREIGN KEY ("produto_id") REFERENCES "produto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adicional" ADD CONSTRAINT "adicional_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adicional" ADD CONSTRAINT "adicional_grupo_id_fkey" FOREIGN KEY ("grupo_id") REFERENCES "grupo_adicional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== Regras extras (escritas à mão) =====

-- Isolamento entre restaurantes nas tabelas novas.
ALTER TABLE "grupo_adicional" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "grupo_adicional" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "grupo_adicional"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

ALTER TABLE "adicional" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "adicional" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "adicional"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

GRANT SELECT, INSERT, UPDATE, DELETE ON "grupo_adicional", "adicional" TO erp_app;

-- Referências entre tabelas sempre dentro do mesmo restaurante.
-- (A chave estrangeira comum não passa pela RLS; com o restaurante_id junto, o banco
--  impede, por exemplo, um produto apontar para a categoria de outro restaurante.)
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_id_restaurante_key" UNIQUE ("id", "restaurante_id");
ALTER TABLE "categoria" ADD CONSTRAINT "categoria_id_restaurante_key" UNIQUE ("id", "restaurante_id");
ALTER TABLE "produto" ADD CONSTRAINT "produto_id_restaurante_key" UNIQUE ("id", "restaurante_id");
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_id_restaurante_key" UNIQUE ("id", "restaurante_id");

ALTER TABLE "sessao" ADD CONSTRAINT "sessao_usuario_mesmo_restaurante_fkey"
  FOREIGN KEY ("usuario_id", "restaurante_id") REFERENCES "usuario"("id", "restaurante_id");
ALTER TABLE "produto" ADD CONSTRAINT "produto_categoria_mesmo_restaurante_fkey"
  FOREIGN KEY ("categoria_id", "restaurante_id") REFERENCES "categoria"("id", "restaurante_id");
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_produto_mesmo_restaurante_fkey"
  FOREIGN KEY ("produto_id", "restaurante_id") REFERENCES "produto"("id", "restaurante_id");
ALTER TABLE "adicional" ADD CONSTRAINT "adicional_grupo_mesmo_restaurante_fkey"
  FOREIGN KEY ("grupo_id", "restaurante_id") REFERENCES "grupo_adicional"("id", "restaurante_id");

-- Valores que nunca fazem sentido.
ALTER TABLE "produto" ADD CONSTRAINT "produto_preco_nao_negativo" CHECK ("preco_centavos" >= 0);
ALTER TABLE "adicional" ADD CONSTRAINT "adicional_preco_nao_negativo" CHECK ("preco_centavos" >= 0);
ALTER TABLE "grupo_adicional" ADD CONSTRAINT "grupo_adicional_limites"
  CHECK ("minimo" >= 0 AND "maximo" >= 1 AND "minimo" <= "maximo");
ALTER TABLE "produto" ADD CONSTRAINT "produto_ncm_formato" CHECK ("ncm" IS NULL OR "ncm" ~ '^[0-9]{8}$');
ALTER TABLE "produto" ADD CONSTRAINT "produto_cfop_formato" CHECK ("cfop" IS NULL OR "cfop" ~ '^[0-9]{4}$');
ALTER TABLE "produto" ADD CONSTRAINT "produto_cest_formato" CHECK ("cest" IS NULL OR "cest" ~ '^[0-9]{7}$');
