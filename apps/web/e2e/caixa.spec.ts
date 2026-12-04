import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('caixa abre, vende no balcão com conta dividida e troco, faz sangria e fecha', async ({ page }, info) => {
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const prato = restaurante === 'cantina' ? 'Espaguete ao sugo' : 'Risoto de cogumelos';
  const [metade, troco] = restaurante === 'cantina' ? ['18,45', '31,55'] : ['31,00', '19,00'];

  await entrarComo(page, `caixa@${restaurante}.exemplo`);
  await page.getByRole('link', { name: 'Caixa (PDV)' }).click();
  const abrir = page.getByRole('button', { name: 'Abrir caixa' });
  const vender = page.getByRole('button', { name: 'Venda no balcão' });
  await expect(abrir.or(vender)).toBeVisible();
  if (await abrir.isVisible()) {
    await page.getByLabel('Troco inicial').fill('100,00');
    await abrir.click();
  }

  // Venda no balcão: lança, envia e cobra.
  await vender.click();
  await page.getByLabel('Buscar produto').fill(prato.slice(0, 6));
  await page.getByRole('button', { name: new RegExp(prato) }).click();
  await page.getByRole('dialog', { name: prato }).getByRole('button', { name: /^Adicionar/ }).click();
  await page.getByRole('button', { name: 'Enviar (1)' }).click();
  await page.getByRole('link', { name: 'Cobrar' }).click();

  await expect(page.getByRole('checkbox', { name: /Taxa de serviço/ })).not.toBeChecked(); // balcão sem 10%
  await page.getByRole('button', { name: 'Mais pessoas' }).click();
  await expect(page.getByText(`2 pessoas · R$ ${metade} cada`)).toBeVisible();

  await page.getByRole('radio', { name: 'Pix' }).click();
  await expect(page.getByLabel('Valor')).toHaveValue(metade);
  await page.getByRole('button', { name: 'Adicionar pagamento' }).click();

  await page.getByRole('radio', { name: 'Dinheiro' }).click();
  await page.getByLabel('Recebido').fill('50,00');
  await expect(page.getByText(`Troco: R$ ${troco}`)).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar pagamento' }).click();
  await page.getByRole('button', { name: 'Concluir venda' }).click();
  await expect(page.getByRole('heading', { name: 'Venda concluída' })).toBeVisible();
  await expect(page.getByText(`Troco: R$ ${troco}`)).toBeVisible();
  await page.getByRole('link', { name: 'Voltar ao caixa' }).click();

  // Sangria
  await page.getByRole('button', { name: 'Sangria' }).click();
  await page.getByLabel('Valor').fill('10,00');
  await page.getByLabel('Motivo').fill('depósito no banco');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('region', { name: 'Resumo do caixa' })).toContainText('depósito no banco');

  // Fechamento: conta o que o sistema diz que tem.
  await page.getByRole('button', { name: 'Fechar caixa' }).click();
  const esperado = (await page.getByText(/Pelo sistema deveria ter/).locator('strong').textContent())!.replace(/^R\$\s/, '');
  await page.getByLabel('Dinheiro contado').fill(esperado);
  await expect(page.getByText('Bateu certinho')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar caixa' }).last().click();
  await expect(page.getByText('Caixa fechado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir caixa' })).toBeVisible();
});

test('garçom não vê o caixa', async ({ page }) => {
  await entrarComo(page, 'garcom@bistro.exemplo');
  await page.goto('/caixa');
  await page.waitForURL(/\/painel$/);
});
