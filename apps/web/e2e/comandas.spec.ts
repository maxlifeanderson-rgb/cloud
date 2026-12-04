import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('garçom lança pedido com adicional obrigatório, envia e pede a conta', async ({ page }, info) => {
  // Cada aparelho usa um restaurante para os testes paralelos não se atrapalharem.
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const prato = restaurante === 'cantina' ? 'Filé à parmegiana' : 'Salmão grelhado';
  const grupo = restaurante === 'cantina' ? 'Acompanhamento' : 'Ponto';
  const opcao = restaurante === 'cantina' ? 'Purê de batata' : 'Ao ponto';

  await entrarComo(page, `garcom@${restaurante}.exemplo`);
  await page.getByRole('link', { name: 'Comandas' }).click();
  await expect(page.getByRole('button', { name: 'Mesa 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nova comanda avulsa' }).click();
  await expect(page.getByRole('heading', { name: /Sem mesa · Comanda \d+/ })).toBeVisible();

  // Prato com escolha obrigatória
  await page.getByRole('link', { name: 'Adicionar item' }).click();
  await page.getByLabel('Buscar produto').fill(prato.slice(0, 6));
  await page.getByRole('button', { name: new RegExp(prato) }).click();
  const dialogo = page.getByRole('dialog', { name: prato });
  await dialogo.getByRole('button', { name: /^Adicionar/ }).click();
  await expect(dialogo.getByText(`Escolha pelo menos 1 em "${grupo}"`)).toBeVisible();
  await dialogo.getByLabel(opcao).check();
  await dialogo.getByPlaceholder('Ex.: sem cebola').fill('caprichar');
  await dialogo.getByRole('button', { name: 'Aumentar' }).click();
  await dialogo.getByRole('button', { name: /^Adicionar/ }).click();

  const itens = page.getByRole('list', { name: 'Itens da comanda' });
  await expect(itens).toContainText(`2× ${prato}`);
  await expect(itens).toContainText(`+ ${opcao}`);
  await expect(itens).toContainText('Obs.: caprichar');
  await expect(itens).toContainText('Não enviado');

  await page.getByRole('button', { name: 'Enviar (1)' }).click();
  await expect(itens).toContainText('Na fila');
  await expect(page.getByRole('button', { name: 'Enviar (0)' })).toBeDisabled();

  await page.getByRole('button', { name: 'Pedir a conta' }).click();
  await expect(page.getByText(/Conta pedida · Garçom/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Adicionar item' })).toHaveCount(0);
});

test('garçom abre mesa livre tocando nela', async ({ page }, info) => {
  const restaurante = info.project.name === 'celular' ? 'bistro' : 'cantina';
  await entrarComo(page, `garcom@${restaurante}.exemplo`);
  await page.goto('/comandas');
  const livre = page.getByRole('button', { name: /^Mesa \d+$/ }).filter({ hasText: 'Livre' }).first();
  const numero = (await livre.getAttribute('aria-label'))!.replace('Mesa ', '');
  await livre.click();
  await expect(page.getByRole('heading', { name: new RegExp(`Mesa ${numero} · Comanda`) })).toBeVisible();
});
