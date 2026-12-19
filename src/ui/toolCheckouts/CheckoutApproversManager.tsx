// @ts-nocheck
import * as React from "react";
import CheckIcon from "@mui/icons-material/Check";
import useToolGroups from './useToolGroups';
import ToolGroupLoadStatus from './ToolGroupLoadStatus';
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormLabel from "@mui/material/FormLabel";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";

import ApproverTools from "./ApproverTools";
import { toolAvailabilityLabel } from "ui/common/ToolAvailability";
import FormModal from "ui/common/FormModal";
import ErrorMessage from "ui/common/ErrorMessage";
import StatefulTable from "ui/common/table/StatefulTable";
import { Column } from "ui/common/table/Table";
import { SortDirection } from "ui/common/table/constants";
import { withQueryContext } from "ui/common/Filters/QueryContext";
import MemberSearchInput from "ui/common/MemberSearchInput";
import { SelectOption } from "ui/common/AsyncSelect";
import useReadTransaction from "ui/hooks/useReadTransaction";
import { useCheckoutCatalog } from "./CheckoutCatalog";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import extractTotalItems from "ui/utils/extractTotalItems";
import { CheckoutApprover, Shop, Tool } from "app/entities/toolCheckout";
import {
  listCheckoutApprovers,
  adminCreateCheckoutApprover,
  adminUpdateCheckoutApprover,
  adminDeleteCheckoutApprover,
} from "api/toolCheckouts";

const rowId = (a: CheckoutApprover) => a.id;

// ── ApproverModal (Add + Edit) ────────────────────────────────────────────────

interface ApproverModalProps {
  shops: Shop[];
  tools: Tool[];
  existing: CheckoutApprover | null; // null = adding new
  onClose: () => void;
  onSave: (memberId: string, shopIds: string[], toolIds: string[], existingId?: string) => void;
  loading: boolean;
  error: string;
}

export const ApproverModal: React.FC<ApproverModalProps> = ({ shops, tools, existing, onClose, onSave, loading, error }) => {
  const [selectedMember, setSelectedMember] = React.useState<SelectOption | null>(
    existing ? { value: existing.memberId, label: existing.memberName } : null
  );
  const [shopIds, setShopIds] = React.useState<string[]>(existing ? existing.shopIds : []);
  const [toolIds, setToolIds] = React.useState<string[]>(existing ? existing.toolIds || [] : []);
  const groupCatalog = useToolGroups();
  const { groups } = groupCatalog;
  const [toolGroupIds, setToolGroupIds] = React.useState(existing?.toolGroupIds || []);

  // When member selection changes in Add mode, check if they're already an approver
  // (handled by parent via existing prop — if user picks existing member, parent sets existing)
  const toggleShop = (id: string) => {
    setShopIds(prev => {
      if (prev.includes(id)) return prev.filter(s => s !== id);
      setToolIds(current => current.filter(toolId => tools.find(t => t.id === toolId)?.shopId !== id));
      setToolGroupIds(current => current.filter(groupId => groups.find(group => group.id === groupId)?.shopId !== id));
      return [...prev, id];
    });
  };
  const toggleTool = (id: string) =>
    setToolIds(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]);

  const isEditing = !!existing;
  const title = isEditing ? `Edit Approver — ${existing.memberName}` : "Add Checkout Approver";
  const submitText = isEditing ? "Save Changes" : "Add Approver";

  const handleSubmit = () => {
    if (groupCatalog.loading || groupCatalog.error) return;
    if (!shopIds.length && !toolIds.length && !toolGroupIds.length) return;
    if (isEditing) {
      onSave(existing.memberId, shopIds, toolIds, existing.id, toolGroupIds);
    } else if (selectedMember) {
      onSave(selectedMember.value, shopIds, toolIds, undefined, toolGroupIds);
    }
  };

  return (
    <FormModal
      id="approver-modal" isOpen={true} title={title}
      closeHandler={onClose} onSubmit={handleSubmit}
      submitText={submitText} loading={loading} error={error}
      submitDisabled={groupCatalog.loading || !!groupCatalog.error}
    >
      <Grid container spacing={2}>
        {(groupCatalog.loading || groupCatalog.error) && <Grid size={{ xs: 12 }}>
          <ToolGroupLoadStatus loading={groupCatalog.loading} error={groupCatalog.error} onRetry={groupCatalog.refresh} />
        </Grid>}
        {!isEditing && (
          <Grid size={{ xs: 12 }}>
            <FormLabel style={{ marginBottom: 8, display: "block" }}>Member *</FormLabel>
            <MemberSearchInput
              name="approver-member-search" ariaLabel="Member"
              placeholder="Search by name or email"
              onChange={(opt: SelectOption) => setSelectedMember(opt || null)}
              initialSelection={selectedMember}
            />
          </Grid>
        )}
        <Grid size={{ xs: 12 }}>
          <FormLabel style={{ display: "block", marginBottom: 8 }}>
            Checkout approval scope *
          </FormLabel>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {shops.map(s => (
              <Chip
                key={s.id}
                label={s.name}
                size="small"
                onClick={() => toggleShop(s.id)}
                aria-pressed={shopIds.includes(s.id)} icon={shopIds.includes(s.id) ? <CheckIcon /> : undefined}
                color={shopIds.includes(s.id) ? "primary" : "default"}
                variant={shopIds.includes(s.id) ? "filled" : "outlined"}
                clickable
              />
            ))}
          </div>
          <Typography variant="caption" color="textSecondary" display="block" style={{ marginTop: 8 }}>
            Selecting a shop grants approval for all enabled tools in it. Otherwise select individual tools below.
          </Typography>
          {shops.map(shop => (
            <div key={shop.id} style={{ marginTop: 12 }}>
              <Typography variant="body2"><strong>{shop.name}</strong></Typography>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                {tools.filter(tool => tool.shopId === shop.id).map(tool => (
                  <Chip
                    key={tool.id}
                    label={toolAvailabilityLabel(tool)}
                    size="small"
                    disabled={shopIds.includes(shop.id)}
                    onClick={() => toggleTool(tool.id)}
                    aria-pressed={toolIds.includes(tool.id)} icon={toolIds.includes(tool.id) ? <CheckIcon /> : undefined}
                    color={toolIds.includes(tool.id) ? "primary" : "default"}
                    variant={toolIds.includes(tool.id) ? "filled" : "outlined"}
                    clickable
                  />
                ))}
                {groups.filter(group => group.shopId === shop.id).map(group => <Chip key={group.id}
                  label={`${group.name} · Group`} clickable disabled={shopIds.includes(shop.id)}
                  aria-pressed={toolGroupIds.includes(group.id)} icon={toolGroupIds.includes(group.id) ? <CheckIcon /> : undefined}
                  color={toolGroupIds.includes(group.id) ? 'primary' : 'default'}
                  onClick={() => setToolGroupIds(ids => ids.includes(group.id) ? ids.filter(id => id !== group.id) : [...ids, group.id])} />)}
              </div>
            </div>
          ))}
          {shopIds.length === 0 && toolIds.length === 0 && toolGroupIds.length === 0 && (
            <Typography variant="caption" color="error">Select at least one shop, tool, or group.</Typography>
          )}
        </Grid>
      </Grid>
    </FormModal>
  );
};

// ── DeleteApproverModal ───────────────────────────────────────────────────────

interface DeleteApproverModalProps {
  target: CheckoutApprover | null;
  onClose: () => void;
  onDelete: () => void;
  loading: boolean;
  error: string;
}

const DeleteApproverModal: React.FC<DeleteApproverModalProps> = ({ target, onClose, onDelete, loading, error }) => (
  <FormModal id="delete-approver" isOpen={!!target} title="Remove Approver"
    closeHandler={onClose} onSubmit={onDelete} submitText="Remove" loading={loading} error={error}>
    {target && (
      <Typography>
        Remove <strong>{target.memberName}</strong> as a checkout approver?
        They will no longer be able to sign off checkouts via the portal or Slack.
      </Typography>
    )}
  </FormModal>
);

// ── CheckoutApproversManager ──────────────────────────────────────────────────

const CheckoutApproversManager: React.FC = () => {
  const [modalMode, setModalMode] = React.useState<"add" | "edit" | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = React.useState<CheckoutApprover | null>(null);

  const { isRequesting, data: approvers = [], response, refresh, error: loadError } =
    useReadTransaction(listCheckoutApprovers, {}, undefined, "checkout-approvers");
  const { data: shops = [] } = useCheckoutCatalog("shops");
  const { data: tools = [], refresh: refreshCatalog } = useCheckoutCatalog("tools");

  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const onSuccess = React.useCallback(() => {
    setModalMode(null);
    setDeleteTarget(null);
    setSelectedId(undefined);
    refreshRef.current();
    refreshCatalog();
  }, [refreshCatalog]);

  const { call: createApprover, isRequesting: creating, error: createError } =
    useWriteTransaction(adminCreateCheckoutApprover, onSuccess);
  const { call: updateApprover, isRequesting: updating, error: updateError } =
    useWriteTransaction(adminUpdateCheckoutApprover, onSuccess);
  const { call: deleteApprover, isRequesting: deleting, error: deleteError } =
    useWriteTransaction(adminDeleteCheckoutApprover, onSuccess);

  const selectedApprover = approvers.find((a: CheckoutApprover) => a.id === selectedId) || null;

  const handleSave = (memberId: string, shopIds: string[], toolIds: string[], existingId?: string, toolGroupIds: string[] = []) => {
    if (existingId) {
      updateApprover({ id: existingId, body: { shopIds, toolIds, toolGroupIds } });
    } else {
      createApprover({ body: { memberId, shopIds, toolIds, toolGroupIds } });
    }
  };

  const columns: Column<CheckoutApprover>[] = [
    {
      id: "memberName",
      label: "Member",
      defaultSortDirection: SortDirection.Asc,
      cell: (row: CheckoutApprover) => (
        <div>
          <Typography variant="body2"><strong>{row.memberName}</strong></Typography>
          <Typography variant="caption" color="textSecondary">{row.memberEmail}</Typography>
        </div>
      ),
    },
    {
      id: "toolNames",
      label: "Authorized Tools",
      cell: (row: CheckoutApprover) => <ApproverTools approver={row} />,
    },
    {
      id: "toolGroups",
      label: "Authorized Groups",
      cell: (row: CheckoutApprover) => <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(row.toolGroups || []).map(group => <Typography key={group.id} variant="body2">
          {group.name} <Chip label="Group" size="small" />
        </Typography>)}
      </div>,
    },
    {
      id: "shopNames",
      label: "Authorized Shops",
      cell: (row: CheckoutApprover) => (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {row.shopNames?.map(name => (
            <Chip key={name} label={name} size="small" variant="outlined" />
          ))}
        </div>
      ),
    },
  ];

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12 }}>
        <Grid container justifyContent="space-between" alignItems="center" sx={{ columnGap: 2, rowGap: 1.5 }}>
          <div>
            <Typography component="h2" variant="h6">Checkout Approvers</Typography>
            <Typography variant="body2" color="textSecondary">
              Members who can sign off tool checkouts via the portal or Slack slash command,
              scoped to whole shops, individual tools, or groups. RM authority remains separate.
            </Typography>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Button variant="contained" color="primary" startIcon={<AddIcon />} onClick={() => setModalMode("add")}>
              Add Approver
            </Button>
            {selectedId && (
              <>
                <Button
                  variant="outlined"
                  color="primary"
                  startIcon={<EditIcon />}
                  onClick={() => setModalMode("edit")}
                >
                  Edit Scope
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteIcon />}
                  onClick={() => setDeleteTarget(selectedApprover)}
                >
                  Remove Approver
                </Button>
              </>
            )}
          </div>
        </Grid>
      </Grid>

      {loadError && <Grid size={{ xs: 12 }}><ErrorMessage error={loadError} /></Grid>}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id="approvers-table"
          title="Checkout Approvers"
          loading={isRequesting}
          data={approvers as CheckoutApprover[]}
          error={loadError}
          columns={columns}
          rowId={rowId}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId}
          setSelectedIds={setSelectedId}
          renderSearch={false}
        />
      </Grid>

      {modalMode && (
        <ApproverModal
          shops={shops as Shop[]}
          tools={tools as Tool[]}
          existing={modalMode === "edit" ? selectedApprover : null}
          onClose={() => setModalMode(null)}
          onSave={handleSave}
          loading={creating || updating}
          error={createError || updateError}
        />
      )}

      <DeleteApproverModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDelete={() => deleteTarget && deleteApprover({ id: deleteTarget.id })}
        loading={deleting}
        error={deleteError}
      />
    </Grid>
  );
};

export default withQueryContext(CheckoutApproversManager);
