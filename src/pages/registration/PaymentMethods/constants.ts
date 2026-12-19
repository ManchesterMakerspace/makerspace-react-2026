import { CollectionOf } from 'app/interfaces';
import { theme as lightTheme } from 'app/theme';

const formPrefix = 'credit-card-form';

export enum EmittedBy {
  Number = 'number',
  Cvv = 'cvv',
  ExpirationDate = 'expirationDate',
  ExpirationMonth = 'expirationMonth',
  ExpirationYear = 'expirationYear',
  PostalCode = 'postalCode',
  CardholderName = 'cardholderName',
}

export enum PaymentType {
  CreditCard = 'CREDIT',
  PayPal = 'PAYPAL',
  Venmo = 'VENMO',
  Existing = 'EXISTING'
}

export const paymentMethodQueryParam = 'token';
export const paymentTypeFieldName = 'newPaymentMethodSelection';
export const selectedFieldName = 'paymentMethodSelection';
export const paypalValidation = 'paypalValidation';
export const venmoValidation = 'venmoValidation';

export const validatePaymentMethods = (validateCC: () => CollectionOf<string>) => (values: CollectionOf<any>) => {
  switch (values[paymentTypeFieldName]) {
    case PaymentType.Existing:
      return !values[selectedFieldName] && { [selectedFieldName]: 'Select or create a payment method to continue' };
    case PaymentType.PayPal:
      return { [paypalValidation]: 'Link your PayPal account or select it from existing to continue' };
    case PaymentType.Venmo:
      return { [venmoValidation]: 'Link your Venmo account or select it from existing to continue' };
    case PaymentType.CreditCard:
      return validateCC();
  }
};

export const handleSubmit = (setSearch: (
  queryParms: CollectionOf<string>) => void,
  submitCC: () => void,
) => ({ values }: CollectionOf<any>) => {
  const isCC = values[paymentTypeFieldName] === PaymentType.CreditCard;
  if (values[paymentTypeFieldName] === PaymentType.Existing) {
    setSearch({ [paymentMethodQueryParam]: values[selectedFieldName] });
    return true;
  }

  return !isCC || submitCC();
};

export const CreditCardFields = {
  [EmittedBy.CardholderName]: {
    label: 'Cardholder Name',
    name: `${formPrefix}-name`,
    placeholder: 'Old MacDonald'
  },
  [EmittedBy.Number]: {
    label: 'Credit or debit card number',
    name: `${formPrefix}-cardNumber`,
    placeholder: '4111 1111 1111 1111',
    required: true
  },
  [EmittedBy.Cvv]: {
    label: 'Security code',
    name: `${formPrefix}-csv`,
    placeholder: '123',
    required: true
  },
  [EmittedBy.ExpirationDate]: {
    label: 'Expiration date',
    name: `${formPrefix}-expirationDate`,
    placeholder: 'MM/YYYY',
    required: true
  },
  [EmittedBy.PostalCode]: {
    label: 'Postal Code',
    name: `${formPrefix}-zipcode`,
    placeholder: '90210',
    required: true
  }
};

// Braintree reads these values once when it creates its cross-origin frames.
// Keep opaque light field wells in both modes so entered card data survives a switch.
const hostedPalette = lightTheme.palette;
export const hostedFieldStyles = {
  'input': {
    color: hostedPalette.text.primary,
    'font-size': '16px',
    'font-family': lightTheme.typography.fontFamily,
    'line-height': '3'
  },
  'input.invalid': {
    color: hostedPalette.error.main
  },
  '::-webkit-input-placeholder': {
    color: hostedPalette.text.secondary
  },
  ':-moz-placeholder': {
    color: hostedPalette.text.secondary
  },
  '::-moz-placeholder': {
    color: hostedPalette.text.secondary
  },
  ':-ms-input-placeholder': {
    color: hostedPalette.text.secondary
  },
  'input::-ms-clear': {
    opacity: '0'
  }
};
