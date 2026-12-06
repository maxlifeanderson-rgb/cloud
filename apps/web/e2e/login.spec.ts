import { expect, test } from '@playwright/test';
import { preencherLogin as entrarComo } from './ajuda';

test('dono entra e vê todas as áreas', async ({ page }) => {
  await entrarComo(page, 'dono@cantina.exemplo');
  await expect(page.getByRole('heading', { name: 'Olá, Dono Cantina da Praça' })).toBeVisible();
  const area = (nome: string) => page.getByRole('link', { name: nome, exact: true }).first();
  await expect(area('Dados do restaurante')).toBeVisible();
  await expect(area('Caixa (PDV)')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Indicadores de hoje' })).toBeVisible();
});

test('garçom só vê comandas', async ({ page }) => {
  await entrarComo(page, 'garcom@bistro.exemplo');
  await expect(page.getByText('Bistrô Aurora', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Comandas', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Caixa (PDV)' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Indicadores de hoje' })).toHaveCount(0);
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
