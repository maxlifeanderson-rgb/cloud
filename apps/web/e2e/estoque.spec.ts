import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('gerente cadastra insumo, registra entrada, perda e contagem e monta a ficha técnica', async ({ page }, info) => {
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const produto = restaurante === 'cantina' ? 'Pudim' : 'Bruschetta';
  const insumo = `Teste ${info.project.name} ${Date.now()}`;

  await entrarComo(page, `gerente@${restaurante}.exemplo`);
  await page.getByRole('link', { name: 'Estoque' }).click();
  await page.getByRole('button', { name: 'Novo insumo' }).click();
  await page.getByLabel('Nome').fill(insumo);
  await page.getByLabel('Unidade').selectOption('kg');
  await page.getByLabel('Estoque mínimo').fill('4');
  await page.getByRole('button', { name: 'Salvar' }).click();

  const linha = page.getByRole('list', { name: 'Insumos' }).getByRole('link', { name: new RegExp(insumo) });
  await expect(linha).toContainText('0 kg');
  await expect(linha).toContainText('repor');
  await linha.click();

  await page.getByLabel('Quantidade (kg)').fill('5');
  await page.getByLabel(/Custo por kg/).fill('32,90');
  await page.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(page.getByText('Saldo atual')).toBeVisible();
  await expect(page.locator('section').first()).toContainText('5 kg');

  await page.getByRole('radio', { name: 'Perda' }).click();
  await page.getByLabel('Quantidade (kg)').fill('0,25');
  await page.getByLabel('Motivo').fill('venceu');
  await page.getByRole('button', { name: 'Registrar perda' }).click();
  await expect(page.locator('section').first()).toContainText('4,75 kg');

  await page.getByRole('radio', { name: 'Contagem' }).click();
  await page.getByLabel('Quantidade contada (kg)').fill('3,5');
  await page.getByRole('button', { name: 'Registrar contagem' }).click();
  await expect(page.locator('section').first()).toContainText('3,5 kg');
  await expect(page.getByText('hora de repor')).toBeVisible();
  const historico = page.getByRole('region', { name: 'Histórico' });
  await expect(historico.getByRole('listitem')).toHaveCount(3);
  await expect(historico).toContainText('R$ 32,90/kg');

  // Ficha técnica
  await page.getByRole('link', { name: 'Voltar' }).click();
  await page.getByRole('tab', { name: 'Fichas técnicas' }).click();
  await page.getByRole('link', { name: new RegExp(`^${produto}`) }).click();
  await page.getByRole('button', { name: 'Adicionar insumo' }).click();
  const ultima = page.getByRole('list', { name: 'Itens da ficha' }).getByRole('listitem').last();
  await ultima.getByLabel('Insumo').selectOption({ label: insumo });
  await ultima.getByLabel(/Qtd/).fill('0,08');
  await expect(page.getByText(`0,08 kg de ${insumo}`)).toBeVisible();
  await page.getByRole('button', { name: 'Salvar ficha' }).click();
  await page.getByRole('tab', { name: 'Fichas técnicas' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`^${produto}`) })).toContainText(`0,08 kg ${insumo}`);
});

test('caixa não entra no estoque', async ({ page }) => {
  await entrarComo(page, 'caixa@cantina.exemplo');
  await page.goto('/painel/estoque');
  await page.waitForURL(/\/painel$/);
});
