import * as React from "react";
import moment from "ui/utils/moment";
import { Link } from 'react-router-dom';
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";

import { SortDirection } from "ui/common/table/constants";
import { Column } from "ui/common/table/Table";
import { timeToDate, dateToMidnight } from "ui/utils/timeToDate";
import RefundTransactionModal from "ui/transactions/RefundTransactionModal";
import { numberAsCurrency } from "ui/utils/numberAsCurrency";
import { renderTransactionStatus, getTransactionDescription, populatedTransactionNumberParams, writeReport } from "ui/transactions/utils";
import { Member, Transaction, makeRequest } from "makerspace-ts-api-client";
import { useCapabilities } from "app/permissions";
import { useQueryContext, QueryContextProvider } from "../common/Filters/QueryContext";
import { memberHistoryDates } from "ui/billing/historyDates";
import useReadTransaction from "../hooks/useReadTransaction";
import StatefulTable from "../common/table/StatefulTable";
import extractTotalItems from "../utils/extractTotalItems";
import TransactionsFilter from "./TransactionsFilter";
import ViewTransactionModal from "./ViewTransactionModal";
import { useSearchQuery } from "hooks/useSearchQuery";
import { ActionButton } from "ui/common/ButtonRow";

const getFields = (includeMember: boolean): Column<Transaction>[] => [
  {
    id: "createdAt",
    label: "Date",
    cell: (row: Transaction) => timeToDate(row.createdAt),
    defaultSortDirection: SortDirection.Desc,
  },
  {
    id: "amount",
    label: "Amount",
    cell: (row: Transaction) => {
      const amount = Number(row.amount);
      const discount = Number(row.discountAmount);
      let total = amount;
      if (discount) {
        total -= discount;
      }

      const totalAsText = numberAsCurrency(total);
      if (row.refundedTransactionId) {
        return `(${totalAsText})`;
      }
      return totalAsText;
    },
    defaultSortDirection: SortDirection.Desc,
  },
  {
    id: "description",
    label: "Description",
    cell: getTransactionDescription,
  },
  ...includeMember ? []: [{
    id: "member",
    label: "Member",
    cell: (row: Transaction) => {
      if (row.memberId) {
        return <Link to={`/members/${row.memberId}`}>{row.memberName}</Link>
      }

      if (row.customerDetails) {
        return `${row.customerDetails.first_name} ${row.customerDetails.last_name}`;
      }
      return "Unknown";
    },
    width: 200
  }],
  {
    id: "status",
    label: "Status",
    cell: renderTransactionStatus
  },
  {
    id: "view",
    label: "",
    cell: (row: Transaction) =>  <ViewTransactionModal transaction={row} />
  }
];

const rowId = (sub: Transaction) => sub.id;

const discountIdParam = "discountId";
const transactionStatusParam = "transactionStatus";

// The generated API client predates the amount and result-limit query parameters,
// so pass the complete filter object through instead of allowing it to discard them.
const adminListTransaction = (params: Record<string, unknown>) =>
  makeRequest<Transaction[]>("GET", "/admin/billing/transactions", params);

const listTransactions = (params: Record<string, unknown>) =>
  makeRequest<Transaction[]>("GET", "/billing/transactions", params);

interface Props { member?: Member; renewalRevision?: number }

const TransactionsTable: React.FC<Props> = ({ member, renewalRevision }) => {
  const [selectedId, setSelectedId] = React.useState<string>();

  const { initialDiscountId, initialStatus } = useSearchQuery({ 
    initialDiscountId: discountIdParam,
    initialStatus: transactionStatusParam
  })

  const { canRefundTransactions: isAdmin } = useCapabilities();
  const {
    params: { pageNum, order, orderBy, minAmount, maxAmount, limit, ...restParams },
    changePage
  } = useQueryContext({
    type: undefined,
    refund: undefined,
    transactionStatus: initialStatus ? 
      (Array.isArray(initialStatus) ? initialStatus : [initialStatus]) : [],
    discountId: initialDiscountId ? [initialDiscountId] : []
  });

  const transactionParams = {
    ...restParams,
    ...populatedTransactionNumberParams({ minAmount, maxAmount, limit }),
  };

  const adminResponse = useReadTransaction(
    adminListTransaction,
    {
      ...transactionParams,
      ...member && { memberId: member.id }
    },
    !isAdmin || (!!member && !member.id),
    member && JSON.stringify([member.id, member.expirationTime, renewalRevision])
  );

  const baseResponse = useReadTransaction(
    listTransactions,
    transactionParams,
    isAdmin
  );

  const { isRequesting, data: transactions = [], response, refresh, error } = isAdmin ? adminResponse : baseResponse;

  const onCancel = React.useCallback(() => {
    refresh();
    changePage(0);
  }, [refresh, changePage]);

  const selectedTransaction = transactions.find(transaction => transaction.id === selectedId);

  return (
    <Grid container spacing={3} justifyContent="center">
      <Grid size={{ xs: 12 }}>
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ mb: 1, gap: 1, flexWrap: "wrap" }}>
          <ActionButton
            id="transactions-table-download"
            variant="contained"
            color="primary"
            disabled={isRequesting || !!error}
            onClick={() => writeReport(Object.values(transactions), "Transactions")}
            label="Download table"
          />
          <RefundTransactionModal
            transaction={selectedTransaction}
            onSuccess={onCancel}
          />
        </Stack>
        <TransactionsFilter memberHistory={isAdmin && !!member} onChange={refresh}/>

        <StatefulTable
          id="transactions-table"
          title={member ? "Payment History" : "Transactions"}
          loading={isRequesting}
          data={Object.values(transactions)}
          error={error}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId}
          setSelectedIds={setSelectedId}
          columns={getFields(!!member)}
          rowId={rowId}
        />
      </Grid>
    </Grid>
  )
}

export default function TransactionsList(props: Props) {
  const { canRefundTransactions } = useCapabilities();
  const dates = canRefundTransactions && props.member ? memberHistoryDates() : {
    startDate: dateToMidnight(moment().subtract(2, "months").valueOf()),
    endDate: dateToMidnight(new Date()),
  };
  return (
    <QueryContextProvider key={props.member?.id} initialState={dates}>
      <TransactionsTable {...props} />
    </QueryContextProvider>
  );
}
