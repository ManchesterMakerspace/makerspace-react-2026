import * as React from "react";
import { Routing } from "app/constants";
import DetailView from "ui/common/DetailView";
import SubscriptionsList from "ui/subscriptions/SubscriptionsList";
import TransactionsList from "ui/transactions/TransactionsList";
import OptionsList from "ui/billing/OptionsList";
import InvoicesTable from "ui/invoice/InvoicesTable";
import BillingContextContainer from "./BillingContextContainer";
import KeyValueItem from "../common/KeyValueItem";
import useReadTransaction from "../hooks/useReadTransaction";
import { adminListAnalytics } from "makerspace-ts-api-client";
import LoadingOverlay from "../common/LoadingOverlay";
import ErrorMessage from "../common/ErrorMessage";
import { useParams } from "react-router-dom";
import { useCapabilities } from "app/permissions";
import { useGiftFeature } from "ui/gifts/hooks";
import GiftHistory from "ui/gifts/GiftHistory";
import { Alert, Button } from "@mui/material";


const BillingContainer: React.FC = () => {
  const { resource } = useParams();
  const { canManageBilling } = useCapabilities();
  const gifts = useGiftFeature();
  const { 
    isRequesting, 
    data, 
    error 
  } = useReadTransaction(adminListAnalytics, {}, undefined, "adminListAnalytics");

  const {
    totalMembers,
    newMembers,
    subscribedMembers,
    membersWithExpiringPaymentMethods,
    pastDueInvoices,
    refundsPending
  } = (data || {}) as any;

  const fallbackUI = (isRequesting && <LoadingOverlay id="plans-loading" contained={true} />)
    || (error && <ErrorMessage error={error} />);


  if (resource === "gift-certificates" && canManageBilling && gifts.data === undefined) {
    return gifts.failed
      ? <Alert severity="error" action={<Button onClick={gifts.refresh}>Retry</Button>}>Could not load billing settings.</Alert>
      : <LoadingOverlay />;
  }

  return (
    <BillingContextContainer>
      <DetailView
        title="Billing Central"
        basePath={Routing.Billing}
        activeResourceName={resource}
        information={
          fallbackUI || (
            <>
              <KeyValueItem label="Number of Members">{String(totalMembers)}</KeyValueItem>
              <KeyValueItem label="New Members (Prior 30 days)">{String(newMembers)}</KeyValueItem>
              <KeyValueItem label="Number of Members on Subscription">{String(subscribedMembers)}</KeyValueItem>
              <KeyValueItem label="Members with payment methods expiring this month">{String(membersWithExpiringPaymentMethods ?? 0)}</KeyValueItem>
              <KeyValueItem label="Number of Past Due Invoices">{String(pastDueInvoices)}</KeyValueItem>
              <KeyValueItem label="Number of Refunds Pending">{String(refundsPending)}</KeyValueItem>
            </>
          )
        }
        actionButtons={[]}
        resources={[
          {
            name: "options",
            displayName: "Billing Options",
            content: <OptionsList />
          },
          {
            name: "subscriptions",
            content: <SubscriptionsList />
          },
          {
            name: "transactions",
            content: <TransactionsList />
          },
          {
            name: "outstanding",
            displayName: "Outstanding Invoices / Dues",
            content: <InvoicesTable stageInvoice={() => {}} />
          },
          ...canManageBilling && gifts.data ? [{
            name: "gift-certificates",
            displayName: "Gift Certificates",
            content: <GiftHistory admin />
          }] : [],
        ]}
      />
    </BillingContextContainer>
  );
}

export default BillingContainer;
