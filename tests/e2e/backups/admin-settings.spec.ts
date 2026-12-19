import { registerAdminSmokeBackups } from '../fixtures/adminSmokeBackups';

import { test } from '@playwright/test';
import { manageWelcomePiStation } from '../fixtures/welcomepiStations';

registerAdminSmokeBackups('admin-settings');
test('WelcomePi station provisioning', async ({ page }) => manageWelcomePiStation(page));
