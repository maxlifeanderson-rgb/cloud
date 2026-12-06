import { expect, test, type APIRequestContext } from '@playwright/test';
import type { CategoriaCardapio, ComandaDetalhe, MesaResposta } from '@erp/shared';
import { abrirArea, entrarComo } from './ajuda';

const API = 'http://localhost:3001';

const entrarNaApi = async (request: APIRequestContext, email: string) => {
  const login = await request.post(`${API}/auth/login`, { data: { email, senha: 'senha123' } });
  return { Authorization: `Bearer ${(await login.json()).token}` };
};

/** Gerente cria uma mesa e o garçom abre nela um pedido já enviado (pela API, para ir direto ao caixa). */
async function mesaComPedido(request: APIRequestContext, restaurante: string) {
  const gerente = await entrarNaApi(request, `gerente@${restaurante}.exemplo`);
  const numero = 500 + Math.floor(Math.random() * 9000);
  const livre = (await (await request.post(`${API}/mesas`, { headers: gerente, data: { numero } })).json()) as MesaResposta;
  const headers = await entrarNaApi(request, `garcom@${restaurante}.exemplo`);
  const cardapio = (await (await request.get(`${API}/cardapio`, { headers })).json()) as CategoriaCardapio[];
  const produto = cardapio.flatMap((c) => c.produtos).find((p) => p.disponivel && p.gruposAdicionais.length === 0)!;
  const comanda = (await (await request.post(`${API}/comandas`, { headers, data: { mesaId: livre.id } })).json()) as ComandaDetalhe;
  await request.post(`${API}/comandas/${comanda.id}/itens`, { headers, data: { produtoId: produto.id, quantidade: 2 } });
  await request.post(`${API}/comandas/${comanda.id}/enviar`, { headers });
  return { mesa: livre.numero, comanda: comanda.numero };
}

test('caixa trabalha só no teclado: balcão com conta dividida e troco, baixa de mesa, sangria e fechamento', async ({ page, request }, info) => {
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const prato = restaurante === 'cantina' ? 'Espaguete ao sugo' : 'Risoto de cogumelos';
  const [metade, troco] = restaurante === 'cantina' ? ['18,45', '31,55'] : ['31,00', '19,00'];

  await entrarComo(page, `caixa@${restaurante}.exemplo`);
  await abrirArea(page, 'Caixa (PDV)');
  const abrir = page.getByRole('button', { name: /Abrir caixa/ });
  const busca = page.getByLabel('Buscar mesa ou comanda');
  await expect(abrir.or(busca)).toBeVisible();
  if (await abrir.isVisible()) {
    await page.getByLabel('Troco inicial').fill('100,00');
    await page.keyboard.press('Enter');
  }
  await expect(busca).toBeFocused();

  // Venda no balcão: F2, busca, Enter adiciona, F4 cobra.
  await page.keyboard.press('F2');
  await expect(page.getByLabel('Buscar produto')).toBeFocused();
  await page.keyboard.type(prato.slice(0, 6));
  await page.keyboard.press('Enter');
  const janela = page.getByRole('dialog', { name: prato });
  if (await janela.isVisible().catch(() => false)) await page.keyboard.press('Enter');
  await expect(page.getByRole('complementary', { name: 'Pedido' })).toContainText(prato);
  await page.keyboard.press('F4');
  await expect(page).toHaveURL(/\/caixa\/cobrar\//);

  await expect(page.getByRole('checkbox', { name: /Taxa de serviço/ })).not.toBeChecked(); // balcão sem 10%
  await page.keyboard.press('F9');
  await expect(page.getByText(`2 pessoas · R$ ${metade} cada`)).toBeVisible();

  // Pessoa 1 no Pix, pessoa 2 em dinheiro com troco.
  await page.keyboard.press('F4');
  await expect(page.getByRole('radio', { name: 'Pix' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Valor', { exact: true })).toHaveValue(metade);
  await page.keyboard.press('Enter');
  await page.keyboard.press('F1');
  await page.keyboard.type('50,00');
  await expect(page.getByText(`Troco: R$ ${troco}`)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Concluir venda/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Venda concluída' })).toBeVisible();
  await expect(page.getByText(`Troco: R$ ${troco}`)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(busca).toBeVisible();

  // Baixa de mesa: digita o número da mesa, Enter, F2 (crédito), Enter, Enter.
  const { mesa } = await mesaComPedido(request, restaurante);
  await page.reload();
  await busca.fill(String(mesa));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: new RegExp(`Cobrar Mesa ${mesa} ·`) })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Taxa de serviço/ })).toBeChecked(); // mesa com 10%
  await page.keyboard.press('F2');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Venda concluída' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Sangria (F7)
  await expect(busca).toBeVisible();
  await page.keyboard.press('F7');
  await page.getByLabel('Valor').fill('10,00');
  await page.getByLabel('Motivo').fill('depósito no banco');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Resumo do caixa' })).toContainText('depósito no banco');

  // Fechamento (F9): conta o que o sistema diz que tem.
  await page.keyboard.press('F9');
  const esperado = (await page.getByText(/Pelo sistema deveria ter/).locator('strong').textContent())!.replace(/^R\$\s/, '');
  await page.getByLabel('Dinheiro contado').fill(esperado);
  await expect(page.getByText('Bateu certinho')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Caixa fechado.')).toBeVisible();
  await expect(abrir).toBeVisible();
});

test('garçom não vê o caixa', async ({ page }) => {
  await entrarComo(page, 'garcom@bistro.exemplo');
  await page.goto('/caixa');
  await page.waitForURL(/\/painel$/);
});
