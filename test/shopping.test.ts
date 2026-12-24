import { expect, test, type Page } from '@playwright/test';

async function fillAddress(page: Page) {
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('test@example.com');
  await page.getByLabel('Full name').fill('Test Shopper');
  await page.getByLabel('Address').fill('1-2-3 Umejima');
  await page.getByLabel('City').fill('Tokyo');
  await page.getByLabel('Postal code').fill('121-0816');
  await page.getByLabel('Country').fill('Japan');
  await page.getByLabel('Phone for the courier').fill('0312345678');
}

test('search, add to cart, check out and pay', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Search the store' });
  await search.fill('headphones');
  await page.getByRole('search').getByRole('link', { name: 'Long Haul headphones' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Long Haul headphones');
  await page.getByRole('button', { name: 'Small', exact: true }).first().click();
  await page.getByRole('button', { name: 'Add to cart: Long Haul headphones' }).click();
  await expect(page.getByRole('button', { name: 'Cart 1' })).toBeVisible();

  // The cart belongs to the visitor, not to the page.
  await page.reload();
  await page.getByRole('button', { name: 'Cart 1' }).click();
  const cart = page.getByRole('dialog', { name: 'Cart' });
  await expect(cart.getByText('Shipping is free on this order')).toBeVisible();
  await cart.getByRole('button', { name: 'One more Long Haul headphones' }).click();
  await expect(cart.getByText('$458').first()).toBeVisible();
  await cart.getByRole('button', { name: 'One less Long Haul headphones' }).click();
  await cart.getByRole('link', { name: 'Go to checkout' }).click();
  await expect(cart).toBeHidden();

  // An empty form must not make an order.
  await page.getByRole('button', { name: /Continue to payment/ }).click();
  await expect(page).toHaveURL(/checkout/);

  await fillAddress(page);
  await page.getByRole('button', { name: 'Continue to payment, $229' }).click();

  // A refused card keeps the visitor on the payment page.
  await page.getByRole('link', { name: 'Pay with a bad card' }).click();
  await expect(page.getByRole('alert')).toHaveText('Your card was declined.');
  await page.getByRole('link', { name: 'Pay', exact: true }).click();

  await expect(page).toHaveURL(/\/order\/.+/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paid. Packing it now.');
  await expect(page.getByRole('button', { name: 'Cart 0' })).toBeVisible();
});

test('leave the payment page, come back later and pay', async ({ page }) => {
  await page.goto('/product/big-talk-lipstick');
  await page.getByRole('button', { name: 'Add to cart: Big Talk lipstick' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Go to checkout' }).click();
  await fillAddress(page);
  await page.getByRole('button', { name: 'Continue to payment, $30' }).click();
  await expect(page.getByRole('heading', { name: 'Test payment page' })).toBeVisible();
  await page.goBack();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Order saved.');
  await expect(page.getByText('Your items are held for you until')).toBeVisible();
  await page.getByRole('button', { name: 'Pay $30' }).click();
  await page.getByRole('link', { name: 'Back to the shop' }).click();
  await page.getByRole('button', { name: 'Pay $30' }).click();
  await page.getByRole('link', { name: 'Pay', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paid. Packing it now.');
});

test('filters live in the address and the back button brings them back', async ({ page }) => {
  await page.goto('/products');
  const products = page.getByRole('main').getByRole('article');
  await expect(products).toHaveCount(12);

  await page.getByRole('complementary').getByRole('button', { name: /^Tech/ }).click();
  await expect(products).toHaveCount(2);
  await page.getByLabel('Sort by').selectOption('price-desc');
  await expect(page).toHaveURL(/category=tech&sort=price-desc/);
  await expect(products.first()).toContainText('Monolith speaker');

  await page.goBack();
  await page.goBack();
  await expect(products).toHaveCount(12);

  await page.getByLabel('Any price').fill('50');
  await expect(page).toHaveURL(/max=50/);
  await expect(products).toHaveCount(3);

  await page.goto('/products?q=spaceship');
  await expect(page.getByText('Nothing matches all of that.')).toBeVisible();
});

test('the cart number goes back when the server refuses', async ({ page }) => {
  await page.goto('/products?q=perfume');
  await expect(page.getByRole('button', { name: 'Cart 0' })).toBeVisible();
  await page.route('**/api/cart/items/*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fulfill({ status: 409, json: { error: 'This one is sold out.' } });
  });
  await page.getByRole('button', { name: 'Add: Amber Road perfume' }).click();
  // At once, before the answer.
  await expect(page.getByRole('button', { name: 'Cart 1' })).toBeVisible({ timeout: 500 });
  await expect(page.getByRole('alert')).toHaveText('This one is sold out.');
  await expect(page.getByRole('button', { name: 'Cart 0' })).toBeVisible();
});

test('quick clicks all count', async ({ page }) => {
  await page.goto('/products?q=lipstick');
  await page.getByRole('button', { name: 'Add: Big Talk lipstick' }).click();
  const more = page.getByRole('main').getByRole('button', { name: 'One more Big Talk lipstick' });
  for (let click = 0; click < 4; click++) await more.click();
  await expect(page.getByRole('button', { name: 'Cart 5' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cart 5' })).toBeVisible();
});

test('a lost connection shows a message and a way back', async ({ page }) => {
  await page.route('**/api/products?**', (route) => route.abort());
  await page.goto('/products');
  await expect(page.getByText('We cannot reach the store.')).toBeVisible({ timeout: 15_000 });
  await page.unroute('**/api/products?**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('article')).toHaveCount(12);
});

test('contact and newsletter forms are saved, and wrong addresses get an answer', async ({ page }) => {
  await page.goto('/contact');
  const form = page.getByRole('main');
  await form.getByLabel('Your name').fill('Test Shopper');
  await form.getByLabel('Email').fill('test@example.com');
  await form.getByLabel('Message').fill('Do you ship to Osaka?');
  await form.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('We have your message.')).toBeVisible();

  await page.getByLabel('New products by email').fill('test@example.com');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByText('You are on the list.')).toBeVisible();

  await page.goto('/product/not-a-product');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist');
});
