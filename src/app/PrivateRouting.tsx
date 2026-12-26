import CheckoutRequestPage from "ui/workshops/CheckoutRequestPage";
import CheckoutMemberLinkPage from "ui/workshops/CheckoutMemberLinkPage";
import * as React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { Routing, Whitelists } from 'app/constants';
import MembersList from 'ui/member/MembersList';
import MemberDetail from 'ui/member/MemberDetail';
import CheckoutPage from 'ui/checkout/CheckoutPage';
import SettingsContainer from 'ui/settings/SettingsContainer';
import Receipt from 'ui/checkout/Receipt';
import { Permission } from 'app/entities/permission';
import { CollectionOf } from 'app/interfaces';
import SendRegistrationComponent from 'ui/auth/SendRegistrationComponent';
import AgreementContainer from 'ui/documents/AgreementsContainer';
import UnsubscribeEmails from 'ui/member/UnsubscribeEmails';
import { SignUpWorkflow } from 'pages/registration/SignUpWorkflow/SignUpWorkflow';

import RentalSpotDeepLink from 'ui/rentalSpots/RentalSpotDeepLink';
import { useCapabilities } from 'app/permissions';
import { useAuthState } from 'ui/reducer/hooks';
import LoadingOverlay from 'ui/common/LoadingOverlay';
import { defaultLoginDestination } from 'ui/auth/loginDestination';
import { ProviderSourcePrompt } from 'pages/registration/SignUpWorkflow/ProviderSourcePrompt';

const lazyRoute = <T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) => React.lazy(factory);
const HomePage = lazyRoute(() => import(/* webpackChunkName: "member-home" */ 'ui/home/HomePage'));
const GiftCertificates = lazyRoute(() => import(/* webpackChunkName: "gift-certificates" */ 'ui/gifts/GiftCertificates'));
const TourPage = lazyRoute(() => import(/* webpackChunkName: "virtual-tour" */ 'ui/tour/TourPage'));

const RentalsList = lazyRoute(() => import(/* webpackChunkName: "member-rentals", webpackPrefetch: true */ 'ui/rentals/RentalsList'));
const EarnedMembershipsList = lazyRoute(() => import(/* webpackChunkName: "earned-memberships", webpackPrefetch: true */ 'ui/earnedMemberships/EarnedMembershipsList'));
const BillingContainer = lazyRoute(() => import(/* webpackChunkName: "billing", webpackPrefetch: true */ 'ui/billing/BillingContainer'));
const AdminRentalsPage = lazyRoute(() => import(/* webpackChunkName: "admin-rentals", webpackPrefetch: true */ 'ui/admin/rentals/AdminRentalsPage'));
const ShopFeesPage = lazyRoute(() => import(/* webpackChunkName: "admin-shop-fees", webpackPrefetch: true */ 'ui/shopFees/ShopFeesPage'));
const FixTicketsPage = lazyRoute(() => import('ui/fixTickets/FixTicketsPage'));
const FixBountyPage = lazyRoute(() => import('ui/fixTickets/FixBountyPage'));
const ToolCheckoutsPage = lazyRoute(() => import(/* webpackChunkName: "admin-tool-checkouts", webpackPrefetch: true */ 'ui/toolCheckouts/ToolCheckoutsPage'));
const ReservationsPage = lazyRoute(() => import(/* webpackChunkName: "member-reservations", webpackPrefetch: true */ 'ui/reservations/ReservationsPage'));
const WorkshopsPage = lazyRoute(() => import(/* webpackChunkName: "member-workshops", webpackPrefetch: true */ 'ui/workshops/WorkshopsPage'));
const MemberPortalSettings = lazyRoute(() => import(/* webpackChunkName: "admin-portal-settings", webpackPrefetch: true */ 'ui/admin/MemberPortalSettings'));
const JoinHouseholdPage = lazyRoute(() => import(/* webpackChunkName: "household-join" */ 'ui/household/JoinHouseholdPage'));
const SlackIdentityConflictsPage = lazyRoute(() => import(/* webpackChunkName: "admin-slack-identity-conflicts" */ 'ui/admin/SlackIdentityConflictsPage'));
const VolunteerReviewsPage = lazyRoute(() => import('ui/volunteer/VolunteerReviewsPage'));
const AdminVolunteerPage = lazyRoute(() => import(/* webpackChunkName: "admin-volunteer", webpackPrefetch: true */ 'ui/volunteer/AdminVolunteerPage'));
const AdminAnalyticsPage = lazyRoute(() => import(/* webpackChunkName: "admin-analytics", webpackPrefetch: true */ 'ui/admin/AdminAnalyticsPage'));
const FobIssuancePage = lazyRoute(() => import(/* webpackChunkName: "fob-issuance" */ 'ui/fobIssuance/FobIssuancePage'));
const AuditLogPage = lazyRoute(() => import(/* webpackChunkName: "admin-audit-log", webpackPrefetch: true */ 'ui/auditLog/AuditLogPage'));
const EventbriteBrowser = lazyRoute(() => import(/* webpackChunkName: "eventbrite" */ 'ui/eventbrite/EventbriteBrowser'));

interface Props {
  currentUserId: string;
  permissions: CollectionOf<Permission>;
}

/**
 * Logs unauthorized route access and returns to the member's default landing.
 */
const RedirectHome: React.FC<{ currentUserId: string }> = ({ currentUserId }) => {
  const { pathname } = useLocation();
  const { currentUser } = useAuthState();
  const userId = currentUser.id;

  React.useEffect(() => {
    console.warn(
      `[Unauthorized Route Access] User ${userId} attempted to access unknown/unauthorized route: ${pathname}`
    );
  }, [pathname, userId]);

  return <Navigate to={defaultLoginDestination(currentUser)} replace />;
};

const PrivateRouting: React.FC<Props> = ({ currentUserId, permissions }) => {
  const caps = useCapabilities();
  const location = useLocation();
  const { totpEnrollmentRequired, currentUser } = useAuthState();
  const billingEnabled = permissions[Whitelists.billing] || false;
  const earnedMembershipEnabled = caps.canManageEarnedMemberships && permissions[Whitelists.earnedMembership];

  if (totpEnrollmentRequired) {
    return (
      <Routes>
        <Route
          path={`${Routing.Settings}/${Routing.PathPlaceholder.Resource}${Routing.PathPlaceholder.Optional}`}
          element={<SettingsContainer />}
        />
        <Route path='*' element={<Navigate to={`/members/${currentUserId}/settings/security`} replace />} />
      </Routes>
    );
  }

  if (currentUser?.signupSourcePromptPending) return <ProviderSourcePrompt />;

  return (
    <React.Suspense fallback={<LoadingOverlay id="body" />}>
    <Routes>
      <Route path={Routing.Home} element={<HomePage />} />
      <Route path={Routing.GiftCertificates} element={<GiftCertificates key={currentUserId} />} />
      <Route path={Routing.Tour} element={<TourPage />} />
      {/* App owns these authenticated handoffs, preventing competing redirects. */}
      <Route path={Routing.Root} element={null} />
      <Route path={Routing.Login} element={null} />
      <Route path='/auth/callback' element={null} />
      <Route path={Routing.Members} element={<MembersList />} />
      <Route path={`${Routing.Documents}`} element={<AgreementContainer />} />
      <Route path={Routing.SignUp} element={<SignUpWorkflow key={location.state?.giftScan ? location.key : currentUserId} />} />
      <Route path={Routing.HouseholdJoin} element={<JoinHouseholdPage />} />
      <Route path={`${Routing.Settings}/${Routing.PathPlaceholder.Resource}${Routing.PathPlaceholder.Optional}`} element={<SettingsContainer />} />
      <Route path={`${Routing.Profile}/${Routing.PathPlaceholder.Resource}${Routing.PathPlaceholder.Optional}`} element={<MemberDetail />} />
      <Route path={Routing.RentalSpotDeepLink} element={<RentalSpotDeepLink />} />
      <Route path={Routing.Rentals} element={<RentalsList />} />
      {caps.canManageRentals     && <Route path={Routing.AdminRentals}    element={<AdminRentalsPage />} />}
      {caps.canManageShopFees    && <Route path={Routing.ShopFees}         element={<ShopFeesPage />} />}
      <Route path={Routing.ToolCheckouts} element={<ToolCheckoutsPage />} />
      <Route path={Routing.Reservations} element={<ReservationsPage />} />
      <Route path="/tools/:id/request-checkout" element={<CheckoutRequestPage />} />
      <Route path="/tools/:id/check-out-member" element={<CheckoutMemberLinkPage />} />
      <Route path="/fix-tickets" element={<FixTicketsPage />} />
      <Route path="/fix-tickets-report" element={<FixTicketsPage />} />
      <Route path="/fix-tickets/:id" element={<FixTicketsPage />} />
      <Route path="/volunteer/tasks/:id" element={<FixBountyPage />} />
      <Route path={Routing.Workshops} element={<WorkshopsPage />} />
      {caps.canIssueFobs         && <Route path={Routing.IssueFob}         element={<FobIssuancePage />} />}
      {caps.canReviewVolunteer && <Route path={Routing.Volunteer} element={caps.canManageVolunteer ? <AdminVolunteerPage /> : <VolunteerReviewsPage />} />}
      {caps.canViewAnalytics      && <Route path={Routing.Analytics}       element={<AdminAnalyticsPage />} />}
      {caps.canViewPortalSettings && <Route path={Routing.SystemSettings}  element={<MemberPortalSettings />} />}
      {caps.canViewPortalSettings && <Route path={Routing.SlackIdentityConflicts} element={<SlackIdentityConflictsPage />} />}
      {caps.canViewAuditLog      && <Route path={Routing.AuditLog}         element={<AuditLogPage />} />}
      {caps.canViewEventbriteHistory && <Route path={Routing.Eventbrite} element={<EventbriteBrowser />} />}
      {billingEnabled && <Route path={`${Routing.Billing}/${Routing.PathPlaceholder.Resource}${Routing.PathPlaceholder.Optional}`} element={<BillingContainer />} />}
      {billingEnabled && <Route path={Routing.Receipt} element={<Receipt />} />}
      {billingEnabled && <Route path={Routing.Checkout} element={<CheckoutPage />} />}
      <Route path={Routing.SendRegistration} element={<SendRegistrationComponent />} />
      {earnedMembershipEnabled && <Route path={Routing.EarnedMemberships} element={<EarnedMembershipsList />} />}
      <Route path={Routing.Unsubscribe} element={<UnsubscribeEmails />} />
      <Route path='*' element={<RedirectHome currentUserId={currentUserId} />} />
    </Routes>
    </React.Suspense>
  );
};

export default PrivateRouting;
