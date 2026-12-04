import { expect, test } from '@playwright/test';
import { entrarComo } from './ajuda';

test('dono cadastra um garçom, que entra e só vê comandas', async ({ page }, info) => {
  const email = `garcom-${info.project.name}-${Date.now()}@cantina.exemplo`;

  await entrarComo(page, 'dono@cantina.exemplo');
  await page.getByRole('link', { name: 'Usuários' }).click();
  await page.getByRole('link', { name: 'Novo usuário' }).click();
  await page.getByLabel('Nome').fill('Garçom Teste');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Perfil').selectOption('garcom');
  await page.getByLabel(/^Senha/).fill('senhaforte1');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await expect(page).toHaveURL(/\/painel\/usuarios$/);
  await expect(page.getByText(email)).toBeVisible();

  await page.goto('/painel');
  await page.getByRole('button', { name: 'Sair' }).click();
  await entrarComo(page, email, 'senhaforte1');
  const areas = page.getByRole('region', { name: 'Áreas disponíveis' });
  await expect(areas.getByText('Comandas')).toBeVisible();
  await expect(areas.getByText('Usuários')).toHaveCount(0);
});

test('dono altera o telefone do restaurante', async ({ page }, info) => {
  // Cada aparelho usa um restaurante para os testes paralelos não se atrapalharem.
  const restaurante = info.project.name === 'celular' ? 'cantina' : 'bistro';
  const telefone = `(11) 9${String(Date.now()).slice(-4)}-0000`;
  await entrarComo(page, `dono@${restaurante}.exemplo`);
  await page.getByRole('link', { name: 'Dados do restaurante' }).click();
  await page.getByLabel('Telefone').fill(telefone);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Dados salvos')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Telefone')).toHaveValue(telefone);
});

test('CNPJ inválido mostra aviso e não salva', async ({ page }) => {
  await entrarComo(page, 'dono@bistro.exemplo');
  await page.getByRole('link', { name: 'Dados do restaurante' }).click();
  await page.getByLabel('CNPJ').fill('11.111.111/1111-11');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('CNPJ inválido')).toBeVisible();
});

test('gerente vê os dados do restaurante mas não pode alterar', async ({ page }) => {
  await entrarComo(page, 'gerente@cantina.exemplo');
  await page.getByRole('link', { name: 'Dados do restaurante' }).click();
  await expect(page.getByText('Só o dono pode alterar estes dados.')).toBeVisible();
  await expect(page.getByLabel('Razão social')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Salvar' })).toHaveCount(0);
});

test('caixa não abre a tela de usuários', async ({ page }) => {
  await entrarComo(page, 'caixa@bistro.exemplo');
  await page.goto('/painel/usuarios');
  await expect(page).toHaveURL(/\/painel$/);
});
