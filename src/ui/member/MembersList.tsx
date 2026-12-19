import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Chip from '@mui/material/Chip';
import { fobReasonLabel } from './renewalReasons';
import Grid from "@mui/material/Grid";
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import Typography from '@mui/material/Typography';

import { displayMemberExpiration, buildProfileRouting } from 'ui/member/utils';
import { SortDirection } from 'ui/common/table/constants';
import { Column } from 'ui/common/table/Table';
import MemberStatusLabel from 'ui/member/MemberStatusLabel';
import { EmailStatusIcon, SlackStatusIcon, TotpStatusIcon, RoleBadge } from 'ui/common/ContactStatusIcons';
import {
  DriveProvisioningIcon,
  MemberProvisioning,
  SlackProvisioningIcon,
} from 'ui/member/ProvisioningStatus';

import { MemberSummary } from 'makerspace-ts-api-client';
import { listMembersWithDeleted } from 'api/members';
import CreateMember from 'ui/member/CreateMember';
import RenewMember from 'ui/member/RenewMember';
import extractTotalItems from '../utils/extractTotalItems';
import useReadTransaction from 'ui/hooks/useReadTransaction';
import StatefulTable from '../common/table/StatefulTable';
import { useQueryContext, withQueryContext } from '../common/Filters/QueryContext';
import { useAuthState } from 'ui/reducer/hooks';
import { useCapabilities } from 'app/permissions';

interface HouseholdSummary {
  displayName?: string;
  display_name?: string;
  role?: 'primary' | 'secondary';
  primaryMemberName?: string;
  primary_member_name?: string;
  memberCount?: number;
  member_count?: number;
}

interface MemberSummaryHouseholdFields extends MemberSummary {
  groupName?: string;
  householdRole?: 'primary' | 'secondary';
  household?: HouseholdSummary;
  provisioning?: MemberProvisioning;
}

// Columns defined individually so getFields can weave them into the correct order.

const nameColumn: Column<MemberSummary> = {
  id: 'lastname',
  label: 'Name',
  cell: (row: MemberSummary) => (
    <span style={(row as any).mergedAt ? { color: 'var(--color-text-secondary)' } : undefined}>
      <Link to={`/members/${row.id}`}>{row.firstname} {row.lastname}</Link>
      {(row as any).mergedAt && (
        <span
          style={{
            marginLeft: 6,
            fontSize: '0.7rem',
            fontWeight: 700,
            color: 'var(--color-text-secondary)',
            border: '1px solid var(--color-text-secondary)',
            borderRadius: 4,
            padding: '1px 4px',
          }}
        >
          DELETED
        </span>
      )}
    </span>
  ),
  defaultSortDirection: SortDirection.Desc,
};

const roleColumn: Column<MemberSummary> = {
  id: 'role',
  label: 'Portal Role',
  cell: (row: MemberSummary) => <RoleBadge role={(row as any).role} />,
};

const expirationColumn: Column<MemberSummary> = {
  id: 'expirationTime',
  label: 'Expiration',
  cell: displayMemberExpiration,
  defaultSortDirection: SortDirection.Desc,
};

const statusColumn: Column<MemberSummary> = {
  id: 'status',
  label: 'Status',
  cell: (row: MemberSummary) => <MemberStatusLabel member={row} />,
};

const totpColumn: Column<MemberSummary> = {
  id: 'totp_status',
  label: '2FA',
  cell: (row: MemberSummary) => <TotpStatusIcon enabled={!!(row as any).totpEnabled} />,
};

const emailStatusColumn: Column<MemberSummary> = {
  id: 'emailStatus',
  label: 'Email Status',
  cell: (row: MemberSummary) => <EmailStatusIcon mailtrap={(row as any).mailtrap} />,
};

const slackStatusColumn: Column<MemberSummary> = {
  id: 'slackStatus',
  label: 'Slack',
  cell: (row: MemberSummary) => {
    const slack = (row as any).slack;
    const provisioning = (row as MemberSummaryHouseholdFields).provisioning;
    const content = (
      <>
        {provisioning
          ? <SlackProvisioningIcon provisioning={provisioning} fallbackLinkedName={slack?.name} />
          : <SlackStatusIcon slack={slack} />
        }
        {slack && <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>{slack.name}</span>}
      </>
    );

    if (slack?.url) {
      return (
        <a href={slack.url} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}>
          {content}
        </a>
      );
    }

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
        {content}
      </span>
    );
  },
};

const driveStatusColumn: Column<MemberSummary> = {
  id: 'driveStatus',
  label: 'Drive',
  cell: (row: MemberSummary) => {
    const provisioning = (row as MemberSummaryHouseholdFields).provisioning;
    return provisioning ? <DriveProvisioningIcon provisioning={provisioning} /> : null;
  },
};

const notesColumn: Column<MemberSummary> = {
  id: 'notes',
  label: 'Notes',
  cell: (row: MemberSummary) => {
    const member = row as MemberSummaryHouseholdFields;
    const household = member.household;
    const householdRole = household?.role || member.householdRole;
    const householdLabel = householdRole === 'primary' ? 'H' : householdRole === 'secondary' ? 'h' : '';
    const householdName = household?.displayName || household?.display_name || member.groupName || 'Household';
    const primaryMemberName = household?.primaryMemberName || household?.primary_member_name;
    const memberCount = household?.memberCount || household?.member_count;

    if (!row.notes && !householdLabel) return null;

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {row.notes && (
          <Tooltip title={row.notes} classes={{ tooltip: 'preformatted' }}>
            <IconButton aria-label={row.notes} size='small'>
              <InfoOutlined fontSize='small' />
            </IconButton>
          </Tooltip>
        )}
        {householdLabel && (
          <Tooltip
            title={
              <>
                <div>{householdName}</div>
                <div>Role: {householdRole === 'primary' ? 'Primary member' : 'Additional member'}</div>
                {primaryMemberName && <div>Primary: {primaryMemberName}</div>}
                {memberCount !== undefined && <div>Total members: {memberCount}</div>}
              </>
            }
          >
            <span
              aria-label={`${householdName} household ${householdRole} member`}
              tabIndex={0}
              style={{
                alignItems: 'center',
                backgroundColor: 'var(--color-warning)',
                borderRadius: '50%',
                color: 'var(--color-warning-contrast)',
                display: 'inline-flex',
                fontSize: 12,
                fontWeight: 700,
                height: 20,
                justifyContent: 'center',
                lineHeight: '20px',
                width: 20,
              }}
            >
              {householdLabel}
            </span>
          </Tooltip>
        )}
      </span>
    );
  },
};

// Column order: Name | [Portal Role] | Expiration | Status | [2FA | Email Status | Slack | Drive | Notes]
// Privileged columns visible to anyone with canViewAll (admin, RM, board).
const getFields = (showPrivileged: boolean, showProvisioning: boolean): Column<MemberSummary>[] => [
  nameColumn,
  ...(showPrivileged ? [roleColumn] : []),
  expirationColumn,
  statusColumn,
  ...(showPrivileged ? [
    totpColumn,
    emailStatusColumn,
    slackStatusColumn,
    ...(showProvisioning ? [driveStatusColumn] : []),
    notesColumn
  ] : []),
];

const rowId = (member: MemberSummary) => member.id;

const MembersList: React.FC = () => {
  const [selectedId, setSelectedId] = React.useState<string>();
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const fobExpiresOn = query.get('fobExpiresOn');
  const fobReason = query.get('fobReason');
  const { params, setParam, changePage } = useQueryContext();
  const clearFobFilter = (key: 'fobExpiresOn' | 'fobReason') => {
    query.delete(key);
    setQuery(query);
    changePage(0);
    setSelectedId(undefined);
  };
  useAuthState(); // required for auth context
  const caps = useCapabilities();
  const canViewAll = caps.canViewAllMembers;
  const canViewProvisioning = caps.canViewAuditLog;
  // "Show deleted accounts" is a distinct view, not a filter that composes
  // with "current members" -- a member can't be both currently active and
  // soft-deleted (soft-delete refuses to run on an active/unexpired
  // member), so combining them would just always show nothing. Checking
  // one clears the other rather than letting both be checked at once.
  const updateFilter = React.useCallback(() => {
    const next = !params.currentMembers;
    setParam('currentMembers', next);
    if (next) setParam('showDeleted', false);
  }, [params, setParam]);
  const updateShowDeleted = React.useCallback(() => {
    const next = !params.showDeleted;
    setParam('showDeleted', next);
    if (next) setParam('currentMembers', false);
  }, [params, setParam]);

  const { isRequesting, data: members = [], response, refresh, error } = useReadTransaction(
    listMembersWithDeleted,
    { ...params, ...(fobExpiresOn && { fobExpiresOn }), ...(fobReason && { fobReason }) }
  );

  const onRenew = React.useCallback(() => { refresh(); }, [refresh]);
  const onCreate = React.useCallback((id: string) => { navigate(buildProfileRouting(id)); }, [navigate]);

  const selectedMember = members.find(member => member.id === selectedId);

  return (
    <Grid container spacing={3} justifyContent='center'>
      <Grid size={{ xs: 12, md: 10 }}>
        {caps.canCreateMembers && (
          <Grid>
            <CreateMember onCreate={onCreate} />
            <RenewMember member={selectedMember} onRenew={onRenew} />
            {fobExpiresOn && <Chip sx={{ m: 1 }} label={`Fobs expiring ${fobExpiresOn}`}
              onDelete={() => clearFobFilter('fobExpiresOn')} />}
            {fobReason && <Chip sx={{ m: 1, maxWidth: '95%', height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 1 } }}
              label={`Active fobs · ${fobReasonLabel(fobReason)}`} onDelete={() => clearFobFilter('fobReason')} />}
            {!fobExpiresOn && !fobReason && <>
            <FormControlLabel
              control={<Checkbox color='primary' value='true' checked={!!params.currentMembers} onChange={updateFilter} />}
              label='View only current members'
            />
            <FormControlLabel
              control={<Checkbox color='primary' value='true' checked={!!params.showDeleted} onChange={updateShowDeleted} />}
              label='Show deleted accounts'
            />
            </>}
          </Grid>
        )}
        {canViewAll && !caps.canCreateMembers && (
          <Grid>
            <Typography variant='body2' color='textSecondary' style={{ marginBottom: 8 }} data-testid='rm-notice'>
              You are viewing members in read-only mode.
            </Typography>
          </Grid>
        )}
        <StatefulTable
          id='members-table'
          title='Members'
          loading={isRequesting}
          data={Object.values(members)}
          error={error}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId}
          setSelectedIds={canViewAll ? setSelectedId : undefined}
          columns={getFields(canViewAll, canViewProvisioning)}
          rowId={rowId}
          renderSearch={canViewAll}
        />
      </Grid>
    </Grid>
  );
};

export default withQueryContext(MembersList, {
  currentMembers: false,
  showDeleted: false,
  orderBy: 'startDate',
  order: SortDirection.Desc,
});
