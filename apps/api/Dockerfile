# Imagem da API. Construir a partir da raiz do repositório:
#   docker build -f apps/api/Dockerfile .
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @erp/shared build && pnpm --filter @erp/api build
ENV NODE_ENV=production
# Ao iniciar: aplica as migrações do banco, cria os dados de exemplo se SEED_EXEMPLO=1 e liga a API.
CMD ["sh", "-c", "cd apps/api && pnpm exec prisma migrate deploy && if [ \"$SEED_EXEMPLO\" = \"1\" ]; then pnpm exec tsx prisma/seed.ts; fi && node dist/main.js"]
