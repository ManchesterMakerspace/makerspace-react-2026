// @ts-nocheck
import * as React from 'react';
import AffectedToolsField from './AffectedToolsField';
import { useLocation, useNavigate } from 'react-router-dom';
import Grid from "@mui/material/Grid";
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import InputLabel from '@mui/material/InputLabel';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PeopleIcon from '@mui/icons-material/People';
import UndoIcon from '@mui/icons-material/Undo';
import RemoveCircleIcon from '@mui/icons-material/RemoveCircle';
import RepeatIcon from '@mui/icons-material/Repeat';
import RestoreIcon from '@mui/icons-material/Restore';
import ListAltIcon from '@mui/icons-material/ListAlt';

import FormModal from 'ui/common/FormModal';
import ErrorMessage from 'ui/common/ErrorMessage';
import StatefulTable from 'ui/common/table/StatefulTable';
import { Column } from 'ui/common/table/Table';
import { SortDirection } from 'ui/common/table/constants';
import { withQueryContext } from 'ui/common/Filters/QueryContext';
import StatusLabel from 'ui/common/StatusLabel';
import { Status } from 'ui/constants';
import MemberSearchInput from 'ui/common/MemberSearchInput';
import { SelectOption } from 'ui/common/AsyncSelect';
import useReadTransaction from 'ui/hooks/useReadTransaction';
import useWriteTransaction from 'ui/hooks/useWriteTransaction';
import extractTotalItems from 'ui/utils/extractTotalItems';
import { loadClientConfig } from 'api/clientConfig';
import { useCapabilities } from 'app/permissions';

import { VolunteerCredit, VolunteerTask, VolunteerTaskStatus, VolunteerEvent } from 'app/entities/volunteer';
import { Shop, Tool } from 'app/entities/toolCheckout';
import { listManagedShops, listTools } from 'api/toolCheckouts';
import {
  adminListVolunteerCredits,
  adminAwardVolunteerCredit,
  adminApproveVolunteerCredit,
  adminRejectVolunteerCredit,
  adminReverseVolunteerCredit,
  adminDeleteVolunteerCredit,
  adminListVolunteerTasks,
  adminCreateVolunteerTask,
  adminUpdateVolunteerTask,
  adminCompleteVolunteerTask,
  adminCancelVolunteerTask,
  adminReleaseVolunteerTask,
  adminRejectPendingVolunteerTask,
  adminResetTaskCooldown,
  adminDeleteVolunteerTask,
  adminListVolunteerEvents,
  adminCreateVolunteerEvent,
  adminUpdateVolunteerEvent,
  adminCloseVolunteerEvent,
  adminAddEventAttendee,
  adminRemoveEventAttendee,
  adminDeleteVolunteerEvent,
} from 'api/volunteer';

type TabKey = 'credits' | 'tasks' | 'events';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'credits', label: 'Credits' },
  { key: 'tasks',   label: 'Bounty Tasks' },
  { key: 'events',  label: 'Events' },
];

const useVolunteerListNavigation = (tab: 'tasks' | 'events') => {
  const location = useLocation();
  const navigate = useNavigate();
  return React.useCallback((status = '') => {
    const query = new URLSearchParams(location.search);
    query.delete('task');
    query.delete('event');
    query.delete('createTask');
    query.set('tab', tab);
    query.set(tab === 'tasks' ? 'taskStatus' : 'eventStatus', status || 'all');
    navigate({ pathname: location.pathname, search: `?${query.toString()}`, hash: location.hash }, { replace: true });
    // The search-keyed tab remounts; return keyboard focus to its filter.
    requestAnimationFrame(() => document.getElementById(`volunteer-${tab}-status`)?.focus());
  }, [location.pathname, location.search, location.hash, navigate, tab]);
};

// ── Status helpers ────────────────────────────────────────────────────────────

const creditStatusLabel = (status: string): { label: string; color: Status } => {
  switch (status) {
    case 'approved':  return { label: 'Approved',  color: Status.Success };
    case 'pending':   return { label: 'Pending',   color: Status.Warn };
    case 'rejected':  return { label: 'Rejected',  color: Status.Danger };
    case 'reversal':  return { label: 'Reversed',  color: Status.Danger };
    default:          return { label: status,      color: Status.Default };
  }
};

const taskStatusLabel = (status: string): { label: string; color: Status } => {
  switch (status) {
    case 'available':  return { label: 'Available',            color: Status.Success };
    case 'claimed':    return { label: 'Claimed',              color: Status.Info };
    case 'pending':    return { label: 'Pending Verification', color: Status.Warn };
    case 'completed':  return { label: 'Completed',            color: Status.Primary };
    case 'cancelled':  return { label: 'Cancelled',            color: Status.Danger };
    case 'denied':     return { label: 'Denied',               color: Status.Danger };
    case 'reusable':   return { label: 'Reusable',             color: Status.Success };
    case 'repeatable': return { label: 'Repeatable',           color: Status.Success };
    case 'recurring':  return { label: 'Recurring',            color: Status.Success };
    default:           return { label: status,                 color: Status.Default };
  }
};

const approvedOneTimeTask = (task: VolunteerTask) =>
  task.status === 'completed' && !!task.verifiedById && !task.parentTaskId;

function roundedTaskCredit(input: string): number {
  const value = Number(input);
  return Number.isInteger(value) ? value : Math.ceil(value * 10) / 10;
}

const eventStatusLabel = (status: string): { label: string; color: Status } => {
  switch (status) {
    case 'open':   return { label: 'Open',   color: Status.Success };
    case 'closed': return { label: 'Closed', color: Status.Default };
    default:       return { label: status,   color: Status.Default };
  }
};

const MULTI_USE_STATUSES: VolunteerTaskStatus[] = ['reusable', 'repeatable', 'recurring'];
const CANCELLABLE_STATUSES: VolunteerTaskStatus[] = ['available', 'reusable', 'repeatable', 'recurring'];
const EDITABLE_STATUSES: VolunteerTaskStatus[]    = ['available', 'claimed', 'reusable', 'repeatable', 'recurring'];

const WEEKDAYS = [
  { value: 1, label: 'Monday' }, { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' }, { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' }, { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

const TaskWeekdayField = ({ value, recurring, onChange }: { value: string; recurring: boolean; onChange: (value: string) => void }) => (
  <Grid size={{ xs: 12, sm: 6 }}>
    <TextField select label='Day of week' value={value} onChange={event => onChange(event.target.value)}
      fullWidth slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
      helperText='Uses Eastern time. Recurring tasks must also finish their cooldown.'>
      <MenuItem value=''>Any day</MenuItem>
      {WEEKDAYS.map(day => <MenuItem key={day.value} value={String(day.value)}>{day.label}</MenuItem>)}
      {recurring && <MenuItem value='7'>Sunday or Monday</MenuItem>}
    </TextField>
  </Grid>
);

interface VolunteerShopFieldsProps {
  affectedToolIds?: string[];
  onAffectedChange?: (ids: string[]) => void;
  shopLocked?: boolean;
  shopId: string;
  prerequisiteToolIds: string[];
  onShopChange: (shopId: string) => void;
  onPrerequisitesChange: (toolIds: string[]) => void;
}

const VolunteerShopFields: React.FC<VolunteerShopFieldsProps> = ({
  affectedToolIds,
  onAffectedChange,
  shopId,
  prerequisiteToolIds,
  onShopChange,
  onPrerequisitesChange,
  shopLocked = false,
}) => {
  const { data: shops = [] } = useReadTransaction(
    listManagedShops, {}, undefined, 'volunteer-managed-shops'
  );
  const { data: tools = [], error: toolsError, refresh: retryTools } = useReadTransaction(
    listTools, {}, undefined, 'volunteer-managed-tools'
  );
  const availableTools = (tools as Tool[]).filter(tool => tool.shopId === shopId);

  return (
    <>
      <Grid size={{ xs: 12 }}>
        <FormControl fullWidth disabled={shopLocked}>
          <InputLabel id='volunteer-shop-label'>Shop (optional)</InputLabel>
          <Select
            labelId='volunteer-shop-label'
            value={shopId}
            label='Shop (optional)'
            onChange={event => onShopChange(event.target.value as string)}>
            <MenuItem value=''><em>No shop</em></MenuItem>
            {(shops as Shop[]).map(shop => (
              <MenuItem key={shop.id} value={shop.id}>{shop.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>
      {onAffectedChange && <Grid size={{ xs: 12 }}>
        {toolsError ? <Alert severity="error" action={<Button onClick={retryTools}>Retry</Button>}>
          Unable to load tools.
        </Alert> : <AffectedToolsField tools={tools} shopId={shopId} value={affectedToolIds || []} onChange={onAffectedChange} />}
      </Grid>}
      <Grid size={{ xs: 12 }}>
        <FormControl fullWidth disabled={!shopId}>
          <InputLabel id='volunteer-prerequisites-label'>Prerequisite tool checkouts (optional)</InputLabel>
          <Select
            labelId='volunteer-prerequisites-label'
            multiple
            value={prerequisiteToolIds}
            label='Prerequisite tool checkouts (optional)'
            onChange={event => onPrerequisitesChange(
              typeof event.target.value === 'string'
                ? event.target.value.split(',')
                : event.target.value as string[]
            )}
            renderValue={selected => (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {(selected as string[]).map(id => {
                  const tool = availableTools.find(candidate => candidate.id === id);
                  return <Chip key={id} size='small' label={`${tool?.name || id}${tool?.outOfService ? ' - Out of service' : ''}`} />;
                })}
              </div>
            )}>
            {availableTools.map(tool => (
              <MenuItem key={tool.id} value={tool.id}>
                <Checkbox checked={prerequisiteToolIds.includes(tool.id)} />
                <ListItemText primary={`${tool.name}${tool.outOfService ? " - Out of service" : ""}`} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>
    </>
  );
};

// ── Shared Modals ─────────────────────────────────────────────────────────────

interface ReasonModalProps {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  loading: boolean;
  error: string;
}

const ReasonModal: React.FC<ReasonModalProps> = ({ title, isOpen, onClose, onSubmit, loading, error }) => {
  const [reason, setReason] = React.useState('');
  React.useEffect(() => { if (!isOpen) setReason(''); }, [isOpen]);
  return (
    <FormModal id='volunteer-reason' title={title} isOpen={isOpen} closeHandler={onClose}
      onSubmit={() => reason.trim() && onSubmit(reason)} loading={loading} error={error}>
      <TextField label='Reason' value={reason} onChange={e => setReason(e.target.value)}
        fullWidth required multiline rows={2} autoFocus />
    </FormModal>
  );
};

// ── Award Credit Modal ──────────────────────────────────────────────────────
//
// Admin/RM directly award a credit to a member. Always submitted as 'pending' —
// requires a separate approval (Approve button, above) before it counts toward
// the member's totals or triggers notifications/discount checks.

interface AwardCreditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (memberId: string, description: string, creditValue: number) => void;
  loading: boolean;
  error: string;
}

const AwardCreditModal: React.FC<AwardCreditModalProps> = ({ isOpen, onClose, onSubmit, loading, error }) => {
  const [selectedMember, setSelectedMember] = React.useState<SelectOption | null>(null);
  const [creditValue, setCreditValue]       = React.useState('');
  const [description, setDescription]       = React.useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedMember(null);
      setCreditValue('');
      setDescription('');
    }
  }, [isOpen]);

  const numericValue = parseFloat(creditValue);
  const validValue   = !isNaN(numericValue) && numericValue > 0;
  const canSubmit    = !!selectedMember?.id && description.trim().length > 0 && validValue;

  return (
    <FormModal id='award-volunteer-credit' title='Award Credit' isOpen={isOpen} closeHandler={onClose}
      onSubmit={() => canSubmit && onSubmit(selectedMember.id, description.trim(), numericValue)}
      submitText='Award' loading={loading} error={error}>
      <div style={{ marginBottom: 16 }}>
        <MemberSearchInput name='award-credit-member-search' ariaLabel='Member receiving credit' placeholder='Search by name or email'
          initialSelection={selectedMember} onChange={setSelectedMember} />
      </div>
      <TextField label='Credit Value' type='number' value={creditValue}
        onChange={e => setCreditValue(e.target.value)}
        inputProps={{ min: 0, step: 'any' }}
        helperText='Must be a positive number'
        error={creditValue !== '' && !validValue}
        fullWidth required margin='normal' />
      <TextField label='Description' value={description} onChange={e => setDescription(e.target.value)}
        fullWidth required multiline rows={2} margin='normal' />
    </FormModal>
  );
};

// ── Credits Tab ───────────────────────────────────────────────────────────────

const CreditsTabInner: React.FC = () => {
  const { canDeleteVolunteerRecords: isAdmin } = useCapabilities();

  const [statusFilter, setStatusFilter]   = React.useState('');
  const [selectedIds, setSelectedIds]     = React.useState<string[]>([]);
  const [reverseTarget, setReverseTarget] = React.useState<string | null>(null);
  const [awardModalOpen, setAwardModalOpen] = React.useState(false);

  const { isRequesting, data: credits = [], response, refresh, error: loadError } =
    useReadTransaction(adminListVolunteerCredits, { status: statusFilter || undefined }, undefined, `volunteer-credits-${statusFilter}`);

  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const onSuccess = React.useCallback(() => {
    setSelectedIds([]);
    setReverseTarget(null);
    refreshRef.current();
  }, []);

  const { call: approveCredit, isRequesting: approving, error: approveError } = useWriteTransaction(adminApproveVolunteerCredit, onSuccess);
  const { call: rejectCredit,  isRequesting: rejecting, error: rejectError }  = useWriteTransaction(adminRejectVolunteerCredit, onSuccess);
  const { call: reverseCredit, isRequesting: reversing, error: reverseError } = useWriteTransaction(adminReverseVolunteerCredit, onSuccess);
  const { call: deleteCredit,  isRequesting: deleting,  error: deleteError }  = useWriteTransaction(adminDeleteVolunteerCredit, onSuccess);

  const onAwardSuccess = React.useCallback(() => {
    setAwardModalOpen(false);
    refreshRef.current();
  }, []);
  const { call: awardCredit, isRequesting: awarding, error: awardError } = useWriteTransaction(adminAwardVolunteerCredit, onAwardSuccess);

  const selectedCredit = selectedIds.length === 1
    ? (credits as VolunteerCredit[]).find(c => c.id === selectedIds[0])
    : null;
  const selectedCredits = (credits as VolunteerCredit[]).filter(c => selectedIds.includes(c.id));
  const canDeleteCredits = isAdmin && !isRequesting && !loadError && selectedIds.length > 0 &&
    selectedCredits.length === selectedIds.length;

  const columns: Column<VolunteerCredit>[] = [
    {
      id: 'member',
      label: 'Member',
      defaultSortDirection: SortDirection.Asc,
      cell: (row: VolunteerCredit) => (
        <div>
          <Typography variant='body2' color={row.status === 'reversal' ? 'error.main' : undefined}>
            <strong>{row.memberName}</strong>
          </Typography>
          <Typography variant='caption' color='textSecondary'>
            {new Date(row.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            {row.issuedByName && ` — ${row.issuedByName}`}
          </Typography>
          {row.status === 'reversal' && row.reversedByName && (
            <Typography variant='caption' color='error' style={{ display: 'block' }}>
              Reversed by: {row.reversedByName}
            </Typography>
          )}
        </div>
      ),
    },
    {
      id: 'description',
      label: 'Description',
      cell: (row: VolunteerCredit) => (
        <div>
          <Typography variant='body2'>{row.description}</Typography>
          {row.taskTitle && (
            <Typography variant='caption' color='textSecondary'>Task: {row.taskTitle}</Typography>
          )}
          {row.status === 'reversal' && row.reversalReason && (
            <Typography variant='caption' color='error' style={{ display: 'block' }}>
              Reason: {row.reversalReason}
            </Typography>
          )}
          {row.reversed && (
            <Typography variant='caption' color='error' style={{ display: 'block' }}>
              Reversed — see reversal record
            </Typography>
          )}
        </div>
      ),
    },
    {
      id: 'creditValue',
      label: 'Credits',
      cell: (row: VolunteerCredit) => (
        <Typography variant='body2' color={row.creditValue < 0 ? 'error.main' : undefined}>
          {row.creditValue > 0 ? `+${row.creditValue}` : row.creditValue}
        </Typography>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      cell: (row: VolunteerCredit) => {
        const s = creditStatusLabel(row.status);
        return (
          <div>
            <StatusLabel label={s.label} color={s.color} />
            {row.discountApplied && !row.reversed && (
              <div><StatusLabel label='Discount Applied' color={Status.Primary} /></div>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <Grid container spacing={2} alignItems='center'>
          <Grid size={{ xs: 12, sm: 3 }}>
            <FormLabel id='volunteer-credits-status-label'>Filter by Status</FormLabel>
            <Select labelId='volunteer-credits-status-label' value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value as string); setSelectedIds([]); }}
              fullWidth displayEmpty>
              <MenuItem value=''>All</MenuItem>
              <MenuItem value='pending'>Pending</MenuItem>
              <MenuItem value='approved'>Approved</MenuItem>
              <MenuItem value='rejected'>Rejected</MenuItem>
              <MenuItem value='reversal'>Reversals</MenuItem>
            </Select>
          </Grid>
          <Grid size={{ xs: 12, sm: 9 }}>
            <Grid container spacing={1} justifyContent='flex-end' alignItems='flex-end' style={{ height: '100%' }}>
              <Grid>
                <Button variant='contained' color='primary' size='small' startIcon={<AddIcon />}
                  onClick={() => setAwardModalOpen(true)}>
                  Award Credit
                </Button>
              </Grid>
              {selectedCredit?.status === 'pending' && (
                <>
                  <Grid>
                    <Button variant='contained' color='primary' size='small'
                      disabled={approving} startIcon={<CheckIcon />}
                      onClick={() => approveCredit({ id: selectedCredit.id })}>
                      Approve
                    </Button>
                  </Grid>
                  <Grid>
                    <Button variant='outlined' color='secondary' size='small'
                      disabled={rejecting} startIcon={<CloseIcon />}
                      onClick={() => rejectCredit({ id: selectedCredit.id })}>
                      Reject
                    </Button>
                  </Grid>
                </>
              )}
              {isAdmin && selectedCredit?.status === 'approved' && !selectedCredit.reversed && (
                <Grid>
                  <Button variant='outlined' color='secondary' size='small'
                    startIcon={<UndoIcon />}
                    onClick={() => setReverseTarget(selectedCredit.id)}>
                    Reverse Credit
                  </Button>
                </Grid>
              )}
              {canDeleteCredits && (
                <Grid>
                  <Button variant='outlined' color='secondary' size='small'
                    disabled={deleting} startIcon={<DeleteIcon />}
                    onClick={() => { if (canDeleteCredits) selectedCredits.forEach(credit => deleteCredit({ id: credit.id })); }}>
                    Delete ({selectedIds.length})
                  </Button>
                </Grid>
              )}
            </Grid>
          </Grid>
        </Grid>
      </Grid>

      {(approveError || rejectError || deleteError) && (
        <Grid size={{ xs: 12 }}>
          <ErrorMessage error={approveError || rejectError || deleteError} />
        </Grid>
      )}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id='volunteer-credits-table'
          title='Volunteer Credits'
          loading={isRequesting}
          data={credits as VolunteerCredit[]}
          error={loadError}
          columns={columns}
          rowId={(c: VolunteerCredit) => c.id}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedIds}
          setSelectedIds={(ids: unknown) => setSelectedIds(ids as string[])}
          renderSearch={true}
        />
      </Grid>

      <ReasonModal
        title='Reverse Credit'
        isOpen={!!reverseTarget}
        onClose={() => setReverseTarget(null)}
        onSubmit={reason => reverseCredit({ id: reverseTarget, reason })}
        loading={reversing}
        error={reverseError}
      />

      <AwardCreditModal
        isOpen={awardModalOpen}
        onClose={() => setAwardModalOpen(false)}
        onSubmit={(memberId, description, creditValue) =>
          awardCredit({ body: { memberId, description, creditValue } })}
        loading={awarding}
        error={awardError}
      />
    </Grid>
  );
};

const CreditsTab = withQueryContext(CreditsTabInner);

// ── Tasks Tab ─────────────────────────────────────────────────────────────────

type TaskType = 'available' | 'reusable' | 'repeatable' | 'recurring';

interface TaskFormState {
  title: string;
  description: string;
  creditValue: string;
  taskType: TaskType;
  affectedToolIds: string[];
  days: string;
  dayOfWeek: string;
  shopId: string;
  prerequisiteToolIds: string[];
}

const emptyTaskForm = (shopId = ''): TaskFormState => ({
  title: '', description: '', creditValue: '1', taskType: 'available', days: '7', dayOfWeek: '',
  shopId, prerequisiteToolIds: [], affectedToolIds: [],
});

interface CreateTaskModalProps {
  isOpen: boolean;
  initialShopId?: string;
  onClose: () => void;
  onSave: (state: TaskFormState) => void;
  loading: boolean;
  error: string;
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen, initialShopId = '', onClose, onSave, loading, error
}) => {
  const [form, setForm] = React.useState<TaskFormState>(
    () => emptyTaskForm(initialShopId)
  );
  const [maxCredit, setMaxCredit] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!isOpen) setForm(emptyTaskForm(initialShopId));
  }, [isOpen, initialShopId]);
  React.useEffect(() => {
    if (!isOpen) return;
    let current = true;
    setMaxCredit(null);
    loadClientConfig({ refresh: true }).then(config => {
      const maximum = Number(config.volunteer_task_max_credit);
      if (current && Number.isFinite(maximum) && maximum > 0) setMaxCredit(maximum);
    }).catch(() => {
      // Saving still uses authoritative server validation if configuration cannot load.
    });
    return () => { current = false; };
  }, [isOpen]);

  const set = (key: keyof TaskFormState) => (e: React.ChangeEvent<HTMLInputElement | { value: unknown }>) =>
    setForm(prev => ({ ...prev, [key]: e.target.value as string }));

  const numericCredit = roundedTaskCredit(form.creditValue);
  const creditTooHigh = maxCredit !== null && numericCredit > maxCredit;
  const invalidCredit = !Number.isFinite(numericCredit) || numericCredit <= 0 || creditTooHigh;
  const valid = form.title.trim() && form.description.trim() && !invalidCredit &&
    (form.taskType !== 'recurring' || (Number.isSafeInteger(Number(form.days)) && Number(form.days) > 0));
  const creditHelper = creditTooHigh
    ? `Credit value cannot exceed the configured maximum of ${maxCredit} credits.`
    : invalidCredit ? 'Enter a positive credit value.'
      : maxCredit !== null ? `Maximum ${maxCredit} credits.` : 'Enter a positive credit value. The configured maximum is checked when you save.';

  return (
    <FormModal id='create-volunteer-task' title='Create Bounty Task' isOpen={isOpen} closeHandler={onClose}
      onSubmit={() => valid && onSave({ ...form, creditValue: String(numericCredit) })} submitDisabled={!valid} loading={loading} error={error}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField label='Title' value={form.title} onChange={set('title')} fullWidth required autoFocus />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField label='Description' value={form.description} onChange={set('description')}
            fullWidth multiline rows={3} required />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label='Credit Value' value={form.creditValue} onChange={set('creditValue')}
            type='number' slotProps={{ htmlInput: { min: 0, ...(maxCredit !== null && { max: maxCredit }), step: 'any' } }}
            fullWidth required error={invalidCredit} helperText={creditHelper} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControl fullWidth>
            <InputLabel id='task-type-label'>Task Type</InputLabel>
            <Select labelId='task-type-label' value={form.taskType} label='Task Type'
              onChange={e => setForm(prev => ({ ...prev, taskType: e.target.value as TaskType,
                ...(e.target.value === 'available' || (prev.dayOfWeek === '7' && e.target.value !== 'recurring')
                  ? { dayOfWeek: '' } : {}) }))}>
              <MenuItem value='available'>Standard (one-time)</MenuItem>
              <MenuItem value='reusable'>Reusable (any member once)</MenuItem>
              <MenuItem value='repeatable'>Repeatable (any member, unlimited)</MenuItem>
              <MenuItem value='recurring'>Recurring (repeatable with cooldown)</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        {form.taskType !== 'available' && <TaskWeekdayField value={form.dayOfWeek} recurring={form.taskType === 'recurring'}
          onChange={dayOfWeek => setForm(prev => ({ ...prev, dayOfWeek }))} />}
        {form.taskType === 'recurring' && (
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label='Recurrence Interval (days)' value={form.days} onChange={set('days')}
              type='number' slotProps={{ htmlInput: { min: 1, step: 1 } }} fullWidth required
              helperText='How many days before the task can be claimed again' />
          </Grid>
        )}
        <VolunteerShopFields
          shopId={form.shopId}
          affectedToolIds={form.affectedToolIds}
          onAffectedChange={affectedToolIds => setForm(prev => ({ ...prev, affectedToolIds }))}
          prerequisiteToolIds={form.prerequisiteToolIds}
          onShopChange={shopId => setForm(prev => ({
            ...prev,
            shopId,
            affectedToolIds: [],
            prerequisiteToolIds: [],
          }))}
          onPrerequisitesChange={prerequisiteToolIds => setForm(prev => ({
            ...prev,
            prerequisiteToolIds,
          }))}
        />
        {form.taskType !== 'available' && (
          <Grid size={{ xs: 12 }}>
            <Typography variant='caption' color='textSecondary'>
              {form.taskType === 'reusable'   && 'Each member may claim this task once. The original task stays on the board.'}
              {form.taskType === 'repeatable' && 'Members may claim this task as many times as they want.'}
              {form.taskType === 'recurring'  && `Members may claim this task repeatedly, but it will be hidden for ${form.days || '?'} day(s) after each claim.`}
            </Typography>
          </Grid>
        )}
      </Grid>
    </FormModal>
  );
};

interface EditTaskModalProps {
  canEditCredits: boolean;
  task: VolunteerTask | null;
  onClose: () => void;
  onSave: (id: string, body: Partial<VolunteerTask> & { days?: number | null }) => void;
  loading: boolean;
  error: string;
}

export const EditTaskModal: React.FC<EditTaskModalProps> = ({ task, onClose, onSave, loading, error, canEditCredits }) => {
  const [creditValue, setCreditValue] = React.useState('');
  const [title, setTitle]             = React.useState('');
  const [description, setDescription] = React.useState('');
  const [days, setDays]               = React.useState('');
  const [dayOfWeek, setDayOfWeek]     = React.useState('');
  const [shopId, setShopId]           = React.useState('');
  const [prerequisiteToolIds, setPrerequisiteToolIds] = React.useState<string[]>([]);
  const [affectedToolIds, setAffectedToolIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (task) {
      setCreditValue(String(task.creditValue));
      setTitle(task.title);
      setDescription(task.description);
      setDays(task.days != null ? String(task.days) : '');
      setDayOfWeek(task.dayOfWeek != null ? String(task.dayOfWeek) : '');
      setShopId(task.shopId || '');
      setPrerequisiteToolIds(task.prerequisiteToolIds || []);
      setAffectedToolIds(task.affectedToolIds || []);
    } else {
      setAffectedToolIds([]);
      setTitle(''); setDescription(''); setDays(''); setDayOfWeek('');
      setShopId(''); setPrerequisiteToolIds([]);
    }
  }, [task]);

  if (!task) return null;
  const isRecurring = task.status === 'recurring';
  const hasWeekday = MULTI_USE_STATUSES.includes(task.status) && !task.parentTaskId && !task.isChildTask && !task.ticketId;
  const numericDays = Number(days);
  const invalidDays = isRecurring && (!days.trim() || !Number.isSafeInteger(numericDays) || numericDays <= 0);
  const invalidCredit = canEditCredits && (!Number.isFinite(Number(creditValue)) || Number(creditValue) <= 0);

  return (
    <FormModal id='edit-volunteer-task' title='Edit Task' isOpen={!!task} closeHandler={onClose}
      submitDisabled={invalidDays || invalidCredit}
      onSubmit={() => !invalidDays && !invalidCredit && task && title.trim() && onSave(task.id, {
        title, description,
        ...(canEditCredits ? { creditValue: roundedTaskCredit(creditValue) } : {}),
        ...(!task.ticketId ? { days: isRecurring ? numericDays : undefined, shopId: shopId || null } : {}),
        ...(hasWeekday ? { dayOfWeek: dayOfWeek === '' ? null : Number(dayOfWeek) } : {}),
        prerequisiteToolIds,
        affectedToolIds,
      })}
      loading={loading} error={error}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField label='Title' value={title} onChange={e => setTitle(e.target.value)} fullWidth required autoFocus />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField label='Description' value={description} onChange={e => setDescription(e.target.value)}
            fullWidth multiline rows={3} />
        </Grid>
        {hasWeekday && <TaskWeekdayField value={dayOfWeek} recurring={isRecurring} onChange={setDayOfWeek} />}
        {isRecurring && (
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField label='Recurrence Interval (days)' value={days} onChange={e => setDays(e.target.value)}
              type='number' slotProps={{ htmlInput: { min: 1, step: 1 } }} fullWidth required
              error={invalidDays}
              helperText={invalidDays ? 'Enter a positive whole number of days.' : 'Days before the task can be claimed again'} />
          </Grid>
        )}
        {canEditCredits && <Grid size={{ xs: 12 }}>
          <TextField label='Credit Value' type='number' value={creditValue} onChange={e => setCreditValue(e.target.value)}
            slotProps={{ htmlInput: { min: 0, step: 'any' } }} fullWidth required
            error={invalidCredit}
            helperText='Enter a positive credit value. Admin and board edits have no upper limit and are recorded in the audit log.' />
        </Grid>}
        <VolunteerShopFields
          shopLocked={!!task.ticketId}
          affectedToolIds={affectedToolIds}
          onAffectedChange={setAffectedToolIds}
          shopId={shopId}
          prerequisiteToolIds={prerequisiteToolIds}
          onShopChange={value => {
            setShopId(value);
            setAffectedToolIds([]);
            setPrerequisiteToolIds([]);
          }}
          onPrerequisitesChange={setPrerequisiteToolIds}
        />
      </Grid>
    </FormModal>
  );
};

// ── Child tasks drill-down view ───────────────────────────────────────────────

interface ChildTasksViewProps {
  parentTask: VolunteerTask;
  onBack: () => void;
  onActionSuccess: () => void;
  isAdmin: boolean;
}

const ChildTasksViewInner: React.FC<ChildTasksViewProps> = ({ parentTask, onBack, onActionSuccess, isAdmin }) => {
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [releaseTarget, setRelease]   = React.useState<VolunteerTask | null>(null);
  const [rejectTarget, setReject]     = React.useState<VolunteerTask | null>(null);

  const { isRequesting, data: children = [], response, refresh, error: loadError } =
    useReadTransaction(
      adminListVolunteerTasks,
      { parentTaskId: parentTask.id },
      undefined,
      `volunteer-tasks-children-${parentTask.id}`
    );

  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const onSuccess = React.useCallback(() => {
    setSelectedIds([]); setRelease(null); setReject(null);
    refreshRef.current();
    onActionSuccess();
  }, [onActionSuccess]);

  const { call: completeTask, isRequesting: completing, error: completeError } = useWriteTransaction(adminCompleteVolunteerTask, onSuccess);
  const { call: releaseTask,  isRequesting: releasing,  error: releaseError }  = useWriteTransaction(adminReleaseVolunteerTask, onSuccess);
  const { call: rejectTask,   isRequesting: rejecting,  error: rejectError }   = useWriteTransaction(adminRejectPendingVolunteerTask, onSuccess);
  const { call: deleteTask }  = useWriteTransaction(adminDeleteVolunteerTask, onSuccess);

  const selectedChild = selectedIds.length === 1
    ? (children as VolunteerTask[]).find(t => t.id === selectedIds[0])
    : null;
  const selectedChildren = (children as VolunteerTask[]).filter(t => selectedIds.includes(t.id));
  const canDeleteChildren = isAdmin && !isRequesting && !loadError && selectedIds.length > 0 &&
    selectedChildren.length === selectedIds.length &&
    selectedChildren.every(t => !t.ticketId && ['completed', 'denied'].includes(t.status));

  const columns: Column<VolunteerTask>[] = [
    {
      id: 'claimedBy',
      label: 'Claimed By',
      defaultSortDirection: SortDirection.Asc,
      cell: (row: VolunteerTask) => (
        <div>
          <Typography variant='body2'><strong>{row.claimedByName || '—'}</strong></Typography>
          {row.claimedAt && (
            <Typography variant='caption' color='textSecondary'>
              {new Date(row.claimedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </Typography>
          )}
          {row.rejectionReason && (
            <Typography variant='caption' color='error' style={{ display: 'block' }}>
              Reason: {row.rejectionReason}
            </Typography>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      cell: (row: VolunteerTask) => {
        const s = taskStatusLabel(row.status);
        return <StatusLabel label={s.label} color={s.color} />;
      },
    },
  ];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <Grid container spacing={1} alignItems='center'>
          <Grid>
            <Button size='small' startIcon={<ArrowBackIcon />} onClick={onBack}>
              Back to Tasks
            </Button>
          </Grid>
          <Grid>
            <Typography variant='subtitle1'>
              Claims for: <strong>#{parentTask.taskNumber} — {parentTask.title}</strong>
            </Typography>
          </Grid>
        </Grid>
      </Grid>

      <Grid size={{ xs: 12 }}>
        <Grid container spacing={1} justifyContent='flex-end' alignItems='flex-end'>
          {selectedChild?.status === 'pending' && (
            <>
              <Grid>
                <Button variant='contained' color='primary' size='small' startIcon={<CheckIcon />}
                  disabled={completing}
                  onClick={() => completeTask({ id: selectedChild.id, claimToken: selectedChild.claimToken })}>
                  Verify
                </Button>
              </Grid>
              <Grid>
                <Button variant='outlined' color='secondary' size='small' startIcon={<CloseIcon />}
                  onClick={() => setReject(selectedChild)}>
                  Reject
                </Button>
              </Grid>
            </>
          )}
          {selectedChild && ['claimed', 'pending'].includes(selectedChild.status) && (
            <Grid>
              <Button variant='outlined' color='secondary' size='small'
                onClick={() => setRelease(selectedChild)}>
                Release
              </Button>
            </Grid>
          )}
          {canDeleteChildren && (
            <Grid>
              <Button variant='outlined' color='error' size='small' startIcon={<DeleteIcon />}
                onClick={() => { if (canDeleteChildren) selectedChildren.forEach(task => deleteTask({ id: task.id })); }}>
                Delete ({selectedIds.length})
              </Button>
            </Grid>
          )}
        </Grid>
      </Grid>

      {(completeError || releaseError || rejectError) && (
        <Grid size={{ xs: 12 }}>
          <ErrorMessage error={completeError || releaseError || rejectError} />
        </Grid>
      )}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id='volunteer-child-tasks-table'
          title={`Claims (${(children as VolunteerTask[]).length})`}
          loading={isRequesting}
          data={children as VolunteerTask[]}
          error={loadError}
          columns={columns}
          rowId={(t: VolunteerTask) => t.id}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedIds}
          setSelectedIds={(ids: unknown) => setSelectedIds(ids as string[])}
          renderSearch={false}
        />
      </Grid>

      <ReasonModal title='Release Claim' isOpen={!!releaseTarget} onClose={() => setRelease(null)}
        onSubmit={reason => releaseTask({ id: releaseTarget.id, claimToken: releaseTarget.claimToken, reason })}
        loading={releasing} error={releaseError} />

      <ReasonModal title='Reject Claim Completion' isOpen={!!rejectTarget} onClose={() => setReject(null)}
        onSubmit={reason => rejectTask({ id: rejectTarget.id, claimToken: rejectTarget.claimToken, reason })}
        loading={rejecting} error={rejectError} />
    </Grid>
  );
};

const ChildTasksView = withQueryContext(ChildTasksViewInner);

// ── Main Tasks Tab ────────────────────────────────────────────────────────────

const TasksTabInner: React.FC<{ search: string }> = ({ search }) => {
  const { canDeleteVolunteerRecords: isAdmin } = useCapabilities();
  const query = new URLSearchParams(search);
  const initialShopId = query.get('shop') || '';
  const showTaskList = useVolunteerListNavigation('tasks');
  const taskStatus = query.get('taskStatus');

  const [linkedTaskId, setLinkedTaskId] = React.useState(query.get('task') || '');
  const linkedSelectionApplied = React.useRef(false);
  const [statusFilter, setStatusFilter] = React.useState(
    query.get('task') || !['available', 'reusable', 'repeatable', 'recurring', 'claimed',
      'pending', 'completed', 'cancelled', 'denied'].includes(taskStatus) ? '' : taskStatus
  );
  const [selectedIds, setSelectedIds]   = React.useState<string[]>([]);
  const [createOpen, setCreateOpen]     = React.useState(
    query.get('createTask') === 'true'
  );
  const [editTarget, setEditTarget]     = React.useState<VolunteerTask | null>(null);
  const [releaseTarget, setRelease]     = React.useState<VolunteerTask | null>(null);
  const [rejectTarget, setReject]       = React.useState<VolunteerTask | null>(null);
  // When set, renders the child drill-down view instead of the main table
  const [drillParent, setDrillParent]   = React.useState<VolunteerTask | null>(null);

  const { isRequesting, data: tasks = [], response, refresh, error: loadError } =
    useReadTransaction(
      adminListVolunteerTasks,
      { status: statusFilter || undefined, parentsOnly: statusFilter !== '' && statusFilter !== 'pending' },
      undefined,
      `volunteer-tasks-${statusFilter}`
    );

  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const onSuccess = React.useCallback(() => {
    setCreateOpen(false); setEditTarget(null);
    setRelease(null); setReject(null);
    setSelectedIds([]);
    refreshRef.current();
  }, []);

  const { call: createTask,      isRequesting: creating,       error: createError }      = useWriteTransaction(adminCreateVolunteerTask, onSuccess);
  const { call: updateTask,      isRequesting: updating,       error: updateError }      = useWriteTransaction(adminUpdateVolunteerTask, onSuccess);
  const { call: completeTask,    isRequesting: completing,     error: completeError }    = useWriteTransaction(adminCompleteVolunteerTask, onSuccess);
  const { call: cancelTask }     = useWriteTransaction(adminCancelVolunteerTask, onSuccess);
  const { call: deleteTask }     = useWriteTransaction(adminDeleteVolunteerTask, onSuccess);
  const { call: releaseTask,     isRequesting: releasing,      error: releaseError }     = useWriteTransaction(adminReleaseVolunteerTask, onSuccess);
  const { call: rejectTask,      isRequesting: rejecting,      error: rejectError }      = useWriteTransaction(adminRejectPendingVolunteerTask, onSuccess);
  const { call: resetCooldown,   isRequesting: resetting,      error: resetError }       = useWriteTransaction(adminResetTaskCooldown, onSuccess);

  const selectedTask = selectedIds.length === 1
    ? (tasks as VolunteerTask[]).find(t => t.id === selectedIds[0])
    : null;
  const displayedTasks = linkedTaskId
    ? (tasks as VolunteerTask[]).filter(t => t.id === linkedTaskId)
    : tasks;
  const selectedTasks = (tasks as VolunteerTask[]).filter(t => selectedIds.includes(t.id));
  const canDeleteTasks = isAdmin && !isRequesting && !loadError && selectedIds.length > 0 &&
    selectedTasks.length === selectedIds.length &&
    selectedTasks.every(t => !t.ticketId && ['completed', 'cancelled', 'denied'].includes(t.status));

  React.useEffect(() => {
    if (!linkedSelectionApplied.current && linkedTaskId && !isRequesting && !loadError &&
        (tasks as VolunteerTask[]).some(t => t.id === linkedTaskId)) {
      linkedSelectionApplied.current = true;
      setSelectedIds([linkedTaskId]);
    }
  }, [linkedTaskId, isRequesting, loadError, tasks]);

  // Claim count per parent task id — derived from loaded tasks.
  // The admin index with parentsOnly=true doesn't include child docs, so we fetch
  // the count by passing children_only with a per-parent filter in the drill-down view.
  // For the summary column we show the info we do have: next_available as a proxy.

  if (drillParent) {
    return (
      <ChildTasksView
        parentTask={drillParent}
        onBack={() => { setDrillParent(null); refreshRef.current(); }}
        onActionSuccess={() => refreshRef.current()}
        isAdmin={isAdmin}
      />
    );
  }

  const columns: Column<VolunteerTask>[] = [
    {
      id: 'title',
      label: 'Task',
      defaultSortDirection: SortDirection.Asc,
      cell: (row: VolunteerTask) => (
        <div>
          <Typography variant='body2'>
            <strong>#{row.taskNumber} — {row.title}</strong>
          </Typography>
          <Typography variant='caption' color='textSecondary'>{row.description}</Typography>
          {row.shopName && (
            <Typography variant='caption' color='primary' style={{ display: 'block' }}>
              Shop: {row.shopName}
            </Typography>
          )}
          {row.affectedToolNames?.length > 0 && (
            <Typography variant='caption' color='textSecondary' sx={{ display: 'block' }}>
              Affected tools: {row.affectedToolNames.join(', ')}
            </Typography>
          )}
          {row.prerequisiteToolNames?.length > 0 && (
            <Typography variant='caption' color='textSecondary' style={{ display: 'block' }}>
              Requires: {row.prerequisiteToolNames.join(', ')}
            </Typography>
          )}
          {row.ticketId && <a href={`/fix-tickets/${row.ticketId}`}>View source ticket</a>}
          {row.claimedByName && (
            <Typography variant='caption' color='textSecondary' style={{ display: 'block' }}>
              Claimed by: {row.claimedByName}
            </Typography>
          )}
          {MULTI_USE_STATUSES.includes(row.status) && (
            <Typography variant='caption' color='textSecondary' style={{ display: 'block' }}>
              <RepeatIcon fontSize='small' sx={{ verticalAlign: 'middle', mr: 0.5 }} />
              {row.status === 'recurring' && row.days != null
                ? `Every ${row.days} day${row.days !== 1 ? 's' : ''}`
                : row.status.charAt(0).toUpperCase() + row.status.slice(1)}
              {row.isCoolingDown && row.nextAvailable && (
                <> — cooldown ends {new Date(row.nextAvailable).toLocaleDateString('en-US', {
                  month: 'short', day: 'numeric', timeZone: 'UTC',
                })} at midnight Eastern</>
              )}
            </Typography>
          )}
          {row.rejectionReason && (
            <Typography variant='caption' color='error' style={{ display: 'block' }}>
              Reason: {row.rejectionReason}
            </Typography>
          )}
        </div>
      ),
    },
    {
      id: 'creditValue',
      label: 'Credits',
      cell: (row: VolunteerTask) => <Typography variant='body2'>{row.creditValue}</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      cell: (row: VolunteerTask) => {
        const s = taskStatusLabel(row.status);
        return (
          <div>
            {approvedOneTimeTask(row) ? (
              <Tooltip title='Claimed and approved, release the task to allow future claims' describeChild>
                <span tabIndex={0}><StatusLabel label={s.label} color={s.color} /></span>
              </Tooltip>
            ) : <StatusLabel label={s.label} color={s.color} />}
            {row.isCoolingDown && (
              <div><StatusLabel label='Cooling Down' color={Status.Warn} /></div>
            )}
          </div>
        );
      },
    },
    {
      id: 'claims',
      label: 'Claims',
      cell: (row: VolunteerTask) => {
        if (!MULTI_USE_STATUSES.includes(row.status)) return null;
        return (
          <Tooltip title='View individual claims for this task'>
            <Chip
              icon={<ListAltIcon />}
              label='View'
              size='small'
              clickable
              onClick={e => { e.stopPropagation(); setDrillParent(row); }}
            />
          </Tooltip>
        );
      },
    },
  ];

  return (
    <Grid container spacing={2}>
      {linkedTaskId && (
        <Grid size={{ xs: 12 }}>
          <Alert severity={!isRequesting && !loadError && displayedTasks.length === 0 ? 'warning' : 'info'}
            action={<Button color='inherit' size='small' onClick={() => { setLinkedTaskId(''); setSelectedIds([]); showTaskList(); }}>Show all tasks</Button>}>
            {!isRequesting && !loadError && displayedTasks.length === 0
              ? 'This task is unavailable. It may have been deleted.'
              : 'Showing the task linked from your review notification.'}
          </Alert>
        </Grid>
      )}
      <Grid size={{ xs: 12 }}>
        <Grid container spacing={2} alignItems='center'>
          <Grid size={{ xs: 12, sm: 3 }}>
            <FormLabel id='volunteer-tasks-status-label'>Filter by Status</FormLabel>
            <Select id='volunteer-tasks-status' labelId='volunteer-tasks-status-label' value={statusFilter}
              onChange={e => {
                const status = e.target.value as string;
                setStatusFilter(status); setLinkedTaskId(''); setSelectedIds([]);
                showTaskList(status);
              }}
              fullWidth displayEmpty>
              <MenuItem value=''>All</MenuItem>
              <MenuItem value='available'>Available</MenuItem>
              <MenuItem value='reusable'>Reusable</MenuItem>
              <MenuItem value='repeatable'>Repeatable</MenuItem>
              <MenuItem value='recurring'>Recurring</MenuItem>
              <MenuItem value='claimed'>Claimed</MenuItem>
              <MenuItem value='pending'>Pending Verification</MenuItem>
              <MenuItem value='completed'>Completed</MenuItem>
              <MenuItem value='cancelled'>Cancelled</MenuItem>
              <MenuItem value='denied'>Denied</MenuItem>
            </Select>
          </Grid>
          <Grid size={{ xs: 12, sm: 9 }}>
            <Grid container spacing={1} justifyContent='flex-end' alignItems='flex-end'>
              <Grid>
                <Button variant='contained' color='primary' size='small' startIcon={<AddIcon />}
                  onClick={() => setCreateOpen(true)}>
                  Create Task
                </Button>
              </Grid>
              {selectedTask && EDITABLE_STATUSES.includes(selectedTask.status) && (
                <Grid>
                  <Button variant='outlined' size='small' startIcon={<EditIcon />}
                    onClick={() => setEditTarget(selectedTask)}>
                    Edit
                  </Button>
                </Grid>
              )}
              {selectedTask?.status === 'pending' && (
                <>
                  <Grid>
                    <Button variant='contained' color='primary' size='small' startIcon={<CheckIcon />}
                      disabled={completing}
                      onClick={() => completeTask({ id: selectedTask.id, claimToken: selectedTask.claimToken })}>
                      Verify
                    </Button>
                  </Grid>
                  <Grid>
                    <Button variant='outlined' color='secondary' size='small' startIcon={<CloseIcon />}
                      onClick={() => setReject(selectedTask)}>
                      Reject
                    </Button>
                  </Grid>
                </>
              )}
              {selectedTask && (['claimed', 'pending'].includes(selectedTask.status) || approvedOneTimeTask(selectedTask)) && (
                <Grid>
                  <Button variant='outlined' color='secondary' size='small'
                    onClick={() => setRelease(selectedTask)}>
                    Release
                  </Button>
                </Grid>
              )}
              {selectedTask?.status === 'recurring' && selectedTask.isCoolingDown && (
                <Grid>
                  <Tooltip title='Clear the cooldown so this task becomes immediately claimable again'>
                    <Button variant='outlined' size='small' startIcon={<RestoreIcon />}
                      disabled={resetting}
                      onClick={() => resetCooldown({ id: selectedTask.id })}>
                      Reset Cooldown
                    </Button>
                  </Tooltip>
                </Grid>
              )}
              {selectedTask && CANCELLABLE_STATUSES.includes(selectedTask.status) && (
                <Grid>
                  <Button variant='outlined' color='secondary' size='small' startIcon={<CloseIcon />}
                    onClick={() => cancelTask({ id: selectedTask.id })}>
                    Cancel
                  </Button>
                </Grid>
              )}
              {canDeleteTasks && (
                <Grid>
                  <Button variant='outlined' color='error' size='small' startIcon={<DeleteIcon />}
                    onClick={() => { if (canDeleteTasks) selectedTasks.forEach(task => deleteTask({ id: task.id })); }}>
                    Delete ({selectedIds.length})
                  </Button>
                </Grid>
              )}
            </Grid>
          </Grid>
        </Grid>
      </Grid>

      {(completeError || releaseError || rejectError || resetError) && (
        <Grid size={{ xs: 12 }}>
          <ErrorMessage error={completeError || releaseError || rejectError || resetError} />
        </Grid>
      )}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id='volunteer-tasks-table'
          title='Bounty Tasks'
          loading={isRequesting}
          data={displayedTasks as VolunteerTask[]}
          error={loadError}
          columns={columns}
          rowId={(t: VolunteerTask) => t.id}
          totalItems={linkedTaskId ? displayedTasks.length : extractTotalItems(response)}
          selectedIds={selectedIds}
          setSelectedIds={(ids: unknown) => setSelectedIds(ids as string[])}
          renderSearch={true}
        />
      </Grid>

      <CreateTaskModal isOpen={createOpen} initialShopId={initialShopId}
        onClose={() => setCreateOpen(false)}
        onSave={form => createTask({ body: {
          title: form.title, description: form.description,
          creditValue: parseFloat(form.creditValue) || 1,
          status: form.taskType as VolunteerTaskStatus,
          days: form.taskType === 'recurring' ? parseInt(form.days, 10) || null : null,
          dayOfWeek: form.taskType !== 'available' && form.dayOfWeek !== '' ? Number(form.dayOfWeek) : null,
          shopId: form.shopId || null,
          affectedToolIds: form.affectedToolIds,
          prerequisiteToolIds: form.prerequisiteToolIds,
        }})}
        loading={creating} error={createError} />

      <EditTaskModal task={editTarget} canEditCredits={isAdmin} onClose={() => setEditTarget(null)}
        onSave={(id, body) => updateTask({ id, body })}
        loading={updating} error={updateError} />

      <ReasonModal title='Release Task' isOpen={!!releaseTarget} onClose={() => setRelease(null)}
        onSubmit={reason => releaseTask({ id: releaseTarget.id, claimToken: releaseTarget.claimToken, reason })}
        loading={releasing} error={releaseError} />

      <ReasonModal title='Reject Task Completion' isOpen={!!rejectTarget} onClose={() => setReject(null)}
        onSubmit={reason => rejectTask({ id: rejectTarget.id, claimToken: rejectTarget.claimToken, reason })}
        loading={rejecting} error={rejectError} />
    </Grid>
  );
};

const TasksTab = withQueryContext(TasksTabInner);

// ── Events Tab ────────────────────────────────────────────────────────────────

interface CreateEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  event?: VolunteerEvent | null;
  onSave: (event: {
    title: string;
    description: string;
    creditValue: number;
    eventDate: string;
    shopId: string | null;
    prerequisiteToolIds: string[];
  }) => void;
  loading: boolean;
  error: string;
}

export const CreateEventModal: React.FC<CreateEventModalProps> = ({ isOpen, onClose, event, onSave, loading, error }) => {
  const [title, setTitle]             = React.useState('');
  const [description, setDescription] = React.useState('');
  const [creditValue, setCreditValue] = React.useState('1');
  const [eventDate, setEventDate]     = React.useState('');
  const [shopId, setShopId]           = React.useState('');
  const [prerequisiteToolIds, setPrerequisiteToolIds] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (isOpen && event) {
      setTitle(event.title);
      setDescription(event.description || '');
      setCreditValue(String(event.creditValue));
      setEventDate(event.eventDate || '');
      setShopId(event.shopId || '');
      setPrerequisiteToolIds(event.prerequisiteToolIds || []);
    } else if (!isOpen || !event) {
      setTitle(''); setDescription(''); setCreditValue('1'); setEventDate('');
      setShopId(''); setPrerequisiteToolIds([]);
    }
  }, [isOpen, event]);
  const numericCredit = Number(creditValue);
  const invalidCredit = !Number.isFinite(numericCredit) || numericCredit <= 0;
  return (
    <FormModal id={event ? 'edit-volunteer-event' : 'create-volunteer-event'}
      title={event ? 'Edit Volunteer Event' : 'Create Volunteer Event'}
      isOpen={isOpen} closeHandler={onClose}
      submitDisabled={!title.trim() || invalidCredit}
      onSubmit={() => title.trim() && !invalidCredit && onSave({
        title,
        description,
        creditValue: numericCredit,
        eventDate,
        shopId: shopId || null,
        prerequisiteToolIds,
      })}
      loading={loading} error={error}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField label='Title' value={title} onChange={e => setTitle(e.target.value)} fullWidth required autoFocus />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField label='Description' value={description} onChange={e => setDescription(e.target.value)}
            fullWidth multiline rows={2} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label='Credit Value' value={creditValue} onChange={e => setCreditValue(e.target.value)}
            type='number' slotProps={{ htmlInput: { min: 0, step: 'any' } }} fullWidth required
            error={invalidCredit} helperText='Enter a positive credit value.' />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label='Event Date' value={eventDate} onChange={e => setEventDate(e.target.value)}
            type='date' fullWidth slotProps={{ inputLabel: { shrink: true } }} />
        </Grid>
        <VolunteerShopFields
          shopId={shopId}
          prerequisiteToolIds={prerequisiteToolIds}
          onShopChange={value => {
            setShopId(value);
            setPrerequisiteToolIds([]);
          }}
          onPrerequisitesChange={setPrerequisiteToolIds}
        />
      </Grid>
    </FormModal>
  );
};

interface AddAttendeeModalProps {
  eventId: string | null;
  onClose: () => void;
  onAdd: (memberId: string) => void;
  loading: boolean;
  error: string;
}

const AddAttendeeModal: React.FC<AddAttendeeModalProps> = ({ eventId, onClose, onAdd, loading, error }) => {
  const [selectedMember, setSelectedMember] = React.useState<SelectOption | null>(null);
  React.useEffect(() => { if (!eventId) setSelectedMember(null); }, [eventId]);
  return (
    <FormModal id='add-event-attendee' title='Add Attendee' isOpen={!!eventId} closeHandler={onClose}
      onSubmit={() => selectedMember?.id && onAdd(selectedMember.id)}
      loading={loading} error={error}>
      <MemberSearchInput name='event-attendee-search' ariaLabel='Event attendee' placeholder='Search by name or email'
        initialSelection={selectedMember} onChange={setSelectedMember} />
    </FormModal>
  );
};

interface ManageAttendeesModalProps {
  event: VolunteerEvent | null;
  onClose: () => void;
  onRemove: (memberId: string) => void;
  removing: boolean;
  error: string;
}

const ManageAttendeesModal: React.FC<ManageAttendeesModalProps> = ({ event, onClose, onRemove, removing, error }) => {
  if (!event) return null;
  return (
    <FormModal id='manage-event-attendees' title={`Attendees — ${event.title}`}
      isOpen={!!event} closeHandler={onClose} onSubmit={onClose} submitText='Done'
      loading={false} error={error}>
      {event.attendeeIds.length === 0 ? (
        <Typography variant='body2' color='textSecondary'>No attendees checked in yet.</Typography>
      ) : (
        <List dense>
          {event.attendeeIds.map((id, index) => (
            <ListItem key={id} divider={index < event.attendeeIds.length - 1}>
              <ListItemText primary={event.attendeeNames[index] || id} />
              {event.status === 'open' && (
                <ListItemSecondaryAction>
                  <IconButton edge='end' size='small' disabled={removing} onClick={() => onRemove(id)} title='Remove check-in' aria-label={`Remove check-in for ${event.attendeeNames[index] || id}`}>
                    <RemoveCircleIcon fontSize='small' color='error' />
                  </IconButton>
                </ListItemSecondaryAction>
              )}
            </ListItem>
          ))}
        </List>
      )}
    </FormModal>
  );
};

const EventsTabInner: React.FC<{ search: string }> = ({ search }) => {
  const { canDeleteVolunteerRecords: isAdmin } = useCapabilities();

  const query = new URLSearchParams(search);
  const linkedEvent = query.get('event') || '';
  const showEventList = useVolunteerListNavigation('events');
  const eventStatus = query.get('eventStatus');
  const [linkedEventId, setLinkedEventId]          = React.useState(linkedEvent);
  const linkedSelectionApplied = React.useRef(false);
  const [statusFilter, setStatusFilter]            = React.useState(
    linkedEvent || eventStatus === 'all' ? '' : eventStatus === 'closed' ? 'closed' : 'open'
  );
  const [selectedIds, setSelectedIds]              = React.useState<string[]>([]);
  const [createOpen, setCreateOpen]                = React.useState(false);
  const [editTarget, setEditTarget]                = React.useState<VolunteerEvent | null>(null);
  const [addAttendeeTarget, setAddAttendee]        = React.useState<string | null>(null);
  const [manageAttendeesEvent, setManageAttendees] = React.useState<VolunteerEvent | null>(null);

  const { isRequesting, data: events = [], response, refresh, error: loadError } =
    useReadTransaction(adminListVolunteerEvents, { status: statusFilter || undefined }, undefined, `volunteer-events-${statusFilter}`);

  const refreshRef = React.useRef(refresh);
  React.useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  const onSuccess = React.useCallback(() => {
    setCreateOpen(false); setEditTarget(null); setAddAttendee(null); setSelectedIds([]);
    refreshRef.current();
  }, []);

  const onRemoveSuccess = React.useCallback(() => {
    refreshRef.current();
    setManageAttendees(prev => prev ? (events as VolunteerEvent[]).find(e => e.id === prev.id) || null : null);
  }, [events]);

  const { call: createEvent,    isRequesting: creating,         error: createError }         = useWriteTransaction(adminCreateVolunteerEvent, onSuccess);
  const { call: updateEvent,    isRequesting: updating,         error: updateError }         = useWriteTransaction(adminUpdateVolunteerEvent, onSuccess);
  const { call: closeEvent,     isRequesting: closing,          error: closeError }          = useWriteTransaction(adminCloseVolunteerEvent, onSuccess);
  const { call: addAttendee,    isRequesting: addingAttendee,   error: addAttendeeError }    = useWriteTransaction(adminAddEventAttendee, onSuccess);
  const { call: removeAttendee, isRequesting: removingAttendee, error: removeAttendeeError } = useWriteTransaction(adminRemoveEventAttendee, onRemoveSuccess);
  const { call: deleteEvent }   = useWriteTransaction(adminDeleteVolunteerEvent, onSuccess);

  const selectedEvent = selectedIds.length === 1
    ? (events as VolunteerEvent[]).find(e => e.id === selectedIds[0])
    : null;
  const displayedEvents = linkedEventId
    ? (events as VolunteerEvent[]).filter(e => e.id === linkedEventId)
    : events;
  const selectedEvents = (events as VolunteerEvent[]).filter(e => selectedIds.includes(e.id));
  const canDeleteEvents = isAdmin && !isRequesting && !loadError && selectedIds.length > 0 &&
    selectedEvents.length === selectedIds.length && selectedEvents.every(e => e.status === 'closed');

  React.useEffect(() => {
    if (!linkedSelectionApplied.current && linkedEventId && !isRequesting && !loadError &&
        (events as VolunteerEvent[]).some(e => e.id === linkedEventId)) {
      linkedSelectionApplied.current = true;
      setSelectedIds([linkedEventId]);
    }
  }, [linkedEventId, isRequesting, loadError, events]);

  const columns: Column<VolunteerEvent>[] = [
    {
      id: 'title',
      label: 'Event',
      defaultSortDirection: SortDirection.Asc,
      cell: (row: VolunteerEvent) => (
        <div>
          <Typography variant='body2'><strong>E{row.eventNumber} — {row.title}</strong></Typography>
          {row.description && <Typography variant='caption' color='textSecondary'>{row.description}</Typography>}
          {row.shopName && (
            <Typography variant='caption' color='primary' style={{ display: 'block' }}>
              Shop: {row.shopName}
            </Typography>
          )}
          {row.prerequisiteToolNames?.length > 0 && (
            <Typography variant='caption' color='textSecondary' style={{ display: 'block' }}>
              Requires: {row.prerequisiteToolNames.join(', ')}
            </Typography>
          )}
          {row.eventDate && (
            <Typography variant='caption' color='textSecondary' style={{ display: 'block' }}>
              {new Date(row.eventDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </Typography>
          )}
        </div>
      ),
    },
    { id: 'creditValue', label: 'Credits', cell: (row: VolunteerEvent) => <Typography variant='body2'>{row.creditValue}</Typography> },
    { id: 'attendees',   label: 'Attendees', cell: (row: VolunteerEvent) => <Typography variant='body2'>{row.attendeeCount}</Typography> },
    {
      id: 'status',
      label: 'Status',
      cell: (row: VolunteerEvent) => { const s = eventStatusLabel(row.status); return <StatusLabel label={s.label} color={s.color} />; },
    },
  ];

  return (
    <Grid container spacing={2}>
      {linkedEventId && (
        <Grid size={{ xs: 12 }}>
          <Alert severity={!isRequesting && !loadError && displayedEvents.length === 0 ? 'warning' : 'info'}
            action={<Button color='inherit' size='small' onClick={() => { setLinkedEventId(''); setSelectedIds([]); showEventList(); }}>Show all events</Button>}>
            {!isRequesting && !loadError && displayedEvents.length === 0
              ? 'This event is unavailable. It may have been deleted.'
              : 'Showing the event linked from your review notification.'}
          </Alert>
        </Grid>
      )}
      <Grid size={{ xs: 12 }}>
        <Grid container spacing={2} alignItems='center'>
          <Grid size={{ xs: 12, sm: 3 }}>
            <FormLabel id='volunteer-events-status-label'>Filter by Status</FormLabel>
            <Select id='volunteer-events-status' labelId='volunteer-events-status-label' value={statusFilter}
              onChange={e => {
                const status = e.target.value as string;
                setStatusFilter(status); setLinkedEventId(''); setSelectedIds([]);
                showEventList(status);
              }}
              fullWidth displayEmpty>
              <MenuItem value=''>All</MenuItem>
              <MenuItem value='open'>Open</MenuItem>
              <MenuItem value='closed'>Closed</MenuItem>
            </Select>
          </Grid>
          <Grid size={{ xs: 12, sm: 9 }}>
            <Grid container spacing={1} justifyContent='flex-end' alignItems='flex-end'>
              <Grid>
                <Button variant='contained' color='primary' size='small' startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
                  Create Event
                </Button>
              </Grid>
              {selectedEvent && (
                <>
                  <Grid>
                    <Button variant='outlined' size='small' startIcon={<EditIcon />} onClick={() => setEditTarget(selectedEvent)}>
                      Edit
                    </Button>
                  </Grid>
                  <Grid>
                    <Button variant='outlined' size='small' startIcon={<PeopleIcon />} onClick={() => setManageAttendees(selectedEvent)}>
                      Manage Attendees
                    </Button>
                  </Grid>
                </>
              )}
              {selectedEvent?.status === 'open' && (
                <>
                  <Grid>
                    <Button variant='outlined' size='small' startIcon={<PersonAddIcon />} onClick={() => setAddAttendee(selectedEvent.id)}>
                      Add Attendee
                    </Button>
                  </Grid>
                  <Grid>
                    <Button variant='contained' color='primary' size='small' startIcon={<CheckIcon />}
                      disabled={closing} onClick={() => closeEvent({ id: selectedEvent.id })}>
                      Close Event
                    </Button>
                  </Grid>
                </>
              )}
              {canDeleteEvents && (
                <Grid>
                  <Button variant='outlined' color='error' size='small' startIcon={<DeleteIcon />}
                    onClick={() => { if (canDeleteEvents) selectedEvents.forEach(event => deleteEvent({ id: event.id })); }}>
                    Delete ({selectedIds.length})
                  </Button>
                </Grid>
              )}
            </Grid>
          </Grid>
        </Grid>
      </Grid>

      {(closeError || addAttendeeError || updateError) && (
        <Grid size={{ xs: 12 }}><ErrorMessage error={closeError || addAttendeeError || updateError} /></Grid>
      )}

      <Grid size={{ xs: 12 }}>
        <StatefulTable
          id='volunteer-events-table' title='Volunteer Events'
          loading={isRequesting} data={displayedEvents as VolunteerEvent[]} error={loadError}
          columns={columns} rowId={(e: VolunteerEvent) => e.id}
          totalItems={linkedEventId ? displayedEvents.length : extractTotalItems(response)} selectedIds={selectedIds}
          setSelectedIds={(ids: unknown) => setSelectedIds(ids as string[])} renderSearch={true}
        />
      </Grid>

      <CreateEventModal isOpen={createOpen} onClose={() => setCreateOpen(false)}
        onSave={event => createEvent({ body: event })}
        loading={creating} error={createError} />

      <CreateEventModal isOpen={!!editTarget} event={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={event => updateEvent({ id: editTarget.id, body: event })}
        loading={updating} error={updateError} />

      <AddAttendeeModal eventId={addAttendeeTarget} onClose={() => setAddAttendee(null)}
        onAdd={memberId => addAttendee({ id: addAttendeeTarget, memberId })}
        loading={addingAttendee} error={addAttendeeError} />

      <ManageAttendeesModal event={manageAttendeesEvent} onClose={() => setManageAttendees(null)}
        onRemove={memberId => removeAttendee({ id: manageAttendeesEvent.id, memberId })}
        removing={removingAttendee} error={removeAttendeeError} />
    </Grid>
  );
};

const EventsTab = withQueryContext(EventsTabInner);

// ── Main Page ─────────────────────────────────────────────────────────────────

const AdminVolunteerPage: React.FC = () => {
  const { search } = useLocation();
  const query = new URLSearchParams(search);
  const requestedTab = query.get('tab');
  const initialTab: TabKey = TABS.some(tab => tab.key === requestedTab) ? requestedTab as TabKey :
    query.get('task') || query.get('createTask') === 'true'
      ? 'tasks'
      : query.get('event') ? 'events' : 'credits';
  const [activeTab, setActiveTab] = React.useState<TabKey>(initialTab);
  React.useEffect(() => { setActiveTab(initialTab); }, [search, initialTab]);

  return (
    <Grid container spacing={3} justifyContent='center'>
      <Grid size={{ xs: 12, md: 10 }}>
        <Typography component='h1' variant='h5' gutterBottom>Volunteer</Typography>
        <Typography variant='body2' color='textSecondary'>
          Manage volunteer credits, bounty tasks, and events.
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, md: 10 }}>
        <Tabs aria-label='Volunteer sections' value={activeTab} onChange={(_, val) => setActiveTab(val as TabKey)}
          indicatorColor='primary' textColor='primary' variant='scrollable' scrollButtons='auto'>
          {TABS.map(t => <Tab key={t.key} aria-controls='volunteer-panel' id={`volunteer-tab-${t.key}`} value={t.key} label={t.label} />)}
        </Tabs>
      </Grid>
      <Grid size={{ xs: 12, md: 10 }} role='tabpanel' id='volunteer-panel' aria-labelledby={`volunteer-tab-${activeTab}`}>
        {activeTab === 'credits' && <CreditsTab />}
        {activeTab === 'tasks'   && <TasksTab key={search} search={search} />}
        {activeTab === 'events'  && <EventsTab key={search} search={search} />}
      </Grid>
    </Grid>
  );
};

export default AdminVolunteerPage;
