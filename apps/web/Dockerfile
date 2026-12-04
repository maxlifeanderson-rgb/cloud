# Imagem do site. Construir a partir da raiz do repositório:
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://... .
FROM node:22-slim
RUN corepack enable
WORKDIR /app
# Endereço público da API. Entra no site na hora do build.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @erp/shared build && pnpm --filter @erp/web build
ENV NODE_ENV=production
CMD ["sh", "-c", "cd apps/web && pnpm exec next start -p ${PORT:-3000}"]
