import * as React from "react";
import { useNavigate } from 'react-router-dom';

import Grid from "@mui/material/Grid";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stepper from "@mui/material/Stepper";
import Step from "@mui/material/Step";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import StepLabel from "@mui/material/StepLabel";

import PaymentMethodsContainer from "ui/checkout/PaymentMethodsContainer";
import CartList from "./CartList";
import ErrorMessage from "ui/common/ErrorMessage";
import { buildProfileRouting } from "../member/utils";
import { useAuthState } from "../reducer/hooks";
import { useCartState, useEmptyCart } from "ui/checkout/cart";
import { AnyPaymentMethod } from "app/entities/paymentMethod";

const steps = [
  "Select a payment method",
  "Review and confirm purchase"
]

const CheckoutPage: React.FC = () => {
  const { item } = useCartState();
  const emptyCart = useEmptyCart()
  const navigate = useNavigate();
  const { currentUser: { id: currentUserId } } = useAuthState();

  // Redirect to profile if theres nothing in the cart
  React.useEffect(() => {
    !item && navigate(buildProfileRouting(currentUserId))
    return emptyCart;
  }, []);

  const [paymentMethod, setPaymentMethod] = React.useState<AnyPaymentMethod>();
  const [activeStep, setActiveStep] = React.useState(0);
  const [paymentMethodError, setPaymentMethodError] = React.useState<string>();

  const onSelect = React.useCallback((paymentMethod: AnyPaymentMethod) => {
    setPaymentMethod(paymentMethod);
    setPaymentMethodError(undefined);
  }, []);

  const onNext = React.useCallback(() => {
    if (!paymentMethod) {
      setPaymentMethodError("Please select a payment method");
      return;
    }
    setActiveStep(1);
  }, [paymentMethod]);

  const onBack = React.useCallback(() => {
    setActiveStep(0);
  }, []);

  return (
    <Grid container justifyContent="center" spacing={2}>
      <Grid size={{ xs: 12, sm: 10 }}>
        <Stepper activeStep={activeStep} alternativeLabel>
          {steps.map(label => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
      </Grid>
      <Grid size={{ xs: 12, sm: 10 }}>
        {activeStep === 0 && (
          <Card>
            <CardContent>
              <PaymentMethodsContainer
                paymentMethodToken={paymentMethod && paymentMethod.id}
                onPaymentMethodChange={onSelect}
              />
              <Typography variant="body2" sx={{ mt: 2 }}>
                *The payment method used when creating a subscription will be the default payment method used for
                subscription payments unless changed through Settings.
              </Typography>
              {paymentMethodError && <ErrorMessage error={paymentMethodError} />}
            </CardContent>
          </Card>
        )}

        {activeStep === 1 && <CartList paymentMethod={paymentMethod} onBack={onBack} />}
      </Grid>

      <Grid size={{ xs: 12, sm: 10 }}>
        {activeStep === 0 && (
          <Button variant="contained" color="primary" onClick={onNext} id="checkout-page-next">
            Next
          </Button>
        )}
      </Grid>
    </Grid>
  );
};

export default CheckoutPage;
