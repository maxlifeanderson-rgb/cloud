import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('dono vê vendas do período, caixas e estoque baixo', async ({ page }) => {
  await entrarComo(page, 'dono@cantina.exemplo');
  await page.getByRole('link', { name: 'Relatórios' }).click();
  await expect(page.getByRole('region', { name: 'Vendas por dia' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Por forma de pagamento' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Por garçom' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Por produto/ })).toBeVisible();

  await page.getByRole('button', { name: '30 dias' }).click();
  const de = page.getByLabel('De', { exact: true });
  await expect(de).not.toHaveValue(await page.getByLabel('Até', { exact: true }).inputValue());

  await page.getByRole('tab', { name: 'Caixas' }).click();
  await expect(page.getByRole('region', { name: 'Fechamentos de caixa' })).toBeVisible();

  // No exemplo, o parmesão começa abaixo do mínimo.
  await page.getByRole('tab', { name: /Estoque baixo/ }).click();
  await expect(page.getByRole('region', { name: 'Estoque baixo' })).toContainText('Queijo parmesão');
});

test('garçom não vê relatórios', async ({ page }) => {
  await entrarComo(page, 'garcom@cantina.exemplo');
  await page.goto('/painel/relatorios');
  await page.waitForURL(/\/painel$/);
});
