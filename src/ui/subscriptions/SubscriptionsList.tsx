import * as React from "react";
import { useLocation } from 'react-router-dom';
import Grid from "@mui/material/Grid";
import { Link } from "react-router-dom";

import { Subscription, adminListSubscriptions, listBillingPlans, Plan } from "makerspace-ts-api-client";

import { Column } from "../common/table/Table";
import StatefulTable from "../common/table/StatefulTable";
import { numberAsCurrency } from "../utils/numberAsCurrency";
import { timeToDate } from "../utils/timeToDate";
import extractTotalItems from "../utils/extractTotalItems";
import CancelSubscriptionModal from "./CancelSubscriptionModal";
import useReadTransaction from "../hooks/useReadTransaction";
import { QueryContextProvider, useQueryContext } from "../common/Filters/QueryContext";
import { memberHistoryDates } from "ui/billing/historyDates";
import Alert from "@mui/material/Alert";
import SubscriptionFilters, { SubscriptionFilter, subscriptionStatuses } from "./SubscriptionFilters";
import { Routing } from "../../app/constants";

const getFields = (planNameById: Record<string, string>): Column<Subscription>[] => [
  {
    id: "memberName",
    label: "Member",
    cell: (row: Subscription) =>
      row.memberId
        ? <Link to={`${Routing.Members}/${row.memberId}`}>{row.memberName || "Unknown member"}</Link>
        : row.memberName || "Unknown member",
  },
  {
    id: "resourceClass",
    label: "Type",
    cell: (row: Subscription) => {
      const planId = (row as any).planId || (row as any).plan_id;
      return planNameById[planId] || row.resourceClass || planId || "Unknown";
    },
  }, {
    id: "amount",
    label: "Amount",
    cell: (row: Subscription) => numberAsCurrency(row.amount),
  }, {
    id: "status",
    label: "Status",
    cell: (row: Subscription) => row.status,
  }, {
    id: "nextBilling",
    label: "Next Billing Date",
    cell: (row: Subscription) => timeToDate(row.nextBillingDate),
  }
];

const rowId = (sub: Subscription) => sub.id;

const SubscriptionsTable: React.FC = () => {
  const [selectedId, setSelectedId] = React.useState<string>();

  const {
    params: { pageNum, order, orderBy, ...restParams },
    changePage
  } = useQueryContext();

  // Filter out null, undefined, and empty string values before sending to API
  // Prevents issues like search=null being sent when no search term is provided
  const cleanParams = Object.entries(restParams).reduce((acc, [key, value]) => {
    if (value !== null && value !== undefined && value !== "") {
      acc[key] = value;
    }
    return acc;
  }, {} as Record<string, any>);

  const { isRequesting, data: subscriptions = [], response, refresh, error } = useReadTransaction(
    adminListSubscriptions,
    { ...cleanParams }
  );
  const { data: billingPlans = [] } = useReadTransaction(listBillingPlans, {}, undefined);

  const planNameById = React.useMemo(() => billingPlans.reduce((acc, plan: Plan) => {
    acc[plan.id] = plan.name;
    return acc;
  }, {} as Record<string, string>), [billingPlans]);

  const onCancel = React.useCallback(() => {
    refresh();
    changePage(0);
  }, [refresh, changePage]);

  const selectedSubscription = subscriptions.find(sub => sub.id === selectedId);

  return (
    <Grid container spacing={3} justifyContent="center">
      <Grid size={{ xs: 12 }}>
        <Grid>
          <CancelSubscriptionModal
            subscription={selectedSubscription || {} as Subscription}
            onSuccess={onCancel}
          />
          <SubscriptionFilters onChange={refresh}/>
          {!isRequesting && !error && restParams.search && restParams.startDate && !subscriptions.length && (
            <Alert severity="info" sx={{ mt: 1 }}>
              No matching subscriptions. To include older subscriptions, open Filters and clear the start date.
            </Alert>
          )}
        </Grid>

        <StatefulTable
          id="subscriptions-table"
          title="Subscriptions"
          loading={isRequesting}
          data={Object.values(subscriptions)}
          error={error}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId}
          setSelectedIds={setSelectedId}
          columns={getFields(planNameById)}
          rowId={rowId}
        />
      </Grid>
    </Grid>
  )
}

export default function SubscriptionsList() {
  const { search } = useLocation();
  const terms = new URLSearchParams(search);
  const query = terms.get("q") || undefined;
  const status = terms.get(SubscriptionFilter.Status);
  const initialState = {
    search: query,
    ...(query ? memberHistoryDates() : {}),
    planId: [],
    subscriptionStatus: status === "all" ? [] : [status || subscriptionStatuses.active.value],
  };
  return (
    <QueryContextProvider key={search} initialState={initialState}>
      <SubscriptionsTable />
    </QueryContextProvider>
  );
}
