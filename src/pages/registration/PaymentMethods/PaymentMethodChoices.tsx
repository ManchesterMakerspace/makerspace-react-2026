import * as React from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import { RadioGroup } from 'components/Form/inputs/RadioGroup';
import { useFormContext } from 'components/Form/FormContext';
import LoadingOverlay from 'ui/common/LoadingOverlay';
import { usePaymentMethodsContext } from './PaymentMethodsContext';
import { CreditCardForm, useCreditCardContext } from './CreditCardForm';
import { PayPalForm, usePayPalContext } from './PayPalForm';
import { VenmoForm, useVenmoContext } from './VenmoForm';
import { PaymentType, paymentTypeFieldName } from './constants';

interface PaymentOptionProps {
  label: string;
  type: PaymentType;
  action?: React.ReactNode;
  children: React.ReactNode;
}

// Keep provider frames mounted when switching options or changing appearance.
// The entire header label selects its radio. Independent actions stay outside the label.
const PaymentOption = ({ type, label, action, children }: PaymentOptionProps) => {
  const { values } = useFormContext();
  const selected = values[paymentTypeFieldName] === type;
  const id = React.useId();
  return (
    <Paper variant="outlined" sx={{ mb: 1, minWidth: 0, borderColor: selected ? 'primary.main' : 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1, bgcolor: selected ? 'action.selected' : 'action.hover' }}>
        <FormControlLabel
          sx={{ flex: 1, m: 0, minHeight: 48 }}
          value={type}
          label={label}
          control={<Radio slotProps={{ input: { 'aria-controls': id } }} />}
        />
        {action}
      </Box>
      <Box id={id} hidden={!selected} sx={{ p: { xs: 1, sm: 2 } }}>{children}</Box>
    </Paper>
  );
};

interface Props {
  savedMethods?: React.ReactNode;
  refreshAction?: React.ReactNode;
  loadingMethods?: boolean;
  saveCardAction?: React.ReactNode;
}

export const PaymentMethodChoices = ({ savedMethods, refreshAction, loadingMethods, saveCardAction }: Props) => {
  const { values } = useFormContext();
  const type = values[paymentTypeFieldName];
  const { loading, braintreeClient } = usePaymentMethodsContext();
  const { loading: cardLoading } = useCreditCardContext();
  const { loading: paypalLoading } = usePayPalContext();
  const { loading: venmoLoading } = useVenmoContext();
  return (
    <RadioGroup aria-label="Payment type" fieldName={paymentTypeFieldName}
      defaultValue={savedMethods ? PaymentType.Existing : PaymentType.CreditCard}>
      <>
        {(loading || (braintreeClient && (cardLoading || paypalLoading || venmoLoading)) || loadingMethods) &&
          <LoadingOverlay id={savedMethods ? 'payment-method-form' : 'add-payment-method'} />}
        {savedMethods && (
          <PaymentOption type={PaymentType.Existing} label="Saved Payment Methods" action={refreshAction}>
            {savedMethods}
          </PaymentOption>
        )}
        <PaymentOption type={PaymentType.CreditCard} label="Debit or Credit Card">
          <CreditCardForm active={type === PaymentType.CreditCard} />
          {saveCardAction}
        </PaymentOption>
        <PaymentOption type={PaymentType.PayPal} label="PayPal">
          <PayPalForm active={type === PaymentType.PayPal} />
        </PaymentOption>
        <PaymentOption type={PaymentType.Venmo} label="Venmo">
          <VenmoForm active={type === PaymentType.Venmo} />
        </PaymentOption>
      </>
    </RadioGroup>
  );
};
