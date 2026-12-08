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

test('menu de cima alterna entre só ícones e ícones com nomes', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'No celular o menu fica na gaveta');
  await entrarComo(page, 'dono@bistro.exemplo');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  await expect(menu.getByText('Cardápio')).toBeVisible();

  await page.getByRole('button', { name: 'Mostrar só os ícones no menu' }).click();
  await expect(menu.getByText('Cardápio')).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Cardápio' })).toBeVisible();

  // A escolha fica guardada ao recarregar.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Mostrar ícones com nomes no menu' })).toBeVisible();
  await menu.getByRole('link', { name: 'Cardápio' }).click();
  await expect(page).toHaveURL(/\/painel\/cardapio$/);

  await page.getByRole('button', { name: 'Mostrar ícones com nomes no menu' }).click();
  await expect(menu.getByText('Cardápio')).toBeVisible();
});
