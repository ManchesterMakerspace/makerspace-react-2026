import { test } from '@playwright/test';
import { checkGiftRenewal, checkHeldGift } from '../fixtures/giftRenewal';

test('Admin redeems an individual gift certificate', checkGiftRenewal);
test('First fob releases a held gift certificate', checkHeldGift);
