import * as React from 'react';
import Typography from '@mui/material/Typography';
import Box from "@mui/material/Box";

import { CreditCard, PayPalAccount } from 'makerspace-ts-api-client';
import { VenmoAccount } from 'app/entities/paymentMethod';

export interface Props extends Partial<CreditCard>, Partial<PayPalAccount>, Partial<VenmoAccount> {}

export const isCurrentCardExpiration = (
  expirationMonth?: number,
  expirationYear?: number,
  now: Date = new Date()
): boolean =>
  Number(expirationMonth) === now.getMonth() + 1 &&
  Number(expirationYear) === now.getFullYear();

export const formatCardExpiration = (expirationMonth?: number, expirationYear?: number): string | undefined => {
  if (expirationMonth == null || expirationYear == null) return undefined;
  return `${String(expirationMonth).padStart(2, '0')}/${expirationYear}`;
};

const PaymentMethodComponent: React.FC<Props> = (props: Props) => {
  const {
    cardType,
    last4,
    expirationMonth,
    expirationYear,
    imageUrl,
    email,
    username,
    id
  } = props;
  const [failedImage, setFailedImage] = React.useState<string>();
  const expiration = formatCardExpiration(expirationMonth, expirationYear);
  const expiresThisMonth = isCurrentCardExpiration(expirationMonth, expirationYear);

  let description: React.ReactNode;
  if (cardType) {
    description = (
      <>
        {cardType} ending in {last4}
        {expiration && (
          <>
            {' · Expires '}
            <Box
              component='span'
              data-payment-method-expiration={expiration}
              sx={expiresThisMonth ? { color: 'error.main', fontWeight: 700 } : undefined}
            >
              {expiration}
            </Box>
          </>
        )}
      </>
    );
  } else if (username) {
    description = `Venmo account @${username}`;
  } else if (email) {
    description = `PayPal account ${email}`;
  } else {
    description = 'PayPal account (no email on file)';
  }

  return (
    <Box component="span" sx={{
      display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', p: 1,
      border: 1, borderColor: 'secondary.light', borderRadius: 1, minWidth: 0,
    }}>
      {imageUrl && failedImage !== imageUrl && (
        <Box component="img" src={imageUrl} alt="" onError={() => setFailedImage(imageUrl)}
          sx={{ bgcolor: 'common.white', borderRadius: 1, p: 0.5, width: 44, height: 28, objectFit: 'contain' }} />
      )}
      <Typography component="span" variant="body1" id={id} sx={{ flex: '1 1 10rem', minWidth: 0, overflowWrap: 'anywhere' }}>
        {description}
      </Typography>
    </Box>
  );
};

export default PaymentMethodComponent;
