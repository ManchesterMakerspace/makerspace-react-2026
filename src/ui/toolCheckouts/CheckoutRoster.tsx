// @ts-nocheck
import ToolAvailability, { toolAvailabilityLabel } from "ui/common/ToolAvailability";
import * as React from "react";
import { CheckoutExpirationActions } from './CheckoutExpirationActions';
import useToolGroups from './useToolGroups';
import ToolGroupLoadStatus from './ToolGroupLoadStatus';
import GroupApproval from './GroupApproval';
import FobScanButton from './FobScanButton';
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Select from "@mui/material/Select";
import FormLabel from "@mui/material/FormLabel";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import IconButton from "@mui/material/IconButton";
import BlockIcon from "@mui/icons-material/Block";
import RestoreIcon from "@mui/icons-material/Restore";
import AddIcon from "@mui/icons-material/Add";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

import FormModal from "ui/common/FormModal";
import ErrorMessage from "ui/common/ErrorMessage";
import StatefulTable from "ui/common/table/StatefulTable";
import { Column } from "ui/common/table/Table";
import { SortDirection } from "ui/common/table/constants";
import { withQueryContext } from "ui/common/Filters/QueryContext";
import StatusLabel from "ui/common/StatusLabel";
import MemberSearchInput from "ui/common/MemberSearchInput";
import { SelectOption } from "ui/common/AsyncSelect";
import { Status } from "ui/constants";
import useReadTransaction from "ui/hooks/useReadTransaction";
import { useCheckoutCatalog } from "./CheckoutCatalog";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import { useAuthState } from "ui/reducer/hooks";
import extractTotalItems from "ui/utils/extractTotalItems";
import { ToolCheckout, Shop, Tool, FobMemberPreview } from "app/entities/toolCheckout";
import {
  listToolCheckouts, listMemberCheckouts, adminCreateToolCheckout, adminRevokeToolCheckout,
  adminReinstateToolCheckout,
} from "api/toolCheckouts";
import Alert from "@mui/material/Alert";
import { RosterStatusFilter, statusFilterParams, rosterStatus, keepReinstatedPairsTogether } from "./checkoutRosterStatus";

const rowId = (c: ToolCheckout) => c.id;

// ── Notes column ──────────────────────────────────────────────────────────────

const noteLine = (label: string, text?: string, who?: string, at?: string) => (
  <div style={{ marginBottom: 4 }}>
    <Typography variant="body2" style={{ overflowWrap: "anywhere" }}>
      <strong>{label}:</strong> {text || "—"}
    </Typography>
    {(who || at) && (
      <Typography variant="caption" color="textSecondary">
        {who && `by ${who}`}{who && at && " "}{at && `on ${new Date(at).toLocaleDateString()}`}
      </Typography>
    )}
  </div>
);

// Internal notes arrive only for viewers the server entitles to them; otherwise the cell is empty.
export const CheckoutNotes: React.FC<{ row: ToolCheckout }> = ({ row }) => {
  const lines: React.ReactNode[] = [];
  if (row.revokedAt) {
    if (row.revocationReason || row.revokedByName || row.revokedAt) {
      lines.push(<React.Fragment key="revoked">{noteLine("Revoked", row.revocationReason, row.revokedByName, row.revokedAt)}</React.Fragment>);
    }
  } else if (row.reinstatedFromId) {
    lines.push(<React.Fragment key="reinstated">{noteLine("Reinstated", row.reinstatementReason, row.reinstatedByName, row.reinstatedAt)}</React.Fragment>);
  }
  if (row.requestNote) {
    lines.push(<React.Fragment key="request">{noteLine("Request note", row.requestNote)}</React.Fragment>);
  }
  return lines.length ? <div>{lines}</div> : <span>—</span>;
};

// ── RevokeModal ───────────────────────────────────────────────────────────────

interface RevokeModalProps {
  target: ToolCheckout | null;
  onClose: () => void;
  onRevoke: (reason: string) => void;
  loading: boolean;
  error: string;
}

const RevokeModal: React.FC<RevokeModalProps> = ({ target, onClose, onRevoke, loading, error }) => {
  const [reason, setReason] = React.useState("");
  React.useEffect(() => { if (!target) setReason(""); }, [target]);
  return (
    <FormModal id="revoke-checkout" isOpen={!!target} title="Revoke Checkout"
      closeHandler={onClose}
      onSubmit={() => reason.trim() && onRevoke(reason)}
      submitText="Revoke" loading={loading} error={error}
    >
      {target && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <Typography>
              Revoke <strong>{target.memberName}</strong>'s checkout for{" "}
              <strong>{target.toolName}</strong> in <strong>{target.shopName}</strong>?
            </Typography>
            <Typography variant="caption" color="textSecondary" style={{ display: "block", marginTop: 4 }}>
              The member will be notified via Slack DM. The reason is internal only.
            </Typography>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField fullWidth required label="Reason for revocation (internal)"
              placeholder="e.g. Failed to follow safety protocols"
              multiline rows={2} value={reason}
              onChange={e => setReason(e.target.value)} autoFocus
            />
          </Grid>
        </Grid>
      )}
    </FormModal>
  );
};

// ── ReinstateModal ────────────────────────────────────────────────────────────

interface ReinstateModalProps {
  target: ToolCheckout | null;
  onClose: () => void;
  onReinstate: (reason: string) => void;
  loading: boolean;
  error: string;
}

const ReinstateModal: React.FC<ReinstateModalProps> = ({ target, onClose, onReinstate, loading, error }) => {
  const [reason, setReason] = React.useState("");
  React.useEffect(() => { if (!target) setReason(""); }, [target]);
  return (
    <FormModal id="reinstate-checkout" isOpen={!!target} title="Reinstate Checkout"
      closeHandler={onClose}
      onSubmit={() => reason.trim() && onReinstate(reason)}
      submitText="Reinstate" loading={loading} error={error}
    >
      {target && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <Typography>
              Reinstate <strong>{target.memberName}</strong>'s checkout for{" "}
              <strong>{target.toolName}</strong> in <strong>{target.shopName}</strong>?
            </Typography>
            <Typography variant="caption" color="textSecondary" style={{ display: "block", marginTop: 4 }}>
              The revoked record is kept and a new checkout is created. The member will be notified via
              Slack DM. The reason is recorded in the audit log and is internal only.
            </Typography>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField fullWidth required label="Reason for reinstatement (internal)"
              placeholder="e.g. Completed safety retraining"
              multiline rows={2} value={reason}
              onChange={e => setReason(e.target.value)} autoFocus
            />
          </Grid>
        </Grid>
      )}
    </FormModal>
  );
};

// ── CheckoutModal ─────────────────────────────────────────────────────────────

interface CheckoutModalProps {
  shops: Shop[];
  allShops?: Shop[];
  tools: Tool[];
  preselectedMember?: { id: string; name: string };
  onClose: () => void;
  // source is "fob" when the member was identified by tapping their fob.
  onCheckout: (memberId: string, toolId: string, source?: "fob") => void;
  loading: boolean;
  error: string;
  unmetPrerequisites?: string[];
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  shops, allShops = shops, tools, preselectedMember, onClose, onCheckout, loading, error, unmetPrerequisites
}) => {
  const [selectedMember, setSelectedMember] = React.useState<SelectOption | null>(
    preselectedMember ? { id: preselectedMember.id, value: preselectedMember.id, label: preselectedMember.name } : null
  );
  const [shopId, setShopId] = React.useState("");
  const [toolId, setToolId] = React.useState("");
  // A member identified by a fob tap, with the server's eligibility verdict for the chosen tool or group.
  const [fobPreview, setFobPreview] = React.useState<FobMemberPreview | null>(null);
  const groupCatalog = useToolGroups();
  const groups = groupCatalog.groups.filter(group => group.canApprove);
  const [reviewingGroup, setReviewingGroup] = React.useState(false);
  const groupShopIds = new Set(groups.map(group => group.shopId));
  const selectableShops = allShops.filter(shop => shops.some(allowed => allowed.id === shop.id) || groupShopIds.has(shop.id));
  const selectedGroup = groups.find(group => `group:${group.id}` === toolId);

  const shopTools = tools.filter(t => t.shopId === shopId);
  const selectedTool = tools.find(t => t.id === toolId);

  return (
    <FormModal id="create-checkout" isOpen={true} title="Check Out Member on Tool"
      closeHandler={onClose}
      submitDisabled={groupCatalog.loading || !!groupCatalog.error || (!!fobPreview && !fobPreview.eligible)}
      onSubmit={() => !groupCatalog.loading && !groupCatalog.error && selectedMember && toolId && (selectedGroup ? setReviewingGroup(true) : onCheckout(selectedMember.value, toolId, fobPreview ? "fob" : undefined))}
      submitText="Check Out" loading={loading} error={error}
    >
      <Grid container spacing={2}>
        {(groupCatalog.loading || groupCatalog.error) && <Grid size={{ xs: 12 }}>
          <ToolGroupLoadStatus loading={groupCatalog.loading} error={groupCatalog.error} onRetry={groupCatalog.refresh} />
        </Grid>}
        {unmetPrerequisites && unmetPrerequisites.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <Alert severity="warning">
              Prerequisite not met: {unmetPrerequisites.join(", ")}. You may proceed but the member should complete prerequisites first.
            </Alert>
          </Grid>
        )}
        <Grid size={{ xs: 12 }}>
          <FormLabel style={{ marginBottom: 8, display: "block" }}>Member *</FormLabel>
          {preselectedMember ? (
            <Typography><strong>{preselectedMember.name}</strong></Typography>
          ) : (
            <MemberSearchInput
              fullyActiveUnexpired
              name="checkout-member-search" ariaLabel="Member"
              placeholder="Search by name or email"
              onChange={(opt: SelectOption) => { setSelectedMember(opt || null); setFobPreview(null); }}
              initialSelection={selectedMember}
            />
          )}
        </Grid>
        {!preselectedMember && (
          <Grid size={{ xs: 12 }}>
            <FobScanButton
              toolId={selectedGroup ? undefined : toolId || undefined}
              toolGroupId={selectedGroup?.id}
              disabled={!toolId}
              disabledHint="Choose the shop and tool or group first to scan a fob."
              onMember={preview => {
                setSelectedMember({ id: preview.memberId, value: preview.memberId, label: preview.name });
                setFobPreview(preview);
              }}
            />
            {fobPreview && !fobPreview.eligible && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                {fobPreview.name} cannot be checked out here: {fobPreview.error || "not eligible"}
                {fobPreview.unmetPrerequisites?.length ? ` Missing: ${fobPreview.unmetPrerequisites.join(", ")}.` : ""}
              </Alert>
            )}
          </Grid>
        )}
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormLabel htmlFor="roster-shopId">Shop *</FormLabel>
          <Select native fullWidth id="roster-shopId" value={shopId} inputProps={{ 'aria-label': 'Shop' }}
            onChange={e => { setShopId((e.target as HTMLSelectElement).value); setToolId(""); }}>
            <option value="">— select shop —</option>
            {selectableShops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormLabel htmlFor="roster-toolId">Tool *</FormLabel>
          <Select native fullWidth id="roster-toolId" value={toolId} disabled={!shopId} inputProps={{ 'aria-label': 'Tool' }}
            onChange={e => { setToolId((e.target as HTMLSelectElement).value); setFobPreview(null); }}>
            <option value="">— select tool —</option>
            {shopTools.map(t => <option key={t.id} value={t.id}>{toolAvailabilityLabel(t)}</option>)}
            {groups.filter(group => group.shopId === shopId).map(group => <option key={group.id} value={`group:${group.id}`}>{group.name} (Group)</option>)}
          </Select>
        </Grid>
        {selectedTool?.prerequisiteNames?.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <Typography variant="caption" color="textSecondary">
              Prerequisites for {selectedTool.name}: {selectedTool.prerequisiteNames.join(", ")}
            </Typography>
          </Grid>
        )}
      </Grid>
      {reviewingGroup && selectedGroup && selectedMember && <GroupApproval group={selectedGroup}
        memberId={selectedMember.value} onClose={() => setReviewingGroup(false)} onSaved={onClose} />}
    </FormModal>
  );
};

// ── CheckoutRoster ────────────────────────────────────────────────────────────

interface Props {
  preselectedMember?: { id: string; name: string };
  isAdmin: boolean;
  isResourceManager: boolean;
  memberView?: boolean;
}

const CheckoutRoster: React.FC<Props> = ({
  preselectedMember, isAdmin, isResourceManager, memberView = false
}) => {
  const { currentUser } = useAuthState();
  const [shopFilter,         setShopFilter]         = React.useState("");
  const [toolFilter,         setToolFilter]         = React.useState("");
  const [includeInactiveMembers, setIncludeInactiveMembers] = React.useState(false);
  const [activeFilter,       setActiveFilter]       = React.useState<RosterStatusFilter>("active");
  const [revokeTarget,       setRevokeTarget]       = React.useState<ToolCheckout | null>(null);
  const [reinstateTarget,    setReinstateTarget]    = React.useState<ToolCheckout | null>(null);
  const [checkoutOpen,       setCheckoutOpen]       = React.useState(false);
  const [unmetPrerequisites, setUnmetPrerequisites] = React.useState<string[]>([]);
  const [selectedId,         setSelectedId]         = React.useState<string | undefined>(undefined);

  const canManage = !memberView && (isAdmin || isResourceManager);
  // The server allows only Admin/Board to reinstate; RMs and approvers never see the action.
  const statusFilter = canManage || activeFilter !== "reinstated" ? activeFilter : "active";
  const canReinstate = canManage && !!(currentUser.isAdmin || currentUser.isBoardMember);

  // The full roster hides checkouts held by expired, revoked or otherwise inactive members unless asked;
  // a single member's own list (member profile) always shows everything they hold.
  const canFilterMembers = canManage && !preselectedMember;
  const hideInactiveMembers = canFilterMembers && !includeInactiveMembers;

  const checkoutParams = {
    ...(preselectedMember && { memberId: preselectedMember.id }),
    ...(shopFilter && { shopId: shopFilter }),
    ...(toolFilter && { toolId: toolFilter }),
    ...statusFilterParams(statusFilter),
    ...(hideInactiveMembers && { activeMembersOnly: true }),
  };

  // Admin/RM path — skipped (delay=true) when the viewer is a plain member.
  const adminRead = useReadTransaction(listToolCheckouts, checkoutParams, !canManage,
    `checkouts-admin-${preselectedMember?.id || "all"}-${shopFilter}-${toolFilter}-${statusFilter}-${hideInactiveMembers}`);

  // Member self-view path — skipped (delay=true) when the viewer can manage.
  const memberParams = {
    ...(preselectedMember && { memberId: preselectedMember.id }),
    ...(shopFilter && { shopId: shopFilter }),
    ...(statusFilter === "active"  && { active: true }),
    ...(statusFilter === "revoked" && { active: false }),
    ...(memberView && { includeHidden: true }),
    ...((statusFilter === "expired" || statusFilter === "history") && { status: statusFilter }),
  };
  const memberRead = useReadTransaction(listMemberCheckouts, memberParams, canManage,
    `checkouts-self-${preselectedMember?.id || "me"}-${shopFilter}-${statusFilter}`);

  const { isRequesting, data: loadedCheckouts = [], response, refresh, error: loadError } =
    canManage ? adminRead : memberRead;
  // A reinstated pair stays together (replacement first) whatever the row order.
  const checkouts = React.useMemo(() => keepReinstatedPairsTogether(loadedCheckouts as ToolCheckout[]), [loadedCheckouts]);

  const { data: shops = [] } = useCheckoutCatalog("shops");
  const { data: tools = [], refresh: refreshCatalog } = useCheckoutCatalog("tools", !canManage);
  const checkoutApproverShopIds = currentUser.checkoutApproverShopIds || [];
  const hasGlobalCheckoutAccess = !!currentUser.isAdmin || !!currentUser.isBoardMember || !!currentUser.isResourceManager || isResourceManager;
  const modalShops = hasGlobalCheckoutAccess
    ? (shops as Shop[])
    : (shops as Shop[]).filter(s => checkoutApproverShopIds.includes(s.id));
  const modalShopIds = new Set(modalShops.map(s => s.id));
  const modalTools = (tools as Tool[]).filter(t => modalShopIds.has(t.shopId));
  const filterTools = (tools as Tool[])
    .filter(t => t.shopId === shopFilter)
    .sort((a, b) => a.name.localeCompare(b.name));

  React.useEffect(() => {
    const update = () => { refresh(); refreshCatalog(); };
    window.addEventListener('checkout-expiration-changed', update);
    return () => window.removeEventListener('checkout-expiration-changed', update);
  }, [refresh, refreshCatalog]);
  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const selectedCheckout = checkouts.find(c => c.id === selectedId);

  const onSuccess = React.useCallback((state: any) => {
    const unmet = state?.response?.data?.unmetPrerequisites;
    if (unmet?.length) setUnmetPrerequisites(unmet);
    setCheckoutOpen(false);
    setRevokeTarget(null);
    setReinstateTarget(null);
    setSelectedId(undefined);
    refreshRef.current();
    refreshCatalog();
  }, [refreshCatalog]);

  const { call: createCheckout, isRequesting: creating, error: createError } =
    useWriteTransaction(adminCreateToolCheckout, onSuccess);
  const { call: revokeCheckout, isRequesting: revoking, error: revokeError } =
    useWriteTransaction(adminRevokeToolCheckout, onSuccess);

  const { call: reinstateCheckout, isRequesting: reinstating, error: reinstateError } =
    useWriteTransaction(adminReinstateToolCheckout, onSuccess);

  const handleReinstate = React.useCallback((reason: string) => {
    if (!reinstateTarget) return;
    reinstateCheckout({ id: reinstateTarget.id, body: { reason } });
  }, [reinstateCheckout, reinstateTarget]);

  const handleCheckout = React.useCallback((memberId: string, toolId: string, source?: "fob") => {
    setUnmetPrerequisites([]);
    createCheckout({ body: { memberId, toolId, ...(source && { source }) } });
  }, [createCheckout]);

  const handleRevoke = React.useCallback((reason: string) => {
    if (!revokeTarget) return;
    revokeCheckout({ id: revokeTarget.id, body: { revocationReason: reason } });
  }, [revokeCheckout, revokeTarget]);

  const columns: Column<ToolCheckout>[] = [
    {
      id: "memberName", label: "Member",
      defaultSortDirection: SortDirection.Asc,
      cell: (row: ToolCheckout) => (
        <div>
          <Typography variant="body2"><strong>{row.memberName}</strong></Typography>
          <Typography variant="caption" color="textSecondary">{row.memberEmail}</Typography>
        </div>
      ),
    },
    {
      id: "toolName", label: "Tool",
      defaultSortDirection: SortDirection.Asc,
      cell: (row: ToolCheckout) => (
        <div>
          <Typography variant="body2" style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {row.toolName} <ToolAvailability outOfService={row.outOfService} />
            {row.toolNotes?.trim() && (
              <Tooltip title={row.toolNotes} describeChild>
                <IconButton size="small" aria-label={`Notes for ${row.toolName}`}>
                  <InfoOutlinedIcon fontSize="small" color="action" />
                </IconButton>
              </Tooltip>
            )}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {row.shopWikiUrl
              ? <a href={row.shopWikiUrl} target="_blank" rel="noopener noreferrer">{row.shopName}</a>
              : row.shopName}
          </Typography>
        </div>
      ),
    },
    {
      id: "checkedOutAt", label: "Checked Out",
      defaultSortDirection: SortDirection.Desc,
      cell: (row: ToolCheckout) => (
        <div>
          <Typography variant="body2">{new Date(row.checkedOutAt).toLocaleDateString()}</Typography>
          <Typography variant="caption" color="textSecondary">via {row.signedOffVia}</Typography>
        </div>
      ),
    },
    {
      id: "approvedByName", label: "Approved By",
      cell: (row: ToolCheckout) => <span>{row.approvedByName || "—"}</span>,
    },
    {
      id: "active", label: "Status",
      cell: (row: ToolCheckout) => {
        switch (rosterStatus(row)) {
          case "reinstatedActive":
            return (
              <span style={{ whiteSpace: "nowrap" }}>
                <StatusLabel label="Active" color={Status.Success} />{" "}
                <Chip size="small" label="Reinstated" variant="outlined" />
              </span>
            );
          case "reinstatedRevoked": {
            const current = checkouts.find(c => c.id === row.reinstatedByCheckoutId);
            return (
              <div>
                <StatusLabel label="Reinstated" color={Status.Default} />
                <Typography variant="caption" color="textSecondary" style={{ display: "block" }}>
                  {current ? `Replaced by the checkout from ${new Date(current.checkedOutAt).toLocaleDateString()}`
                    : "Replaced by a newer checkout"}
                </Typography>
              </div>
            );
          }
          case "expired": return <StatusLabel label="Expired" color={Status.Warning} />;
          case "history": return <StatusLabel label="Renewed" color={Status.Default} />;
          case "active": return <StatusLabel label="Active" color={Status.Success} />;
          default: return <StatusLabel label="Revoked" color={Status.Danger} />;
        }
      },
    },
    { id: "expiresOn", label: "Expiration / training", cell: (row: ToolCheckout) => <CheckoutExpirationActions checkout={row} onSaved={() => { refresh(); refreshCatalog(); }} /> },
    ...(canManage ? [{
      id: "notes", label: "Notes",
      cell: (row: ToolCheckout) => <CheckoutNotes row={row} />,
    }] : []),
  ];

  return (
    <Grid container spacing={3}>
      {!preselectedMember && (
        <Grid size={{ xs: 12 }}>
          <Grid container justifyContent="space-between" alignItems="center" sx={{ columnGap: 2, rowGap: 1.5 }}>
            <div>
              <Typography component="h2" variant="h6">
                {memberView ? "My Tool Checkouts" : "Tool Checkout Roster"}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                {memberView
                  ? "View current and expired checkouts, training plans, and renewal history."
                  : "All member tool checkouts across all shops."}
              </Typography>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {canManage && (
                <Button variant="contained" color="primary" startIcon={<AddIcon />}
                  onClick={() => { setUnmetPrerequisites([]); setCheckoutOpen(true); }}>
                  Check Out Member
                </Button>
              )}
              {canReinstate && selectedCheckout && selectedCheckout.revokedAt && !selectedCheckout.reinstated && (
                <Button variant="outlined" color="primary" startIcon={<RestoreIcon />}
                  onClick={() => setReinstateTarget(selectedCheckout)}>
                  Reinstate Checkout
                </Button>
              )}
              {canManage && selectedCheckout && !selectedCheckout.revokedAt && !selectedCheckout.supersededById && (
                <Button variant="outlined" color="error" startIcon={<BlockIcon />}
                  onClick={() => setRevokeTarget(selectedCheckout)}>
                  Revoke Checkout
                </Button>
              )}
            </div>
          </Grid>
        </Grid>
      )}

      {preselectedMember && canManage && (
        <Grid size={{ xs: 12 }}>
          <Grid container justifyContent="space-between" alignItems="center" sx={{ columnGap: 2, rowGap: 1.5 }}>
            <div />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Button variant="contained" color="primary" startIcon={<AddIcon />}
                onClick={() => { setUnmetPrerequisites([]); setCheckoutOpen(true); }}>
                Add Checkout
              </Button>
              {canReinstate && selectedCheckout && selectedCheckout.revokedAt && !selectedCheckout.reinstated && (
                <Button variant="outlined" color="primary" startIcon={<RestoreIcon />}
                  onClick={() => setReinstateTarget(selectedCheckout)}>
                  Reinstate Checkout
                </Button>
              )}
              {selectedCheckout && !selectedCheckout.revokedAt && !selectedCheckout.supersededById && (
                <Button variant="outlined" color="error" startIcon={<BlockIcon />}
                  onClick={() => setRevokeTarget(selectedCheckout)}>
                  Revoke Checkout
                </Button>
              )}
            </div>
          </Grid>
        </Grid>
      )}

      {/* Filters */}
      <Grid size={{ xs: 12, sm: 4 }}>
        <FormLabel htmlFor="roster-shopFilter">Filter by Shop</FormLabel>
        <Select native fullWidth id="roster-shopFilter" value={shopFilter}
          onChange={e => { setShopFilter((e.target as HTMLSelectElement).value); setToolFilter(""); }}>
          <option value="">All Shops</option>
          {(shops as Shop[]).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Grid>
      {canManage && <Grid size={{ xs: 12, sm: 4 }}>
        <FormLabel htmlFor="roster-toolFilter">Filter by Tool</FormLabel>
        <Select native fullWidth id="roster-toolFilter" value={toolFilter} disabled={!shopFilter}
          onChange={e => setToolFilter((e.target as HTMLSelectElement).value)}>
          <option value="">{shopFilter ? "All Tools in Shop" : "Select a shop first"}</option>
          {filterTools.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Grid>}
      {<Grid size={{ xs: 6, sm: 2 }}>
        <FormLabel htmlFor="roster-statusFilter">Status</FormLabel>
        <Select native fullWidth id="roster-statusFilter" value={statusFilter}
          onChange={e => setActiveFilter((e.target as HTMLSelectElement).value as any)}>
          <option value="active">Active only</option>
          <option value="expired">Expired only</option>
          <option value="history">Renewal history</option>
          <option value="revoked">Revoked only</option>
          {canManage && <option value="reinstated">Reinstated</option>}
          <option value="all">All</option>
        </Select>
      </Grid>}

      {canFilterMembers && <Grid size={{ xs: 12 }}>
        <FormControlLabel
          control={<Checkbox checked={includeInactiveMembers}
            onChange={e => setIncludeInactiveMembers(e.target.checked)} />}
          label="Include expired, revoked and inactive members" />
      </Grid>}

      {loadError && <Grid size={{ xs: 12 }}><ErrorMessage error={loadError} /></Grid>}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id="checkout-roster-table"
          title={memberView ? "My Checkouts" : preselectedMember ? "Tool Checkouts" : "All Checkouts"}
          loading={isRequesting}
          data={checkouts}
          error={loadError}
          columns={columns}
          rowId={rowId}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId}
          setSelectedIds={canManage ? setSelectedId : undefined}
          renderSearch={true}
        />
      </Grid>

      {checkoutOpen && (
        <CheckoutModal
          shops={modalShops} allShops={shops} tools={modalTools}
          preselectedMember={preselectedMember}
          onClose={() => { setCheckoutOpen(false); refreshRef.current(); refreshCatalog(); }}
          onCheckout={handleCheckout}
          loading={creating} error={createError}
          unmetPrerequisites={unmetPrerequisites}
        />
      )}

      <ReinstateModal
        target={reinstateTarget}
        onClose={() => setReinstateTarget(null)}
        onReinstate={handleReinstate}
        loading={reinstating} error={reinstateError}
      />

      <RevokeModal
        target={revokeTarget}
        onClose={() => setRevokeTarget(null)}
        onRevoke={handleRevoke}
        loading={revoking} error={revokeError}
      />
    </Grid>
  );
};

export default withQueryContext(CheckoutRoster);
