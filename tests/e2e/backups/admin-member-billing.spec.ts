import { test } from '@playwright/test';
import { checkMemberBilling } from '../fixtures/memberBilling';

test('Admin searches a member’s billing history', checkMemberBilling);
