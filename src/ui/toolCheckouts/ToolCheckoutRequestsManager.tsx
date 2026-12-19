// @ts-nocheck
import ToolAvailability from "ui/common/ToolAvailability";
import * as React from "react";
import CheckoutTrainingPlanLink from './CheckoutTrainingPlanLink';
import useToolGroups from './useToolGroups';
import GroupApproval from './GroupApproval';
import { useCheckoutCatalog } from './CheckoutCatalog';
import { requestCatalog } from './requestCatalog';
import { defaultItemsPerPage } from 'ui/constants';
import { GroupDetails } from './ToolGroupList';
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import RequestorAnnotationTooltip from "./RequestorAnnotationTooltip";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import BlockIcon from "@mui/icons-material/Block";

import FormModal from "ui/common/FormModal";
import ErrorMessage from "ui/common/ErrorMessage";
import StatefulTable from "ui/common/table/StatefulTable";
import { Column } from "ui/common/table/Table";
import { SortDirection } from "ui/common/table/constants";
import { useQueryContext, withQueryContext } from "ui/common/Filters/QueryContext";
import useReadTransaction from "ui/hooks/useReadTransaction";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import extractTotalItems from "ui/utils/extractTotalItems";
import { Tool, ToolCheckoutRequest } from "app/entities/toolCheckout";
import {
  listAvailableTools,
  listToolCheckoutRequests,
  listMyToolCheckoutRequests,
  createToolCheckoutRequest,
  updateToolCheckoutRequest,
  deleteToolCheckoutRequest,
  declineToolCheckoutRequest,
  adminCreateToolCheckout,
} from "api/toolCheckouts";

const requestRowId = (r: ToolCheckoutRequest) => r.id;
const toolRowId = (t: Tool) => t.id;

const memberName = (request: ToolCheckoutRequest) =>
  request.memberSlackUrl
    ? <a href={request.memberSlackUrl}>{request.memberName}</a>
    : <span>{request.memberName}</span>;

interface RequestModalProps {
  target: Tool | null;
  onClose: () => void;
  onSave: (note: string) => void;
  loading: boolean;
  error: string;
}

export const RequestModal: React.FC<RequestModalProps> = ({ target, onClose, onSave, loading, error }) => {
  const [note, setNote] = React.useState("");
  React.useEffect(() => { setNote(""); }, [target?.id]);

  return (
    <FormModal id="request-tool-checkout" isOpen={!!target} title="Request Tool Checkout"
      closeHandler={onClose} onSubmit={() => onSave(note)}
      submitText="Submit Request" loading={loading} error={error}>
      {target && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <Typography><strong>{target.name}</strong> in <strong>{target.shopName}</strong></Typography>
            <ToolAvailability outOfService={target.outOfService} />
            <CheckoutTrainingPlanLink url={target.checkoutTrainingPlanUrl} />
            {target.targetType === 'group' && <><Chip label="Group" size="small" /><GroupDetails group={target} /></>}
            {target.prerequisiteNames?.length > 0 && (
              <Typography variant="caption" color="textSecondary">
                Prerequisites: {target.prerequisiteNames.join(", ")}
              </Typography>
            )}
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField fullWidth label="Note" inputProps={{ maxLength: 128 }}
              helperText={`${note.length}/128`} value={note}
              onChange={e => setNote(e.target.value)} multiline rows={2} autoFocus />
          </Grid>
        </Grid>
      )}
    </FormModal>
  );
};

interface EditNoteModalProps {
  target: ToolCheckoutRequest | null;
  onClose: () => void;
  onSave: (note: string) => void;
  loading: boolean;
  error: string;
}

const EditNoteModal: React.FC<EditNoteModalProps> = ({ target, onClose, onSave, loading, error }) => {
  const [note, setNote] = React.useState("");
  React.useEffect(() => { setNote(target?.note || ""); }, [target?.id]);

  return (
    <FormModal id="edit-tool-checkout-request" isOpen={!!target} title="Edit Request Note"
      closeHandler={onClose} onSubmit={() => onSave(note)}
      submitText="Save Note" loading={loading} error={error}>
      <TextField fullWidth label="Note" inputProps={{ maxLength: 128 }}
        helperText={`${note.length}/128`} value={note}
        onChange={e => setNote(e.target.value)} multiline rows={2} autoFocus />
    </FormModal>
  );
};

interface DeclineModalProps {
  target: ToolCheckoutRequest | null;
  onClose: () => void;
  onDecline: (reason: string) => void;
  loading: boolean;
  error: string;
}

// A decline needs a reason: it is sent to the member, who otherwise has no way
// to learn why the request was not approved.
const DeclineModal: React.FC<DeclineModalProps> = ({ target, onClose, onDecline, loading, error }) => {
  const [reason, setReason] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  React.useEffect(() => { setReason(""); setTouched(false); }, [target?.id]);
  const missing = !reason.trim();

  return (
    <FormModal id="decline-tool-checkout-request" isOpen={!!target} title="Decline Checkout Request"
      closeHandler={onClose} onSubmit={() => { setTouched(true); if (!missing) onDecline(reason.trim()); }}
      submitText="Decline Request" loading={loading} error={error}>
      <Typography variant="body2" sx={{ mb: 2 }}>
        {target ? `${target.memberName} will be told this request for ${target.targetName || target.toolName} was declined, along with your reason.` : ""}
      </Typography>
      <TextField fullWidth label="Reason (required)" inputProps={{ maxLength: 255 }}
        error={touched && missing}
        helperText={touched && missing ? "Enter a reason for declining." : `${reason.length}/255`}
        value={reason} onChange={e => setReason(e.target.value)} multiline rows={3} autoFocus />
    </FormModal>
  );
};

interface Props {
  canManage: boolean;
}

const ToolCheckoutRequestsManager: React.FC<Props> = ({ canManage }) => {
  const { params, setParam } = useQueryContext();
  const shopId = canManage ? undefined : params.shopId || undefined;
  const { data: shops = [] } = useCheckoutCatalog('shops', canManage);
  const { groups, loading: groupLoading, error: groupError, refresh: refreshGroups } = useToolGroups(shopId);
  const [groupRequest, setGroupRequest] = React.useState(null);
  const [requestTarget, setRequestTarget] = React.useState<Tool | null>(null);
  const [editTarget, setEditTarget] = React.useState<ToolCheckoutRequest | null>(null);
  const [declineTarget, setDeclineTarget] = React.useState<ToolCheckoutRequest | null>(null);
  const [selectedRequestId, setSelectedRequestId] = React.useState<string | undefined>(undefined);
  const [selectedToolId, setSelectedToolId] = React.useState<string | undefined>(undefined);

  const requestRead = useReadTransaction(
    canManage ? listToolCheckoutRequests : listMyToolCheckoutRequests,
    { ...params },
    undefined,
    canManage ? `admin-tool-checkout-requests-${JSON.stringify(params)}` : `my-tool-checkout-requests-${JSON.stringify(params)}`
  );
  const availableRead = useReadTransaction(
    listAvailableTools,
    { shopId },
    canManage,
    `available-tool-checkout-requests-catalog-${shopId || 'all'}`
  );

  const refreshRequestsRef = React.useRef(requestRead.refresh);
  const refreshAvailableRef = React.useRef(availableRead.refresh);
  React.useEffect(() => { refreshRequestsRef.current = requestRead.refresh; }, [requestRead.refresh]);
  React.useEffect(() => { refreshAvailableRef.current = availableRead.refresh; }, [availableRead.refresh]);
  React.useEffect(() => {
    const refresh = () => { refreshRequestsRef.current(); refreshAvailableRef.current(); };
    window.addEventListener('checkout-expiration-changed', refresh);
    return () => window.removeEventListener('checkout-expiration-changed', refresh);
  }, []);

  const requests = (requestRead.data || []) as ToolCheckoutRequest[];
  const catalog = requestCatalog(availableRead.data || [], groups, params, defaultItemsPerPage);
  const availableTools = groupLoading || groupError ? [] : catalog.rows;
  const canRequestTool = React.useCallback((tool: Tool) =>
    !!tool.requestable && !tool.requestPending && !tool.unmetPrerequisiteNames?.length,
  []);
  const selectedRequest = requests.find(r => r.id === selectedRequestId);
  const selectedTool = availableTools.find(t => t.id === selectedToolId);

  const onSuccess = React.useCallback(() => {
    setRequestTarget(null);
    setEditTarget(null);
    setDeclineTarget(null);
    setSelectedRequestId(undefined);
    setSelectedToolId(undefined);
    refreshRequestsRef.current();
    refreshAvailableRef.current();
    refreshGroups();
  }, [refreshGroups]);

  const { call: createRequest, isRequesting: creating, error: createError } =
    useWriteTransaction(createToolCheckoutRequest, onSuccess);
  const { call: updateRequest, isRequesting: updating, error: updateError } =
    useWriteTransaction(updateToolCheckoutRequest, onSuccess);
  const { call: deleteRequest, isRequesting: deleting, error: deleteError } =
    useWriteTransaction(deleteToolCheckoutRequest, onSuccess);
  const { call: approveRequest, isRequesting: approving, error: approveError } =
    useWriteTransaction(adminCreateToolCheckout, onSuccess);
  const { call: declineRequest, isRequesting: declining, error: declineError } =
    useWriteTransaction(declineToolCheckoutRequest, onSuccess);

  const requestColumns: Column<ToolCheckoutRequest>[] = [
    {
      id: "toolName", label: "Tool", defaultSortDirection: SortDirection.Asc,
      cell: row => (
        <div>
          <Typography variant="body2"><strong>{row.targetName || row.toolName}</strong> {row.targetType === 'group' && <Chip label="Group" size="small" />} <ToolAvailability outOfService={row.outOfService} /></Typography>
          <Typography variant="caption" color="textSecondary">{row.shopName}</Typography>
          <CheckoutTrainingPlanLink url={row.checkoutTrainingPlanUrl} />
          {!canManage && <RequestorAnnotationTooltip annotation={row.requestorAnnotation} />}
        </div>
      ),
    },
    {
      id: "memberName", label: "Member",
      cell: row => canManage ? (
        <div>
          <Typography variant="body2">{memberName(row)}</Typography>
          <Typography variant="caption" color="textSecondary">{row.memberEmail}</Typography>
        </div>
      ) : memberName(row),
    },
    { id: "note", label: "Note", cell: row => <span>{row.note || ""}</span> },
    {
      id: "requestDate", label: "Requested", defaultSortDirection: SortDirection.Desc,
      cell: row => <span>{new Date(row.requestDate).toLocaleDateString()}</span>,
    },
  ];

  const toolColumns: Column<Tool>[] = [
    {
      id: "name", label: "Tool", defaultSortDirection: SortDirection.Asc,
      cell: row => (
        <div>
          <Typography variant="body2"><strong>{row.name}</strong> {row.targetType === 'group' && <Chip label="Group" size="small" />} <ToolAvailability outOfService={row.outOfService} /></Typography>
          <Typography variant="caption" color="textSecondary">{row.shopName}</Typography>
        </div>
      ),
    },
    {
      id: "prerequisites", label: "Prerequisites",
      cell: row => row.unmetPrerequisiteNames?.length ? (
        <div>
          {row.unmetPrerequisiteNames.map(name => <Chip key={name} size="small" label={name} style={{ marginRight: 4 }} />)}
        </div>
      ) : <span>Met</span>,
    },
    {
      id: "requestable", label: "Status",
      cell: row => row.requestPending
        ? <Chip size="small" color="info" label="Request Pending" />
        : row.unmetPrerequisiteNames?.length || !row.requestable
          ? <Chip size="small" label="Missing Prereq" />
          : <Button size="small" variant="contained" onClick={() => setRequestTarget(row)}>Send Request</Button>,
    },
  ];

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12 }}>
        <Grid container justifyContent="space-between" alignItems="center" sx={{ columnGap: 2, rowGap: 1.5 }}>
          <div>
            <Typography component="h2" variant="h6">{canManage ? "Open Checkout Requests" : "My Checkout Requests"}</Typography>
            <Typography variant="body2" color="textSecondary">
              {canManage ? "Open requests for tools you can approve." : "Request checkout on tools after prerequisites are complete."}
            </Typography>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {!canManage && selectedRequest && (
              <>
                <Button variant="outlined" startIcon={<EditIcon />} onClick={() => setEditTarget(selectedRequest)}>Edit Note</Button>
                <Button variant="outlined" color="error" disabled={deleting} startIcon={<DeleteIcon />} onClick={() => deleteRequest({ id: selectedRequest.id })}>
                  Delete
                </Button>
              </>
            )}
            {canManage && selectedRequest && (
              <Button variant="contained" color="primary" disabled={approving || declining} startIcon={<CheckIcon />}
                onClick={() => selectedRequest.toolGroupId ? setGroupRequest(selectedRequest) : approveRequest({ body: { memberId: selectedRequest.memberId, toolId: selectedRequest.toolId } })}>
                Check Out Member
              </Button>
            )}
            {canManage && selectedRequest && (
              <Button variant="outlined" color="error" disabled={approving || declining} startIcon={<BlockIcon />}
                onClick={() => setDeclineTarget(selectedRequest)}>
                Decline
              </Button>
            )}
          </div>
        </Grid>
      </Grid>

      {groupError && <Grid size={{ xs: 12 }}>
        <Alert severity="error" action={<Button color="inherit" onClick={refreshGroups}>Retry tool groups</Button>}>
          {groupError}
        </Alert>
      </Grid>}

      {(requestRead.error || createError || updateError || deleteError || approveError) && (
        <Grid size={{ xs: 12 }}><ErrorMessage error={requestRead.error || createError || updateError || deleteError || approveError} /></Grid>
      )}

      <Grid size={{ xs: 12 }}>
        <StatefulTable id="tool-checkout-requests-table" title="Open Requests"
          loading={requestRead.isRequesting || deleting || approving || declining}
          data={requests} error={requestRead.error} columns={requestColumns}
          rowId={requestRowId} totalItems={extractTotalItems(requestRead.response)}
          selectedIds={selectedRequestId} setSelectedIds={setSelectedRequestId} renderSearch={true} />
      </Grid>

      {!canManage && (
        <>
          <Grid size={{ xs: 12 }}>
            <Grid container justifyContent="space-between" alignItems="center" sx={{ columnGap: 2, rowGap: 1.5 }}>
              <Typography component="h2" variant="h6">Available Tools</Typography>
              <TextField select label="Shop" value={shopId || ''} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
                sx={{ minWidth: 160, maxWidth: '100%' }}
                onChange={event => { setParam('shopId', event.target.value); setSelectedToolId(undefined); setRequestTarget(null); }}>
                <option value="">All shops</option>
                {shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
              </TextField>
              {selectedTool && canRequestTool(selectedTool) && (
                <Button variant="contained" color="primary" startIcon={<AddIcon />} onClick={() => setRequestTarget(selectedTool)}>
                  Request Checkout
                </Button>
              )}
            </Grid>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <StatefulTable id="available-tools-table" title="Available Tools"
              loading={availableRead.isRequesting || groupLoading} data={availableTools}
              error={availableRead.error} columns={toolColumns} rowId={toolRowId}
              totalItems={groupLoading || groupError ? 0 : catalog.total}
              selectedIds={selectedToolId} setSelectedIds={setSelectedToolId} renderSearch={true}
              isRowSelectable={canRequestTool} />
          </Grid>
        </>
      )}

      <RequestModal target={requestTarget} onClose={() => setRequestTarget(null)}
        onSave={note => requestTarget && createRequest({ body: { ...(requestTarget.targetType === 'group' ? { toolGroupId: requestTarget.id } : { toolId: requestTarget.id }), note } })}
        loading={creating} error={createError} />
      <DeclineModal target={declineTarget} onClose={() => setDeclineTarget(null)}
        onDecline={reason => declineTarget && declineRequest({ id: declineTarget.id, body: { reason } })}
        loading={declining} error={declineError} />
      <EditNoteModal target={editTarget} onClose={() => setEditTarget(null)}
        onSave={note => editTarget && updateRequest({ id: editTarget.id, body: { note } })}
        loading={updating} error={updateError} />
      {groupRequest && groups.find(group => group.id === groupRequest.toolGroupId) && <GroupApproval
        group={groups.find(group => group.id === groupRequest.toolGroupId)} memberId={groupRequest.memberId} requestId={groupRequest.id}
        onClose={() => setGroupRequest(null)} onSaved={() => { setGroupRequest(null); onSuccess(); }} />}
    </Grid>
  );
};

export default withQueryContext(ToolCheckoutRequestsManager, {
  orderBy: "requestDate",
  order: SortDirection.Desc,
});
