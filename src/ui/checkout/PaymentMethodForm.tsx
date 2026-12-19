import * as React from 'react';
import Button from '@mui/material/Button';
import { AnyPaymentMethod } from 'app/entities/paymentMethod';
import FormModal from 'ui/common/FormModal';
import { FormContextProvider } from 'components/Form/FormContext';
import { PaymentMethodsProvider } from 'pages/registration/PaymentMethods/PaymentMethodsContext';
import { PaymentMethodChoices } from 'pages/registration/PaymentMethods/PaymentMethodChoices';
import { useCreditCardContext } from 'pages/registration/PaymentMethods/CreditCardForm';

interface Props {
  isOpen: boolean;
  onSuccess: (paymentMethod: AnyPaymentMethod) => void;
  closeHandler: () => void;
}

const SaveCardButton: React.FC = () => {
  const { submit, loading, validate } = useCreditCardContext();

  const handleSave = React.useCallback(async () => {
    if (!validate()) await submit();
  }, [submit, validate]);

  return (
    <Button
      id="save-card-button"
      variant="contained"
      onClick={handleSave}
      disabled={loading}
      fullWidth
      sx={{ mt: 2 }}
    >
      Save Card
    </Button>
  );
};

// Providers are outside FormModal so they initialize once regardless of modal open/close state.
// This prevents the "Element already contains a Braintree iframe" error from re-initialization.
const PaymentMethodForm: React.FC<Props> = ({ isOpen, onSuccess, closeHandler }) => {
  return (
    <PaymentMethodsProvider onSuccess={onSuccess}>
      <FormContextProvider>
        <FormModal
          id='payment-method-form'
          title='Add Payment Method'
          isOpen={isOpen}
          closeHandler={closeHandler}
        >
          <PaymentMethodChoices saveCardAction={<SaveCardButton />} />
        </FormModal>
      </FormContextProvider>
    </PaymentMethodsProvider>
  );
};

export default PaymentMethodForm;
