import { Page, expect } from '@playwright/test';
import { CreditCard } from '../fixtures/testData';

const FRAMES = {
  number:         'braintree-hosted-field-number',
  expirationDate: 'braintree-hosted-field-expirationDate',
  cvv:            'braintree-hosted-field-cvv',
  postalCode:     'braintree-hosted-field-postalCode',
  cardholderName: 'braintree-hosted-field-cardholderName',
};

export class PaymentPage {
  constructor(private page: Page) {}

  // ── Subscription creation flow ────────────────────────────────────────────

  async selectCreditCard(): Promise<void> {
    const card = this.page.getByRole('radio', { name: 'Debit or Credit Card', exact: true });
    // Wait for the step to mount before checking its overlay. Loading saved
    // methods can set the initial selection while the hosted fields mount.
    await expect(card).toBeVisible();
    await expect(this.page.locator('#payment-method-form-loading')).toBeHidden({ timeout: 90_000 });
    await card.check();
    await expect(card).toBeChecked();
  }

  async openAddNewPaymentMethod(): Promise<void> {
    await expect(this.page.locator('#get-payment-methods-loading')).toBeHidden();
    await this.page.getByRole('button', { name: 'Add New Payment Method' }).click();
  }

  async waitForCreditCardForm(): Promise<void> {
    // Braintree hosted field iframes initialize asynchronously — 90s for sandbox.
    await this.page.waitForSelector(
      `iframe[name="${FRAMES.number}"]`,
      { state: 'visible', timeout: 90_000 }
    );
  }

  async saveCard(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save Card' }).click();
    await this.page.waitForTimeout(1000);
  }

  // ── Shared CC form fill ───────────────────────────────────────────────────

  private async fillFrame(frameName: string, label: string, value: string): Promise<void> {
    const frame = this.page.frameLocator(`iframe[name="${frameName}"]`);
    const input = frame.getByRole('textbox', { name: label });
    await input.waitFor({ state: 'visible', timeout: 15_000 });
    await input.click();
    await input.fill(value);
  }

  async fillCreditCard(card: CreditCard): Promise<void> {
    await this.fillFrame(FRAMES.number,         'Credit Card Number', card.number);
    await this.fillFrame(FRAMES.expirationDate, 'Expiration Date',    card.expiration);
    await this.fillFrame(FRAMES.cvv,            'CVV',                card.csv);
    await this.fillFrame(FRAMES.cardholderName, 'Cardholder Name',    card.name);
    await this.fillFrame(FRAMES.postalCode,     'Postal Code',        card.postalCode);
  }

  // ── Dues payment flow ─────────────────────────────────────────────────────

  async selectSavedVisa(): Promise<void> {
    await this.page.getByRole('radio', { name: /visa/i }).first().check();
  }

  async paySelectedDues(): Promise<void> {
    await this.page.getByRole('button', { name: 'Pay Selected Dues' }).click();
  }

  async submitPayment(): Promise<void> {
    await this.page.getByRole('button', { name: 'Submit Payment' }).click();
  }

  async confirmPayment(): Promise<void> {
    await this.page.getByRole('button', { name: 'Confirm' }).click();
  }

  async confirmPaymentAndWaitForReceipt(): Promise<void> {
    // Register before clicking so fast responses cannot be missed. Match error
    // responses too, so a rejection fails here rather than as a receipt timeout.
    const [response] = await Promise.all([
      this.page.waitForResponse(response =>
        new URL(response.url()).pathname === '/api/billing/transactions' &&
        response.request().method() === 'POST', { timeout: 60_000 }),
      this.confirmPayment(),
    ]);
    expect(response.status(), 'Rental payment must succeed').toBe(200);
    const transaction = await response.json();
    expect(transaction.invoice?.id, 'Payment response must identify the paid invoice').toBeTruthy();
    await expect(this.page).toHaveURL(url =>
      url.pathname === `/checkout/receipt/${transaction.invoice.id}`, { timeout: 30_000 });
    await expect(this.page.getByRole('heading', { name: 'Thank you for your purchase!' }))
      .toBeVisible();
    await expect(this.page.getByRole('button', { name: 'Return to profile' })).toBeVisible();
  }

  async returnToProfile(): Promise<void> {
    const returnBtn = this.page.getByRole('button', { name: 'Return to profile' });
    await returnBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await returnBtn.click();
    await this.page.waitForLoadState('networkidle', { timeout: 15_000 });
  }
}
