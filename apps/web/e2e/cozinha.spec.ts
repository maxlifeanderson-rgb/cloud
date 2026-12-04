import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('pedido do garçom aparece na cozinha na hora e o pronto volta para o garçom', async ({ browser }, info) => {
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const prato = restaurante === 'cantina' ? 'Espaguete ao sugo' : 'Risoto de cogumelos';
  const opcoes = info.project.use;

  // Tela da cozinha aberta antes do pedido chegar.
  const cozinha = await (await browser.newContext(opcoes)).newPage();
  await entrarComo(cozinha, `cozinha@${restaurante}.exemplo`);
  await cozinha.getByRole('link', { name: 'Cozinha' }).click();
  await expect(cozinha.getByText('● Ao vivo')).toBeVisible();
  await cozinha.getByRole('tab', { name: 'Tudo' }).click();

  // Garçom lança e envia.
  const garcom = await (await browser.newContext(opcoes)).newPage();
  await entrarComo(garcom, `garcom@${restaurante}.exemplo`);
  await garcom.goto('/comandas');
  await garcom.getByRole('button', { name: 'Nova comanda avulsa' }).click();
  const titulo = await garcom.getByRole('heading', { name: /Sem mesa · Comanda \d+/ }).textContent();
  const numero = titulo!.match(/Comanda (\d+)/)![1];
  await garcom.getByRole('link', { name: 'Adicionar item' }).click();
  await garcom.getByLabel('Buscar produto').fill(prato.slice(0, 6));
  await garcom.getByRole('button', { name: new RegExp(prato) }).click();
  const dialogo = garcom.getByRole('dialog', { name: prato });
  await dialogo.getByPlaceholder('Ex.: sem cebola').fill('sem sal');
  await dialogo.getByRole('button', { name: /^Adicionar/ }).click();
  await garcom.getByRole('button', { name: 'Enviar (1)' }).click();
  const itens = garcom.getByRole('list', { name: 'Itens da comanda' });
  await expect(itens).toContainText('Na fila');

  // Chega sem recarregar a tela da cozinha.
  const pedido = (coluna: string) =>
    cozinha.getByRole('region', { name: coluna }).getByRole('article', { name: `Pedido Comanda ${numero}` });
  await expect(pedido('Novos')).toContainText(`1× ${prato}`);
  await expect(pedido('Novos')).toContainText('⚠ sem sal');

  // Na aba Bar o prato não aparece.
  await cozinha.getByRole('tab', { name: 'Bar' }).click();
  await expect(pedido('Novos')).toHaveCount(0);
  await cozinha.getByRole('tab', { name: 'Cozinha' }).click();

  await pedido('Novos').getByRole('button', { name: 'Começar preparo' }).click();
  await expect(pedido('Em preparo')).toBeVisible();
  await expect(itens).toContainText('Em preparo'); // garçom vê sem recarregar
  await pedido('Em preparo').getByRole('button', { name: 'Marcar pronto' }).click();
  await expect(pedido('Prontos')).toBeVisible();

  // Garçom vê "Pronto" e marca entregue; some da cozinha.
  await expect(itens).toContainText('Pronto');
  await garcom.getByRole('button', { name: 'Entregue', exact: true }).click();
  await expect(itens).toContainText('Entregue');
  await expect(pedido('Prontos')).toHaveCount(0);
});

test('garçom não entra na tela da cozinha', async ({ page }) => {
  await entrarComo(page, 'garcom@cantina.exemplo');
  await expect(page.getByRole('link', { name: 'Cozinha' })).toHaveCount(0);
  await page.goto('/cozinha');
  await page.waitForURL(/\/painel$/);
});
