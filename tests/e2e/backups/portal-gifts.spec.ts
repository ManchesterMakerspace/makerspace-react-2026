import { test } from '@playwright/test';
import { configureGiftAccess, signupGift, selfGift, assistedGift, sandboxPurchase } from '../fixtures/portalGifts';

// Synthetic bearer credentials must never be saved in browser artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.skip(process.env.GIFT_CERTIFICATES_ENABLED !== 'true', 'Use an enabled disposable gift test installation');
configureGiftAccess();

test('Redeem at registration', signupGift);
test('Buyer downloads and redeems their gift', selfGift);
test('Admin assists a recipient', assistedGift);
test('Sandbox gift purchase', sandboxPurchase);
