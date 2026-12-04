import { expect, test, type Page } from '@playwright/test';

// Usuários criados pelo seed (pnpm db:exemplo).
async function entrarComo(page: Page, email: string, senha = 'senha123') {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('dono entra e vê todas as áreas', async ({ page }) => {
  await entrarComo(page, 'dono@cantina.exemplo');
  await expect(page.getByRole('heading', { name: 'Olá, Dono Cantina da Praça' })).toBeVisible();
  const areas = page.getByRole('region', { name: 'Áreas disponíveis' });
  await expect(areas.getByText('Dados do restaurante')).toBeVisible();
  await expect(areas.getByText('Caixa (PDV)')).toBeVisible();
});

test('garçom só vê comandas', async ({ page }) => {
  await entrarComo(page, 'garcom@bistro.exemplo');
  await expect(page.getByText('Bistrô Aurora', { exact: true })).toBeVisible();
  const areas = page.getByRole('region', { name: 'Áreas disponíveis' });
  await expect(areas.getByText('Comandas')).toBeVisible();
  await expect(areas.getByText('Caixa (PDV)')).toHaveCount(0);
});

test('senha errada mostra aviso', async ({ page }) => {
  await entrarComo(page, 'dono@cantina.exemplo', 'errada');
  await expect(page.getByText('E-mail ou senha incorretos')).toBeVisible();
});

test('sair volta para o login e o painel pede login de novo', async ({ page }) => {
  await entrarComo(page, 'caixa@cantina.exemplo');
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/painel');
  await expect(page).toHaveURL(/\/login$/);
});
