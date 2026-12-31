import * as React from "react";
import { useParams } from 'react-router-dom';
import { Link } from "react-router-dom";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { useConfirmation } from "ui/common/ConfirmDialog";
import Alert from "@mui/material/Alert";

import { makeRequest, listInvoices, getMember, Invoice } from "makerspace-ts-api-client";
import { useAuthState } from "../reducer/hooks";
import { useCapabilities } from "app/permissions";
import useReadTransaction from "../hooks/useReadTransaction";
import useWriteTransaction from "../hooks/useWriteTransaction";
import StatefulTable from "../common/table/StatefulTable";
import { InvoiceableResourceDisplay } from "app/entities/invoice";
import { SortDirection } from "ui/common/table/constants";
import { Column } from "ui/common/table/Table";
import { numberAsCurrency } from "ui/utils/numberAsCurrency";
import StatusLabel from "ui/common/StatusLabel";
import { Status } from "ui/constants";
import extractTotalItems from "../utils/extractTotalItems";
import CreateInvoiceModal from "../invoice/CreateInvoiceModal";
import DeleteInvoiceModal from "../invoice/DeleteInvoiceModal";
import { ActionButton } from "../common/ButtonRow";
import { giftCertificateId, isInvoicePayable, renderInvoiceDueDate, renderInvoiceStatus } from "./utils";
import ViewInvoiceModal from "./ViewInvoiceModal";
import { useQueryContext, QueryContextProvider } from "../common/Filters/QueryContext";
import { memberHistoryDates } from "ui/billing/historyDates";
import { timeToDate } from "ui/utils/timeToDate";
import InvoiceFilters from "./InvoiceFilters";
import { SubRoutes } from "ui/settings/SettingsContainer";
import { Routing } from "app/constants";

const forceCancelInvoice = ({ id }: { id: string }) =>
  fetch(`/api/admin/invoices/${id}/force_cancel`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-XSRF-TOKEN": (() => {
        const m = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
        return m ? decodeURIComponent(m[1]) : "";
      })(),
    },
  }).then(res => {
    if (!res.ok) return res.json().then(d => Promise.reject(d));
    return {};
  });


// The generated adminListInvoices drops date and orphaned filters.
const adminListInvoices = (params: Record<string, unknown>) =>
  makeRequest<Invoice[]>("GET", "/admin/invoices", params);

interface Props { stageInvoice(invoice: Invoice): void }

const InvoicesTable: React.FC<Props> = ({ stageInvoice }) => {
  const { memberId } = useParams();
  const { currentUser: { id: currentUserId } } = useAuthState();
  const { canManageInvoices: isAdmin } = useCapabilities();
  const confirm = useConfirmation();
  const viewingOwnInvoices = memberId === currentUserId;

  const { params } = useQueryContext();

  const [selectedInvoice, setSelectedInvoice] = React.useState<Invoice>();
  const [cleanupLoading, setCleanupLoading] = React.useState(false);
  const [cleanupError, setCleanupError] = React.useState<string | null>(null);

  const { refresh: refreshMember } = useReadTransaction(getMember, { id: memberId });

  const adminInvoiceResponse = useReadTransaction(adminListInvoices, params, !isAdmin);
  const invoiceResponse = useReadTransaction(listInvoices, params, isAdmin);

  const {
    isRequesting,
    error,
    data = [],
    response,
    refresh
  } = isAdmin ? adminInvoiceResponse : invoiceResponse;

  React.useEffect(() => {
    setSelectedInvoice(data.find(invoice => invoice.memberId === currentUserId && isInvoicePayable(invoice)));
  }, [JSON.stringify(data), setSelectedInvoice]);

  const setSelected = React.useCallback((id: string) => {
    setSelectedInvoice(data.find(invoice => invoice.id === id));
  }, [setSelectedInvoice, data]);

  const onSuccess = React.useCallback(() => {
    refreshMember();
    refresh();
  }, [refresh, refreshMember]);

  const handleForceCancel = React.useCallback(async (invoice: Invoice) => {
    if (!await confirm(
      `Clean up orphaned invoices for subscription ${invoice.subscriptionId}?\n\n` +
      `This will destroy all unsettled invoices tied to this subscription and clear ` +
      `the member's subscription fields. Only do this if the Braintree subscription ` +
      `is already cancelled.`,
      "Clean up orphaned invoices?",
      "Clean Up"
    )) return;

    setCleanupLoading(true);
    setCleanupError(null);
    try {
      await forceCancelInvoice({ id: invoice.id });
      onSuccess();
    } catch (e) {
      setCleanupError((e as any)?.error || 'Failed to clean up invoice.');
    } finally {
      setCleanupLoading(false);
    }
  }, [confirm, onSuccess]);

  const rowId = React.useCallback(invoice => invoice.id, []);
  const fields: Column<Invoice>[] = [
    ...(isAdmin && memberId ? [{
      id: "created_at",
      label: "Created",
      cell: (row: Invoice) => timeToDate(row.createdAt),
      defaultSortDirection: SortDirection.Desc
    }] : []),
    ...(memberId
      ? []
      : [
          {
            id: "member",
            label: "Member",
            cell: (row: Invoice) => row.memberName,
            defaultSortDirection: SortDirection.Desc
          }
        ]),
    {
      id: "resourceClass",
      label: "Type",
      cell: (row: Invoice) => InvoiceableResourceDisplay[row.resourceClass],
      defaultSortDirection: SortDirection.Desc
    },
    {
      id: "dueDate",
      label: "Due Date",
      cell: (row: Invoice) => renderInvoiceDueDate(row),
      defaultSortDirection: SortDirection.Desc
    },
    {
      id: "amount",
      label: "Amount",
      cell: (row: Invoice) => numberAsCurrency(row.amount),
      defaultSortDirection: SortDirection.Desc
    },
    {
      id: "status",
      label: "Status",
      cell: (row: Invoice) => {
        const statusColor = row.pastDue && !row.settled ? Status.Danger : Status.Success;
        const label = renderInvoiceStatus(row);
        return <StatusLabel label={label} color={statusColor} />;
      }
    },
    {
      id: "view",
      label: "View",
      cell: (row: Invoice) => {
        if (row.subscriptionId && viewingOwnInvoices) {
          return (
            <Link to={`${Routing.Settings.replace(Routing.PathPlaceholder.MemberId, row.memberId)}/${SubRoutes.Subscriptions}`}>
              Manage Subscription
            </Link>
          )
        };
        return <ViewInvoiceModal invoice={row} onUpdate={onSuccess} />;
      }
    },
    ...(isAdmin && (params as any).orphaned === true ? [
      {
        id: "cleanup",
        label: "Cleanup",
        cell: (row: Invoice) => (
          <Button
            size="small"
            variant="outlined"
            color="error"
            disabled={cleanupLoading}
            onClick={() => handleForceCancel(row)}
          >
            Clean Up
          </Button>
        )
      }
    ] : [])
  ];
  const payNow = viewingOwnInvoices && isInvoicePayable(selectedInvoice);

  const goToCheckout = React.useCallback(() => stageInvoice(selectedInvoice), [selectedInvoice, stageInvoice]);

  return (
    <>
    {(isAdmin || viewingOwnInvoices) && (
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1, mb: 1, flexWrap: "wrap" }}>
        {viewingOwnInvoices && (
          <ActionButton
            id="invoices-list-payNow"
            variant="contained"
            color="primary"
            disabled={!payNow}
            onClick={goToCheckout}
            label="Pay Selected Dues"
          />
        )}
        {isAdmin && (
          <>
            <CreateInvoiceModal memberId={memberId} onSuccess={onSuccess}/>
            {!giftCertificateId(selectedInvoice) && <DeleteInvoiceModal invoice={selectedInvoice} onSuccess={onSuccess}/>}
          </>
        )}
      </Stack>
    )}
    {isAdmin && <InvoiceFilters onChange={refresh}/>}
    {cleanupError && (
      <Alert severity='error' sx={{ mb: 1 }}>{cleanupError}</Alert>
    )}
    <Box sx={{ overflowWrap: "normal" }}>
      <StatefulTable
        id="invoices-table"
        title="Dues"
        loading={isRequesting}
        data={data}
        error={error}
        columns={fields}
        rowId={rowId}
        totalItems={extractTotalItems(response)}
        selectedIds={selectedInvoice && selectedInvoice.id}
        setSelectedIds={setSelected}
      />
    </Box>
    </>
  )
};

export default function InvoiceQuery(props: Props) {
  const { memberId } = useParams();
  const { canManageInvoices } = useCapabilities();
  const history = canManageInvoices && !!memberId;
  const initialState = history
    ? { ...memberHistoryDates(), memberId: [memberId], orderBy: "created_at", order: SortDirection.Desc }
    : { settled: false };
  return (
    <QueryContextProvider key={memberId} initialState={initialState}>
      <InvoicesTable {...props} />
    </QueryContextProvider>
  );
}
