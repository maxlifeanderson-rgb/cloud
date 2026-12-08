import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('venda de balcão sai com senha, a cozinha chama e o letreiro mostra em destaque', async ({ browser }, info) => {
  test.skip(info.project.name === 'celular', 'letreiro e painel de senhas são telas de computador');
  const opcoes = info.project.use;

  // Cozinha: letreiro numa aba e painel interno em outra.
  const cozinha = await browser.newContext(opcoes);
  const letreiro = await cozinha.newPage();
  await entrarComo(letreiro, 'cozinha@bistro.exemplo');
  await letreiro.goto('/letreiro');
  await letreiro.getByRole('button', { name: /Ligar o letreiro/ }).click();
  await expect(letreiro.getByText('● ao vivo')).toBeVisible();

  const painel = await cozinha.newPage();
  await painel.goto('/cozinha');
  await painel.getByRole('link', { name: 'Senhas' }).click();
  await expect(painel.getByRole('heading', { name: 'Senhas' })).toBeVisible();
  await expect(painel.getByText('● Ao vivo')).toBeVisible();

  // Caixa: venda no balcão para a Ana Paula comer no local.
  const caixa = await (await browser.newContext(opcoes)).newPage();
  await entrarComo(caixa, 'caixa@bistro.exemplo');
  await caixa.goto('/caixa/balcao');
  await caixa.getByLabel('Nome do cliente').fill('Ana Paula');
  await expect(caixa.getByRole('radio', { name: 'Comer no local' })).toHaveAttribute('aria-checked', 'true');
  await caixa.getByLabel('Buscar produto').fill('Risoto');
  await caixa.getByLabel('Buscar produto').press('Enter');
  const janela = caixa.getByRole('dialog', { name: /Risoto/ });
  if (await janela.isVisible().catch(() => false)) await caixa.keyboard.press('Enter');
  await caixa.keyboard.press('F4');
  const titulo = await caixa.getByRole('heading', { name: /Cobrar Senha \d+ ·/ }).textContent();
  const senha = titulo!.match(/Senha (\d+)/)![1]!;

  // Painel interno: aparece em preparo sem recarregar.
  const cartao = (coluna: string) => painel.getByRole('region', { name: coluna }).getByRole('article', { name: `Senha ${senha}`, exact: true });
  await expect(cartao('Em preparo')).toContainText('Ana Paula');
  await expect(cartao('Em preparo')).toContainText('No local');
  await expect(letreiro.getByRole('region', { name: 'Preparando' }).getByText(senha, { exact: true })).toBeVisible();

  // Chamar: o letreiro mostra a senha grande com o primeiro nome.
  await cartao('Em preparo').getByRole('button', { name: 'Pronto e chamar' }).click();
  await expect(cartao('Prontas')).toContainText('Chamada há 0 min');
  const destaque = letreiro.getByRole('alert', { name: 'Senha chamada' });
  await expect(destaque).toContainText(senha);
  await expect(destaque).toContainText('Ana');
  await expect(destaque).not.toContainText('Paula');
  await expect(letreiro.getByLabel('Última senha chamada')).toHaveText(senha, { timeout: 15000 });

  // Cliente retirou: some do painel e do letreiro.
  await cartao('Prontas').getByRole('button', { name: 'Entregue' }).click();
  await expect(cartao('Prontas')).toHaveCount(0);
  await expect(letreiro.getByRole('region', { name: 'Pronto' }).getByText(senha, { exact: true })).toHaveCount(0);
});

test('garçom não abre o letreiro', async ({ page }) => {
  await entrarComo(page, 'garcom@cantina.exemplo');
  await page.goto('/letreiro');
  await page.waitForURL(/\/painel$/);
});
