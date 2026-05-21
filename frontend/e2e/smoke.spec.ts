import { expect, test } from '@playwright/test';

const adminEmail = process.env.PLAYWRIGHT_ADMIN_EMAIL || 'admin@arma.com';
const adminPassword = process.env.PLAYWRIGHT_ADMIN_PASSWORD || 'Admin123!';

test('admin can log in and reach core operational pages', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(adminEmail);
  await page.getByLabel('Contraseña').fill(adminPassword);
  await page.getByRole('button', { name: /^iniciar sesión$/i }).click();

  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('link', { name: /operaciones/i })).toBeVisible();

  await page.getByRole('link', { name: /operaciones/i }).click();
  await expect(page).toHaveURL(/\/events/);
  await expect(page.getByText(/operaciones/i).first()).toBeVisible();

  await page.getByRole('link', { name: /personal/i }).click();
  await expect(page).toHaveURL(/\/users/);
  await expect(page.getByText(/personal/i).first()).toBeVisible();
});
