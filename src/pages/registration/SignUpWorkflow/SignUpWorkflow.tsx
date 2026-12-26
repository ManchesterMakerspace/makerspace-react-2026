// @ts-nocheck
// MemberForm. Creates member on submit, logs in and proceeds to agreement step
// Agreement step shows collapsed code of conduct and visible member agreement and requires checkbox + esign. proceeds to selecting a membership option
// MembershipSelect has 2 columns: Membership Select (select component) | discount (code or checkbox) - Can 10% discount be a standard resource we can query?
//      - Maybe we should make a "DiscountCode" model that would map the 10% discount (name, amount, amount type (percent or dollars), requirement statement)
//      - Need to verify we can add these post subscription creation.
//      - We can fake it for now... A specific code === 10% discount?
// MembershipSelect proceeds to payment method. Select the method, Acknowledge subscription and payment method if applicable
// ReviewStep is last that goes over everything, allows to return to membership and payment step to change selection
// New signup completion goes to Home; existing membership changes return to the profile.

import * as React from "react";
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Alert, FormControlLabel, LinearProgress, Paper, Radio, RadioGroup } from '@mui/material';
import { useSignupGifts } from 'ui/gifts/hooks';
import { useCapabilities } from 'app/permissions';
import { clearGift, scannedGift } from 'app/giftScan';
import { creditMessage, RedemptionPanel } from 'ui/gifts/RedeemGift';
import { allowsGift } from 'ui/member/renewalReasons';
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Stepper from "@mui/material/Stepper";
import Step from "@mui/material/Step";
import Button from "@mui/material/Button";
import StepLabel from "@mui/material/StepLabel";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import MobileStepper from "@mui/material/MobileStepper";
import { useTheme } from "@mui/material/styles";

import { isApiErrorResponse, Member, message } from "makerspace-ts-api-client";
import { AgreementStep } from "./AgreementStep";
import { MemberInfoStep } from "./MemberInfoStep";
import { MembershipSelectStep } from "./MembershipSelectStep";
import { PaymentStep } from "./PaymentStep";
import { ReviewStep } from "./ReviewStep";
import { BeforeLeave, SignUpContextProvider, useAllowLeave } from "./SignUpContext";
import { useFormContext } from "components/Form/FormContext";
import { useSearchQuery } from "hooks/useSearchQuery";
import { paymentMethodQueryParam } from "../PaymentMethods";
import { useAuthState } from "ui/reducer/hooks";
import { ToastStatus, useToastContext } from "components/Toast/Toast";
import { Routing } from "app/constants";
import { buildNewMemberHomeRoute, buildProfileRouting } from "ui/member/utils";
import Link from "@mui/material/Link";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import { invoiceOptionParam, noneInvoiceOption } from "../MembershipOptions/constants";
import { DisplayedFeedbackProvider } from "components/Feedback/DisplayedFeedback";
import { SignUpFeedbackNotification } from "./SignUpFeedbackNotification";
import { ProviderSourcePrompt } from './ProviderSourcePrompt';

interface Step {
  label: string;
  component?: React.ComponentType;
}

// An invited second adult only creates an account and signs the agreement: joining the household is free, so there is no
// membership or payment to choose, and the workflow ends on the page that joins them to the household.
const getSteps = (requiresPayment: boolean = true, invitedToHousehold: boolean = false): Step[] => [
  {
    label: "Basic Info",
    component: MemberInfoStep
  },
  {
    label: "Agreements",
    component: AgreementStep
  },
  ...invitedToHousehold ? [] : [{
    label: "Membership",
    component: MembershipSelectStep
  }],
  ...requiresPayment && !invitedToHousehold ? [
    {
      label: "Payment",
      component: PaymentStep
    },
    {
      label: "Review",
      component: ReviewStep
    }
  ] : [],
];

export const SignUpWorkflow: React.FC = () => (
  <DisplayedFeedbackProvider>
    <SignUpFeedbackNotification />
    <SignUpWorkflowContent />
  </DisplayedFeedbackProvider>
);

const SignUpWorkflowContent: React.FC = () => {
  const { currentUser, isRequesting } = useAuthState();
  const { current: authLoadingOnMount } = React.useRef(isRequesting);
  // Capture once, before signing the agreement or refreshing the paid member.
  const { current: isNewMember } = React.useRef(!currentUser.memberContractOnFile || currentUser.status === "pending");
  const {
    invoiceOptionId: invoiceOptionIdParam,
    paymentMethodId: paymentMethodIdParam,
    householdInvite
  } = useSearchQuery({
    invoiceOptionId: invoiceOptionParam,
    paymentMethodId: paymentMethodQueryParam,
    householdInvite: "householdInvite"
  });
  const invitedToHousehold = !!householdInvite;
  const gifts = useSignupGifts(useCapabilities().canManageBilling);
  const hasScan = scannedGift() !== undefined && !invitedToHousehold;
  const [giftSelected, setGiftSelected] = React.useState(hasScan);
  const offerGift = !invitedToHousehold && gifts.data && allowsGift(currentUser);
  const useGift = offerGift && giftSelected;
  const completionDestination = invitedToHousehold
    ? Routing.HouseholdJoin
    : isNewMember ? buildNewMemberHomeRoute() : buildProfileRouting(currentUser.id);

  const skipPaymentSteps = invoiceOptionIdParam === noneInvoiceOption.id;
  const steps = getSteps(!skipPaymentSteps && !useGift, invitedToHousehold);
  const stepOrder = steps.map(step => step.component);

  const determineStartStep = React.useCallback((): number => {
    if (currentUser?.id) {
      const { memberContractOnFile } = currentUser
      if (!memberContractOnFile) return stepOrder.indexOf(AgreementStep);
      if (hasScan || !invoiceOptionIdParam) return stepOrder.indexOf(MembershipSelectStep);
      if (!paymentMethodIdParam) return stepOrder.indexOf(PaymentStep);

      return stepOrder.indexOf(ReviewStep);
    }

    return 0;
  }, [currentUser, hasScan, invoiceOptionIdParam, paymentMethodIdParam, stepOrder]);

  const [activeStep, setActiveStep] = React.useState(determineStartStep());

  React.useEffect(() => {
    if (activeStep < 0 || activeStep > stepOrder.length - 1) {
      navigate(completionDestination);
    }
  }, [activeStep]);

  const navigate = useNavigate();
  const { create } = useToastContext();
  React.useEffect(() => {
    if (hasScan && currentUser.id && (currentUser.subscriptionId || ['activeMember', 'inactive'].includes(currentUser.status))) {
      navigate(Routing.GiftCertificates, { replace: true });
      return;
    }
    if (authLoadingOnMount && currentUser?.id) {
      const { subscriptionId } = currentUser;
      const url = completionDestination;
      // Leave the workflow with a notification if they already have a membership.
      if (subscriptionId) {
        create({
          status: ToastStatus.Info,
          message: (
            <>
              <Typography component="span" variant="body1">Membership already exists</Typography>
              <Link
                color="inherit"
                style={{ marginLeft: "1em" }}
                href={Routing.Settings.replace(Routing.PathPlaceholder.MemberId, currentUser.id)}
              >
                <Typography component="span" variant="body1">Manage Membership</Typography>
              </Link>
            </>
          )
        })
        navigate(url);
      } else {
        // Move past member info step if started workflow and already auth'd
        setActiveStep(determineStartStep());
      }
    }
  }, [currentUser, determineStartStep, isNewMember, hasScan]);

  const onNext = React.useCallback(async (allowLeave: BeforeLeave) => {
    if (allowLeave && !(await allowLeave())) {
      return;
    }
    setActiveStep(curr => curr + 1);
  }, [setActiveStep]);

  const onBack = React.useCallback(async () => {
    setActiveStep(curr => curr - 1);
  }, [setActiveStep]);

  const theme = useTheme();
  const isSmallMedia = useMediaQuery(theme.breakpoints.down("sm"));
  // Can only edit membership and payment method steps
  const isSignUpEditable = activeStep > stepOrder.indexOf(AgreementStep);

  const currentStep = steps[activeStep];
  if (!currentStep) {
    return null;
  }

  const { component: Component } = currentStep;
  const membership = Component === MembershipSelectStep;
  const enteringGift = membership && useGift;
  const cancelGift = () => {
    clearGift();
    setGiftSelected(false);
  };

  if (currentUser.signupSourcePromptPending) return <ProviderSourcePrompt />;
  if (hasScan && gifts.data === undefined && !gifts.failed) return <LinearProgress aria-label="Checking gift options" />;

  const disableBack = invitedToHousehold || activeStep <= stepOrder.indexOf(MembershipSelectStep);
  const nextLabel = activeStep === stepOrder.indexOf(ReviewStep) ? "Submit Payment" :
                    (activeStep === stepOrder.length - 1 ? "Submit" : "Next");
  return (
    <SignUpContextProvider setActiveStep={setActiveStep} completionDestination={completionDestination}>
        {({ allowLeave, nextDisabled, prevDisabled }) => (
          <Grid container justifyContent="center" spacing={2}>
            <Grid size={{ xs: 12, sm: 10 }}>
              {isSmallMedia ? (
                <MobileStepper
                variant="dots"
                steps={steps.length}
                position="static"
                activeStep={activeStep}
                nextButton={<span />}
                backButton={<span />}
              />
            ) : (
              <Stepper activeStep={activeStep} alternativeLabel>
                {steps.map(({ label }) => (
                  <Step key={label}>
                    <StepLabel>{label}</StepLabel>
                  </Step>
                ))}
              </Stepper>
            )}

            </Grid>

            <Grid size={{ xs: 12, md: 10 }}>
              {hasScan && gifts.failed && <Alert severity="error" action={<Button onClick={gifts.refresh}>Retry</Button>}>
                Could not load gift options. Retry before choosing a payment.
              </Alert>}
              {hasScan && gifts.data === false && <Alert severity="warning">
                Gift certificates are unavailable. Contact staff for assistance.
                <Button onClick={cancelGift}>Cancel gift</Button>
              </Alert>}
              {hasScan && offerGift && Component === MemberInfoStep && <Alert severity="info" sx={{ mb: 2 }}>
                Gift Certificate selected. Create an account or{' '}
                <RouterLink to="/login?redirect=%2Fsignup">sign in</RouterLink> to redeem.
                If you leave this page, scan again or enter the printed code.
                <Button onClick={cancelGift}>Cancel gift</Button>
              </Alert>}
              {membership && offerGift && <RadioGroup row aria-label="Membership payment"
                value={enteringGift ? 'gift' : 'plans'} onChange={e => {
                  if (e.target.value === 'gift') setGiftSelected(true);
                  else cancelGift();
                }}>
                <FormControlLabel value="plans" control={<Radio />} label="Membership options" />
                <FormControlLabel value="gift" control={<Radio />} label="Gift Certificate" />
              </RadioGroup>}
              {enteringGift ? <Paper sx={{ p: 2 }}>
                <RedemptionPanel memberId={currentUser.id} name={`${currentUser.firstname} ${currentUser.lastname} (${currentUser.email})`}
                  onCancel={cancelGift} onRedeemed={gift => {
                    clearGift();
                    create({ status: ToastStatus.Info, message: creditMessage(gift) });
                    navigate(completionDestination, { replace: true, state: { signupCompleted: true } });
                  }} />
              </Paper> : <Component><NestedLeave/></Component>}
            </Grid>


            {!enteringGift && <Grid size={{ xs: 12, md: 10 }}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                justifyContent="flex-end"
                alignItems={{ xs: "stretch", sm: "center" }}
                spacing={2}
                sx={{ mt: 2, mb: { xs: 3, sm: 0 } }}
              >
                <Button
                  disabled={nextDisabled ?? activeStep === 5}
                  variant="contained"
                  color="primary"
                  onClick={() => onNext(allowLeave)}
                  id="sign-up-next"
                >
                  {nextLabel}
                </Button>
                {isSignUpEditable && (
                  <Button
                    disabled={prevDisabled ?? disableBack}
                    variant="outlined"
                    onClick={onBack}
                    id="sign-up-back"
                  >
                    Back
                  </Button>
                )}
              </Stack>
            </Grid>}
          </Grid>
        )}
      </SignUpContextProvider>
  );
};

// Children of all steps to capture Form and Workflow contexts
const NestedLeave: React.FC = () => {
  const { onSubmit } = useFormContext();
  const { call: reportError } = useWriteTransaction(message);

  const allowLeave = React.useCallback(async () => {
    try {
      const result = await onSubmit();
      return !!result && !isApiErrorResponse(result);
    } catch (e) {
      console.error("onSubmit", e);
      reportError({ body: { message: JSON.stringify(e) }});
      return false;
    }
  }, [onSubmit, reportError]);
  useAllowLeave(allowLeave);
  return null;
}
