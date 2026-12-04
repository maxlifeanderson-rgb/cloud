import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de tela. Precisam do banco com migrações e dados de exemplo
 * (pnpm db:migrar && pnpm db:exemplo) e do projeto já compilado (pnpm build).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'computador', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: 'pnpm --filter @erp/api start',
      cwd: '../..',
      url: 'http://localhost:3001/saude',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm --filter @erp/web start',
      cwd: '../..',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
