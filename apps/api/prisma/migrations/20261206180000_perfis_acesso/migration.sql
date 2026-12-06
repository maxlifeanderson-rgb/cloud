-- CreateTable
CREATE TABLE "perfil_acesso" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "restaurante_id" UUID NOT NULL,
    "perfil" "perfil" NOT NULL,
    "areas" TEXT[],
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "perfil_acesso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "perfil_acesso_restaurante_id_perfil_key" ON "perfil_acesso"("restaurante_id", "perfil");

-- AddForeignKey
ALTER TABLE "perfil_acesso" ADD CONSTRAINT "perfil_acesso_restaurante_id_fkey" FOREIGN KEY ("restaurante_id") REFERENCES "restaurante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Regras extras (escritas à mão; o Prisma não gera estas) =====
ALTER TABLE "perfil_acesso" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "perfil_acesso" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "perfil_acesso"
  USING (restaurante_id = restaurante_atual()) WITH CHECK (restaurante_id = restaurante_atual());
GRANT SELECT, INSERT, UPDATE ON "perfil_acesso" TO erp_app;
-- O dono não é configurável: sempre vê tudo.
ALTER TABLE "perfil_acesso" ADD CONSTRAINT "perfil_acesso_nao_dono" CHECK ("perfil" <> 'dono');
