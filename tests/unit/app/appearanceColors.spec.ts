/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Limit exceptions to the provider mark, print canvas or map palette that
// needs a fixed color. Surrounding controls must still follow the theme.
const exceptions: Record<string, RegExp> = {
  'ui/common/statusColors.ts': /board_member: .*#7b1fa2/,
  'ui/admin/rentals/rentalLabel.ts': /ctx\.fillStyle = "#(000000|ffffff)"/,
  'ui/toolCheckouts/locationKinds.ts': /#[a-f0-9]{6}/i,
  'ui/toolCheckouts/ShopColorField.tsx': /\["\d+", "\w+", "#/,
  'ui/auth/FirebaseAuthButtons.tsx': /fill="#/,
  'ui/member/GoogleDriveInviteButton.tsx': /fill="#/,
  'ui/member/SlackInviteButton.tsx': /fill='#/,
  'ui/documents/SignatureBlock.tsx': /background: "white"/,
  'ui/documents/Document.tsx': /background: "white"/,
  'pages/registration/PaymentMethods/PayPalForm.tsx': /color: 'gold'/,
  'pages/registration/PaymentMethods/VenmoForm.tsx': /bgcolor: '#008CFF'/,
  'pages/registration/PaymentMethods/CreditCardForm.scss': /\.card-brand\.|background: white;/,
};

it('keeps portal UI colors in the shared palette', () => {
  const root = join(__dirname, '../../../src');
  const matches: string[] = [];
  const literal = /(?:['":\s(]#(?:[\da-f]{6}(?:[\da-f]{2})?|[\da-f]{3,4})\b|\b(?:rgb|hsl)a?\(|(?:color|background|fill|stroke)[:=]\s*['"]?(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|gold)\b)/i;
  for (const entry of readdirSync(root, { recursive: true })) {
    const file = entry.toString().replace(/\\/g, '/');
    if (!/\.(tsx?|scss)$/.test(file) || file === 'app/theme.ts') continue;
    readFileSync(join(root, file), 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(?:\/\/|\*)/.test(line) || exceptions[file]?.test(line)) return;
      if (literal.test(line)) matches.push(file + ':' + (i + 1) + ' ' + line.trim());
    });
  }
  expect(matches).toEqual([]);
});
