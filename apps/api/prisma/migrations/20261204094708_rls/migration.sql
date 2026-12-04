-- Isolamento entre restaurantes com Row Level Security (RLS).
--
-- Como funciona:
-- 1. A API conecta com o usuário dono do banco, mas em toda requisição de um usuário logado
--    abre uma transação, troca para o papel "erp_app" (SET LOCAL ROLE) e informa o restaurante
--    em app.restaurante_id (set_config ... true).
-- 2. O papel "erp_app" não ignora RLS. As políticas abaixo só deixam ver e gravar linhas
--    do restaurante informado. Sem restaurante informado, não vê nada.
-- 3. Toda tabela nova com restaurante_id precisa de ENABLE/FORCE RLS e de uma política
--    igual às de baixo. Um teste automático confere isso.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    CREATE ROLE erp_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

-- O usuário que roda as migrações (e a API) precisa poder assumir o papel erp_app.
GRANT erp_app TO CURRENT_USER;

GRANT USAGE ON SCHEMA public TO erp_app;

-- Restaurante: pode ler e alterar o próprio cadastro; criar e apagar restaurante é só administrativo.
GRANT SELECT, UPDATE ON "restaurante" TO erp_app;
-- Tabelas de negócio comuns
GRANT SELECT, INSERT, UPDATE, DELETE ON "usuario", "sessao", "categoria", "produto" TO erp_app;
-- Auditoria: só se acrescenta, nunca se altera nem apaga.
GRANT SELECT, INSERT ON "auditoria" TO erp_app;

-- Tabelas criadas no futuro já nascem com permissão para erp_app (a RLS continua obrigatória).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO erp_app;

-- Restaurante atual da sessão (NULL se não informado).
CREATE OR REPLACE FUNCTION restaurante_atual() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.restaurante_id', true), '')::uuid $$;

GRANT EXECUTE ON FUNCTION restaurante_atual() TO erp_app;

ALTER TABLE "restaurante" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "restaurante" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "restaurante"
  USING (id = restaurante_atual())
  WITH CHECK (id = restaurante_atual());

ALTER TABLE "usuario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usuario" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "usuario"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

ALTER TABLE "sessao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessao" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "sessao"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

ALTER TABLE "auditoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auditoria" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "auditoria"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

ALTER TABLE "categoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categoria" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "categoria"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());

ALTER TABLE "produto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "produto" FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento_restaurante ON "produto"
  USING (restaurante_id = restaurante_atual())
  WITH CHECK (restaurante_id = restaurante_atual());
