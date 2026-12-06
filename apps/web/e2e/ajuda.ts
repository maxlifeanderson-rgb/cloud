import type { Page } from '@playwright/test';

// Usuários criados pelo seed (pnpm db:exemplo). Senha de todos: senha123.

/** Preenche e envia o formulário de login (sem esperar o resultado). */
export async function preencherLogin(page: Page, email: string, senha = 'senha123') {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/** Entra e espera o painel abrir. */
export async function entrarComo(page: Page, email: string, senha = 'senha123') {
  await preencherLogin(page, email, senha);
  await page.waitForURL(/\/painel$/);
}

/** Abre uma área pelo menu lateral (computador) ou pelos atalhos do painel (celular). */
export async function abrirArea(page: Page, nome: string) {
  await page.getByRole('link', { name: nome, exact: true }).first().click();
}
