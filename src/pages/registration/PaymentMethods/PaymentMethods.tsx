import * as React from 'react';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import RefreshIcon from '@mui/icons-material/Refresh';

import { listPaymentMethods, isApiErrorResponse } from 'makerspace-ts-api-client';

import useReadTransaction from 'ui/hooks/useReadTransaction';
import PaymentMethodComponent from 'ui/checkout/PaymentMethod';
import LoadingOverlay from 'ui/common/LoadingOverlay';
import { useSearchQuery } from 'hooks/useSearchQuery';
import { useFormContext } from 'components/Form/FormContext';
import { RadioGroup } from 'components/Form/inputs/RadioGroup';
import { PaymentMethodChoices } from './PaymentMethodChoices';
import ErrorMessage from 'ui/common/ErrorMessage';
import {
  paymentMethodQueryParam,
  PaymentType,
  paymentTypeFieldName,
  selectedFieldName,
} from './constants';

export const PaymentMethods: React.FC = () => {
  const { values, setValue } = useFormContext();
  const emptyParams = React.useMemo(() => ({}), []);
  const { isRequesting, response, refresh, error } = useReadTransaction(listPaymentMethods, emptyParams);
  // Deduplicate by id — guards against stale Redux state producing repeated entries
  const rawPaymentMethods = !isApiErrorResponse(response) && response?.data || [];
  const paymentMethods = rawPaymentMethods.filter(
    (pm, i, arr) => arr.findIndex(p => p.id === pm.id) === i
  );

  const { priorPaymentMethod } = useSearchQuery({ priorPaymentMethod: paymentMethodQueryParam });
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = React.useState<string>(priorPaymentMethod);

  // Update the selection when the list of payment methods finishes loading
  React.useEffect(() => {
    if (!isRequesting) {
      if (!!paymentMethods.length) {
        const foundMethod = selectedPaymentMethodId && paymentMethods.find(pm => pm.id === selectedPaymentMethodId) || paymentMethods[0];
        setSelectedPaymentMethodId(foundMethod.id);
        setValue(paymentTypeFieldName, PaymentType.Existing);
      } else {
        values[paymentTypeFieldName] === PaymentType.Existing && setValue(paymentTypeFieldName, PaymentType.CreditCard);
      }
    }
  }, [isRequesting]);

  // Refresh payment methods and reset the selection if the URL param changes.
  // This happens when 3P payment forms (PayPal, Venmo) successfully create a
  // new payment method outside of this workflow.
  React.useEffect(() => {
    if (priorPaymentMethod && priorPaymentMethod !== selectedPaymentMethodId) {
      refresh();
      setSelectedPaymentMethodId(priorPaymentMethod);
    }
  }, [priorPaymentMethod]);

  return (
    <PaymentMethodChoices
      loadingMethods={isRequesting}
      refreshAction={
        <Tooltip title="Refresh payment methods">
          <IconButton size="small" onClick={() => refresh()} aria-label="Refresh payment methods" disabled={isRequesting}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      }
      savedMethods={
        error ? (
          <ErrorMessage error={error} />
        ) : paymentMethods.length ? (
          <RadioGroup
            aria-label="Payment Method"
            fieldName={selectedFieldName}
            value={selectedPaymentMethodId}
            onChange={setSelectedPaymentMethodId}
          >
            {paymentMethods.map(paymentMethod => (
              <FormControlLabel
                classes={{ label: 'flex' }}
                key={paymentMethod.id}
                value={paymentMethod.id}
                label={<PaymentMethodComponent {...paymentMethod} id={`select-payment-method-${paymentMethod.id}`} />}
                control={<Radio color="secondary" />}
              />
            ))}
          </RadioGroup>
        ) : (isRequesting ? <LoadingOverlay contained /> : 'No payment methods on file')
      }
    />
  );
};
