import { useConfirmation } from "ui/common/ConfirmDialog";
import * as React from "react";
import { useNavigate, useParams } from 'react-router-dom';
import { Link } from "react-router-dom";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import { Member, getMember, listRentals } from "makerspace-ts-api-client";

import { displayMemberExpiration, memberIsResourceManager } from "ui/member/utils";
import { timeToDate } from "ui/utils/timeToDate";
import LoadingOverlay from "ui/common/LoadingOverlay";
import KeyValueItem from "ui/common/KeyValueItem";
import DetailView from "ui/common/DetailView";
import MemberStatusLabel from "ui/member/MemberStatusLabel";
import InvoicesList from "ui/invoice/InvoicesList";
import MemberRentalsTab from "ui/rentals/MemberRentalsTab";
import { ActionButton } from "ui/common/ButtonRow";
import { Whitelists, Routing } from "app/constants";
import { getDetailsForMember } from "./constants";
import { signupSourceSummary } from "./signupSources";
import { eventLabel } from 'api/eventbrite';
import AccessCardForm from "ui/accessCards/AccessCardForm";
import ReportList from "ui/reports/ReportList";
import TransactionsList from "ui/transactions/TransactionsList";
import useReadTransaction from "../hooks/useReadTransaction";
import { useAuthState } from "../reducer/hooks";
import { useCapabilities } from "app/permissions";
import EditMember from "./EditMember";
import RenewMember from "./RenewMember";
import { useGiftFeature } from "ui/gifts/hooks";
import NotificationModal, { Notification } from "./NotificationModal";
import AdminChangePasswordModal from "./AdminChangePasswordModal";
import HouseholdModal from "./HouseholdModal";
import { HouseholdSetupBanner } from "./householdSetup";
import StaffHouseholdPanel from "./StaffHouseholdPanel";
import { ActiveRentalsBanner } from "./activeRentals";
import PreviewMemberContract from "../documents/PreviewMemberContract";
import { SubRoutes } from "ui/settings/SettingsContainer";
import { SubscriptionFilter } from "../subscriptions/SubscriptionFilters";
import { useSearchQuery, useSetSearchQuery } from "hooks/useSearchQuery";
import ChargeButton from "ui/shopFees/ChargeButton";
import MemberCheckoutsTab from "ui/toolCheckouts/MemberCheckoutsTab";
import MemberReservationsTab from "ui/reservations/MemberReservationsTab";
import MemberVolunteerTab from "ui/volunteer/MemberVolunteerTab";
import MemberCheckInActivity from "ui/member/MemberCheckInActivity";
import MemberEmailLogTab from "ui/member/MemberEmailLogTab";
import EventbriteBrowser from 'ui/eventbrite/EventbriteBrowser';
import { EmailStatusIcon, SlackStatusIcon } from "ui/common/ContactStatusIcons";
import GoogleDriveInviteButton from 'ui/member/GoogleDriveInviteButton';
import GoogleDriveProvisioningBlockToggle from 'ui/member/GoogleDriveProvisioningBlockToggle';
import SlackInviteButton from 'ui/member/SlackInviteButton';
import MemberDeleteToggle from 'ui/member/MemberDeleteToggle';
import ContinuousPaidMembership from 'ui/member/ContinuousPaidMembership';
import FirebaseUnlinkButton from "ui/auth/FirebaseUnlinkButton";
import {
  MemberProvisioning,
  ProvisioningStatusChip,
  SlackProvisioningIcon,
} from 'ui/member/ProvisioningStatus';


const getCsrfToken = (): string => {
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
};

const Reset2FAButton: React.FC<{ memberId: string; onReset: () => void }> = ({ memberId, onReset }) => {
  const confirm = useConfirmation();
  const [loading, setLoading] = React.useState(false);
  const [msg, setMsg]         = React.useState('');

  const handleReset = async () => {
    if (!await confirm('Reset this member\'s two-factor authentication? They will be signed out of all active sessions immediately.', 'Reset two-factor authentication', 'Reset')) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/members/${memberId}/totp`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-XSRF-TOKEN': getCsrfToken() },
      });
      if (res.ok) {
        setMsg('2FA reset successfully.');
        onReset();
      } else {
        setMsg('Failed to reset 2FA.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <ActionButton
        key="reset-2fa"
        id="member-detail-reset-2fa"
        color="secondary"
        variant="outlined"
        disabled={loading || !memberId}
        label="Reset 2FA"
        onClick={handleReset}
      />
      {msg && <span style={{ fontSize: '0.8rem', marginLeft: 8 }}>{msg}</span>}
    </>
  );
};

const MemberProfile: React.FC = () => {
  const { memberId, resource } = useParams();
  const navigate = useNavigate();
  const { currentUser: { id: currentUserId, isAdmin }, permissions } = useAuthState();
  const {
    canViewAllMembers,
    canEditMembers,
    canChangeOtherPasswords,
    canViewEmailStatus,
    canManageBilling,
    canManageShopFees,
    canManageCheckoutApprovers,
    canViewAuditLog,
    canViewEventbriteHistory,
  } = useCapabilities();

  const {
    isNewMember
  } = useSearchQuery({
    isNewMember: "newMember"
  });

  // State for tracking initial render to address bug displaying notifications
  const [initRender, setInitRender] = React.useState(true);
  React.useEffect(() => setInitRender(false), []);

  const isOwnProfile = currentUserId === memberId;
  const { data: giftsEnabled } = useGiftFeature();
  const billingEnabled = !!permissions[Whitelists.billing];
  const canChargeMember = canManageShopFees && !isOwnProfile;

  const goToSettings = React.useCallback(() => {
    navigate(Routing.Settings.replace(Routing.PathPlaceholder.MemberId, currentUserId));
  }, [currentUserId]);

  const {
    isRequesting: memberLoading,
    refresh: refreshMember,
    error: memberError,
    data: member = {} as Member
  } = useReadTransaction(getMember, { id: memberId });

  // Another held redemption leaves both the expiration and paid months unchanged.
  const [renewalRevision, recordRenewal] = React.useReducer(value => value + 1, 0);
  const onRenew = React.useCallback(() => {
    recordRenewal();
    refreshMember();
  }, [refreshMember]);

  const [notification, setNotification] = React.useState<Notification>();
  React.useEffect(() => {
    if (!initRender && isOwnProfile && !memberLoading && member.id) {
      if (isNewMember || !member.memberContractOnFile) {
        setNotification(member.memberContractOnFile ? Notification.Welcome : Notification.WelcomeNeedContract);
      } else if (!(member.address && member.address.street)) {
        setNotification(Notification.IdentifcationDetails);
      }
    }
  }, [initRender, isOwnProfile, memberLoading]);

  const { data: rentals = [], isRequesting: rentalsLoading } = useReadTransaction(listRentals, {}, undefined, "listRentals");

  React.useEffect(() => {
    const missingAgreement = rentals.find(rental => !rental.contractOnFile && !["agreement_denied", "cancelled", "denied", "pending"].includes((rental as any).status));
    if (!initRender && isOwnProfile && !rentalsLoading && missingAgreement && !notification) {
      setNotification(Notification.SignRental)
    }
  }, [initRender, isOwnProfile, rentals]);

  const { customerId, earnedMembershipId } = member;
  const isEarnedMember = !!earnedMembershipId && (isOwnProfile || canEditMembers);

  const setSearchQuery = useSetSearchQuery();
  const closeNotification = React.useCallback(() => {
    setSearchQuery({ newMember: "" });
    setNotification(undefined);
    refreshMember();
  }, [refreshMember, setNotification]);

  const goToAgreements = React.useCallback(() => {
    switch (notification) {
      case Notification.SignRental:
        const missingAgreement = rentals.find(rental => !rental.contractOnFile && !["agreement_denied", "cancelled", "denied", "pending"].includes((rental as any).status));
        if (missingAgreement) {
          navigate(
            Routing.Documents
              .replace(Routing.PathPlaceholder.Resource, "rental")
              .replace(Routing.PathPlaceholder.ResourceId, missingAgreement.id)
          );
          break;
        }
      case Notification.WelcomeNeedContract:
        navigate(
          Routing.Documents
            .replace(Routing.PathPlaceholder.Resource, "membership")
            .replace(Routing.PathPlaceholder.ResourceId, "")
        );
        break;
      case Notification.Welcome:
        closeNotification();
        break;
      case Notification.IdentifcationDetails:
        goToSettings();
        break;
    }
  }, [history, rentals, notification, goToSettings, closeNotification]);

  React.useEffect(() => {
    if (memberError && !member.id) {
      navigate(Routing.Members);
    }
  }, [memberError]);

  // The available tabs depend on the loaded member. Choosing a fallback on
  // the first render can redirect /transactions before Payment History exists.
  if (!member.id) {
    return <LoadingOverlay />;
  }

  const memberSubscription = getDetailsForMember(member);
  const provisioning = (member as Member & { provisioning?: MemberProvisioning }).provisioning;
  const memberDisplayName = `${member.firstname} ${member.lastname}`;
  const memberTitle = (member as any).slack?.url
    ? <a href={(member as any).slack.url}>{memberDisplayName}</a>
    : memberDisplayName;
  const showManualSlackDeactivationWarning =
    canViewAllMembers &&
    !isOwnProfile &&
    member.status === "revoked" &&
    !!(member as any).slackManualDeactivationRequired;
  const expiringPaymentCardTypes = (member as any).expiringPaymentCardTypes as string | undefined;
  const showExpiringPaymentWarning =
    !!expiringPaymentCardTypes && (isOwnProfile || canManageBilling);
  const paymentMethodsPath = `${Routing.Settings.replace(Routing.PathPlaceholder.MemberId, member.id)}/${SubRoutes.PaymentMethods}`;
  const mergedAt = (member as any).mergedAt as string | undefined;

  return (
    <>
      {mergedAt && canEditMembers && (
        <div
          id="member-detail-deleted-warning"
          role="alert"
          style={{
            color: "var(--color-text-secondary)",
            fontWeight: 700,
            border: "2px solid var(--color-text-secondary)",
            borderRadius: 4,
            marginBottom: 16,
            padding: "12px 16px",
          }}
        >
          This account was deleted on {new Date(mergedAt).toLocaleDateString()}. It's hidden from member
          lists and search, and its email is free for a new signup to reuse. Use "Restore Account" below to undo this.
        </div>
      )}
      {showExpiringPaymentWarning && (
        <Box
          id="member-expiring-payment-method-warning"
          role="alert"
          sx={{
            color: "error.main",
            fontWeight: 700,
            border: "2px solid",
            borderColor: "error.main",
            borderRadius: "4px",
            marginBottom: 2,
            padding: "12px 16px",
          }}
        >
          {isOwnProfile ? (
            <Link to={paymentMethodsPath} style={{ color: "inherit", textDecoration: "underline" }}>
              Your {expiringPaymentCardTypes.toLowerCase()} payment card(s) expire this month
            </Link>
          ) : (
            <span>{memberDisplayName}&apos;s {expiringPaymentCardTypes} payment card(s) expire this month.</span>
          )}
        </Box>
      )}
      {showManualSlackDeactivationWarning && (
        <Box
          id="member-slack-manual-deactivation-warning"
          role="alert"
          sx={{
            color: "error.main",
            fontWeight: 700,
            border: "2px solid",
            borderColor: "error.main",
            borderRadius: "4px",
            marginBottom: 2,
            padding: "12px 16px",
          }}
        >
          Slack was not deactivated automatically because SLACK_ADMIN_TOKEN is not configured.
          You must manually deactivate this member in Slack.
        </Box>
      )}
      {canEditMembers && <HouseholdSetupBanner member={member} />}
      {canEditMembers && <ActiveRentalsBanner member={member} />}
      <DetailView
        title={memberTitle}
        basePath={`/members/${memberId}`}
        actionButtons={[
          ...isOwnProfile ? [
            <ActionButton
              key="open-settings"
              id="member-detail-open-settings"
              color="primary"
              variant="outlined"
              disabled={memberLoading}
              label="Account Settings"
              onClick={goToSettings}
            />] : [],
          ...isOwnProfile && giftsEnabled ? [
            <ActionButton key="gift-certificates" id="member-detail-gift-certificates"
              label="Gift Certificates" variant="outlined" color="primary"
              onClick={() => navigate(Routing.GiftCertificates)} />
          ] : [],
          ...canEditMembers ? [
            <EditMember member={member} key="edit-member" onEdit={refreshMember}/>,
            <RenewMember member={member} key="renew-member" onRenew={onRenew}/>,
            <AccessCardForm memberId={memberId} key="card-form"/>,
            <AdminChangePasswordModal member={member} key="change-password"/>,
            <HouseholdModal member={member} key="household" onUpdate={refreshMember}/>,
            <GoogleDriveInviteButton member={member} key='google-drive-invite' onProvisioned={refreshMember} />,
            <GoogleDriveProvisioningBlockToggle member={member} key='google-drive-block-toggle' onUpdated={refreshMember} />,
            <SlackInviteButton member={member} key='slack-invite' onProvisioned={refreshMember} />,
            ...((member as any).totpEnabled ? [
              <Reset2FAButton key="reset-2fa" memberId={memberId} onReset={refreshMember} />
            ] : []),
            ...(!isOwnProfile ? [
              <MemberDeleteToggle member={member} key="delete-toggle" onUpdated={refreshMember} />
            ] : [])
          ] : [],
          // Send Charge button — admin and RM, not on own profile
          ...canChargeMember && member.id ? [
            <ChargeButton member={member} key="charge-member" />
          ] : [],
        ]}
        information={(
          <>
            <KeyValueItem label="Email">
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {member.email ? <a id="member-detail-email" href={`mailto:${member.email}`}>{member.email}</a> : "N/A"}
                {canViewEmailStatus && (
                  <>
                    <EmailStatusIcon mailtrap={(member as any).mailtrap} />
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      {provisioning
                        ? <SlackProvisioningIcon provisioning={provisioning} fallbackLinkedName={(member as any).slack?.name} />
                        : <SlackStatusIcon slack={(member as any).slack} />
                      }
                      {(member as any).slack && (
                        <span style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>{(member as any).slack.name}</span>
                      )}
                    </span>
                  </>
                )}
              </span>
            </KeyValueItem>
            <div style={{ paddingBottom: "1em", display: "flex", flexWrap: "wrap" }}>
              <span style={{ marginRight: "2.5em" }}>
                <strong>Signed Up: </strong>
                <span id="member-detail-signup-date">
                  {(member as any).startDate ? timeToDate((member as any).startDate) : "N/A"}
                </span>
              </span>
              <span>
                <strong>Membership Expiration: </strong>
                <span id="member-detail-expiration">{displayMemberExpiration(member)}</span>
              </span>
            </div>
            {canViewAuditLog && provisioning && (
              <>
                <KeyValueItem label="Slack Provisioning">
                  <ProvisioningStatusChip kind="slack" provisioning={provisioning} />
                </KeyValueItem>
                <KeyValueItem label="Google Drive Access">
                  <ProvisioningStatusChip kind="drive" provisioning={provisioning} />
                </KeyValueItem>
              </>
            )}
            <KeyValueItem label="Membership Status">
              <Link to={`/members/${memberId}/checkin-activity`} style={{ textDecoration: "none", color: "inherit" }}>
                <MemberStatusLabel id="member-detail-status" member={member} />
              </Link>
            </KeyValueItem>
            {billingEnabled && <KeyValueItem label="Membership Type">
              <span id="member-detail-type" style={{ marginRight: "1em" }}>{memberSubscription.type}</span>
                {isOwnProfile && !member.subscriptionId && memberSubscription.allowMod && (
                  <Button component={Link as React.ElementType} variant="contained" color="primary" size="small"
                    to={`${Routing.Settings.replace(Routing.PathPlaceholder.MemberId, member.id)}/${SubRoutes.Subscriptions}`}>
                    Create Subscription
                  </Button>
                )}
                {member.subscriptionId && (
                  <span style={{ display: "inline-block", marginRight: "1em" }}>
                    {isOwnProfile && (
                      <Link to={`${Routing.Settings.replace(Routing.PathPlaceholder.MemberId, member.id)}/${SubRoutes.Subscriptions}`}>
                        Manage Subscription
                      </Link>
                    )}
                    {!isOwnProfile && canManageBilling && (
                        <Link to={
                          `${
                            Routing.Billing}/${
                              SubRoutes.Subscriptions}?q=${
                                encodeURIComponent(`${member.subscriptionId}`)
                              }&${SubscriptionFilter.Status}=all`
                        }>
                          Manage Subscription
                        </Link>
                    )}
                  </span>
                )}
                {isAdmin && member.customerId && (
                  <a target="blank" href={`https://www.braintreegateway.com/merchants/vfx5f27bnwwjjyqx/customers/${member.customerId}`}>
                    View in Braintree
                  </a>
                )}
            </KeyValueItem>}
            <ContinuousPaidMembership member={member} />
            {member.notes && <KeyValueItem label="Notes">
              <div id="member-detail-notes" className="preformatted">{member.notes}</div>
            </KeyValueItem>}
            {canEditMembers && (member as any).signupSource && <KeyValueItem label="How they found us">
              <span id="member-detail-signup-source">
                {(member as any).signupEventbriteEventSnapshot ? eventLabel((member as any).signupEventbriteEventSnapshot) : signupSourceSummary((member as any).signupSource, (member as any).signupSourceDetail)}
              </span>
              {(member as any).referredByMemberId && (member as any).referredByMemberName && (
                <div>
                  Referred by <Link id="member-detail-referred-by" to={`${Routing.Members}/${(member as any).referredByMemberId}`}>
                    {(member as any).referredByMemberName}
                  </Link>
                </div>
              )}
            </KeyValueItem>}
            {((member as any).householdRole || canEditMembers) && (
              <KeyValueItem label="Household">
                {(member as any).householdRole === "primary" && (
                  <span id="member-detail-household-role">Primary Member</span>
                )}
                {(member as any).householdRole === "secondary" && (
                  <span id="member-detail-household-role">Secondary Member</span>
                )}
                {/* Keyed off householdRole, not raw groupName -- groupName can
                    still hold a legacy, non-household value (see the rails
                    household_role fix) even once this correctly resolves to
                    no real household, so checking groupName here would leave
                    this blank instead of showing "None". */}
                {!(member as any).householdRole && canEditMembers && (
                  <span id="member-detail-household-role" style={{ color: "var(--color-text-secondary)" }}>None</span>
                )}
                {canEditMembers && !!(member as any).householdRole && <StaffHouseholdPanel memberId={member.id} />}
              </KeyValueItem>
            )}
            {isOwnProfile && <PreviewMemberContract />}
          </>
        )}
        activeResourceName={resource}
        resources={(isOwnProfile || canEditMembers) && [
          ...isEarnedMember ?
          [{
            name: "membership",
            content: <ReportList earnedMembershipId={earnedMembershipId}/>
          }] : [],
          ...billingEnabled ?
          [{
            name: "dues",
            content: <InvoicesList />
          }] : [],
          {
            name: "rentals",
            content: <MemberRentalsTab member={member} onUpdate={refreshMember} />
          },
          {
            name: "checkouts",
            displayName: "Checkouts",
            content: <MemberCheckoutsTab member={member} />
          },
          {
            name: "reservations",
            displayName: "Reservations",
            content: <MemberReservationsTab member={member} />
          },
          ...billingEnabled && (!!customerId || (member as Member & { hasGiftRedemptions?: boolean }).hasGiftRedemptions) ? [{
            name: "transactions",
            displayName: "Payment History",
            content: <TransactionsList member={member} renewalRevision={renewalRevision} />
          }] : [],
          ...isOwnProfile ? [{
            name: "volunteer",
            displayName: "Volunteer",
            content: <MemberVolunteerTab member={member} />
          }] : [],
          ...(isOwnProfile || canManageCheckoutApprovers) ? [{
            name: "checkin-activity",
            displayName: "Check-In Activity",
            content: <MemberCheckInActivity />
          }] : [],
          ...canEditMembers ? [{
            name: "email-log",
            displayName: "Email Log",
            content: <MemberEmailLogTab memberId={memberId} />
          }] : [],
          ...canViewEventbriteHistory ? [{ name: 'eventbrite', displayName: 'Eventbrite', content: <EventbriteBrowser memberId={memberId} /> }] : [],
        ]}
      />
      {notification && <NotificationModal
        notification={notification}
        onSubmit={goToAgreements}
        onClose={closeNotification}
      />}
    </>
  )
};

export default MemberProfile;
