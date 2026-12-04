# Publicar uma prévia no Railway

A prévia tem 3 serviços num projeto do Railway: **Postgres**, **api** e **web**.
Os dois serviços de código usam os Dockerfiles do repositório.

## Passo a passo (Railway CLI)

```bash
railway login                       # abre o navegador para autorizar
railway init --name erp-restaurante # cria o projeto
railway add --database postgres     # banco

# API
railway add --service api --repo maxlifeanderson-rgb/cloud
railway variables --service api \
  --set 'RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile' \
  --set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' \
  --set 'SEED_EXEMPLO=1'
railway domain --service api        # gera https://api-....up.railway.app

# Site
railway add --service web --repo maxlifeanderson-rgb/cloud
railway domain --service web
railway variables --service web \
  --set 'RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile' \
  --set 'NEXT_PUBLIC_API_URL=https://<domínio da api>'

# A API só aceita chamadas vindas do site:
railway variables --service api --set 'WEB_URL=https://<domínio do web>'
```

## Variáveis

| Serviço | Variável | Valor |
| --- | --- | --- |
| api | `RAILWAY_DOCKERFILE_PATH` | `apps/api/Dockerfile` |
| api | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| api | `WEB_URL` | endereço público do site |
| api | `SEED_EXEMPLO` | `1` cria os dados de exemplo (só na prévia) |
| web | `RAILWAY_DOCKERFILE_PATH` | `apps/web/Dockerfile` |
| web | `NEXT_PUBLIC_API_URL` | endereço público da API (usado no build) |

A cada envio para a branch `main`, o Railway publica de novo automaticamente.

**Atenção:** com `SEED_EXEMPLO=1` qualquer pessoa com o link entra com os usuários de exemplo
(senha `senha123`). Em produção, remova essa variável e troque as senhas.
