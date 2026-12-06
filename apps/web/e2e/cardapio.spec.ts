import { expect, test } from '@playwright/test';
import { abrirArea, entrarComo } from './ajuda';

test('dono cria categoria e produto com adicionais, depois marca esgotado', async ({ page }, info) => {
  const categoria = `Porções ${info.project.name} ${Date.now()}`;
  await entrarComo(page, 'dono@cantina.exemplo');
  await abrirArea(page, 'Cardápio');

  await page.getByRole('button', { name: 'Nova categoria' }).click();
  await page.getByLabel('Nome da categoria').fill(categoria);
  await page.keyboard.press('Enter');
  const secao = page.getByRole('region', { name: categoria });
  await expect(secao.getByText('Sem produtos.')).toBeVisible();

  await secao.getByRole('link', { name: 'Novo produto' }).click();
  await page.getByLabel('Nome', { exact: true }).fill('Batata frita');
  await page.getByLabel('Preço (R$)').first().fill('24,90');
  await page.getByLabel('NCM (8 dígitos)').fill('2004.10.00');
  await page.getByLabel('CFOP (4 dígitos)').fill('5102');
  await page.getByRole('button', { name: 'Grupo de adicionais' }).click();
  await page.getByLabel('Nome do grupo').fill('Molho');
  await page.getByLabel('Adicional', { exact: true }).fill('Cheddar');
  await page.getByLabel('Preço (R$)').nth(1).fill('4,00');
  await page.getByRole('button', { name: 'Salvar produto' }).click();

  await expect(page).toHaveURL(/\/painel\/cardapio$/);
  const produto = page.getByRole('region', { name: categoria }).getByRole('listitem', { name: 'Batata frita' });
  await expect(produto).toContainText('R$ 24,90');
  await expect(produto).toContainText('1 grupo de adicionais');
  await expect(produto.getByText('Fiscal pendente')).toHaveCount(0);

  const disponivel = produto.getByRole('switch', { name: 'Disponível: Batata frita' });
  await expect(disponivel).toBeChecked();
  await disponivel.click();
  await expect(produto.getByText('Esgotado')).toBeVisible();
  await expect(disponivel).not.toBeChecked();
});

test('preço inválido mostra aviso', async ({ page }) => {
  await entrarComo(page, 'gerente@bistro.exemplo');
  await page.goto('/painel/cardapio/produto/novo');
  await page.getByLabel('Nome', { exact: true }).fill('Teste');
  await page.getByLabel('Preço (R$)').fill('abc');
  await page.getByRole('button', { name: 'Salvar produto' }).click();
  await expect(page.getByText('Preço inválido. Use o formato 12,50')).toBeVisible();
});

test('garçom não abre a gestão do cardápio', async ({ page }) => {
  await entrarComo(page, 'garcom@cantina.exemplo');
  await page.goto('/painel/cardapio');
  await expect(page).toHaveURL(/\/painel$/);
});
