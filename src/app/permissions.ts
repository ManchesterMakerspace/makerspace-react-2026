import { useMemo } from 'react';
import { useAuthState } from 'ui/reducer/hooks';
import { AuthMember } from 'ui/auth/interfaces';

/**
 * UserCapabilities — what a user can DO, not what role they have.
 *
 * Components ONLY check capabilities, never roles directly.
 * Roles (isAdmin, isBoardMember, isResourceManager) are used only in
 * Header.tsx for badge display.
 *
 * To change who has access to a feature, edit computeCapabilities only.
 * Zero component changes needed.
 */
export interface UserCapabilities {
  canViewEventbriteHistory: boolean;
  canScanNfc: boolean;
  canManageNfcCards: boolean;
  canIssueFobs: boolean; // holds the fob-issuer checkout (Rails decides; the server enforces it)
  // Member management
  canViewAllMembers:           boolean; // admin, board, rm
  canEditMembers:              boolean; // admin, board
  canCreateMembers:            boolean; // admin, board
  canChangeOtherPasswords:     boolean; // admin, board
  canViewEmailStatus:          boolean; // admin, board, rm
  canViewOtherPaidMembershipMonths: boolean; // admin, board
  canIncreasePaidMembershipMonths: boolean; // admin ONLY

  // Billing & invoices
  canManageInvoices:           boolean; // admin, board
  canSettleInvoices:           boolean; // admin, board
  canManageBilling:            boolean; // admin, board
  canRefundTransactions:       boolean; // admin, board
  canCancelOtherSubscriptions: boolean; // admin, board
  canManageEarnedMemberships:  boolean; // admin, board

  // Rentals
  canManageRentals:            boolean; // admin, board, rm
  canDeleteRentals:            boolean; // admin, board

  // Shop operations
  canManageShopFees:           boolean; // admin, board, rm
  canManageCheckouts:          boolean; // admin, board, rm, checkoutApprover
  canViewShopQrCodes:         boolean; // admin, board, rm
  canManageCheckoutApprovers:  boolean; // admin, board
  canReviewVolunteer:          boolean;
  canManageVolunteer:          boolean; // admin, board, rm
  canDeleteVolunteerRecords:   boolean; // admin, board

  // System — Portal Settings is admin ONLY
  canViewPortalSettings:       boolean; // admin ONLY

  // Audit log — privileged (admin + board)
  canViewAuditLog:             boolean; // admin, board

  // Analytics dashboard
  canViewAnalytics:            boolean; // admin, board
}

export const computeCapabilities = (user: AuthMember): UserCapabilities => {
  const admin    = !!user?.isAdmin;
  const board    = !!user?.isBoardMember;
  const rm       = !!user?.isResourceManager;
  const approver = !!(user as any)?.isCheckoutApprover;
  const fobIssuer = !!(user as any)?.isFobIssuer;
  const managesShops = rm && ((user as any)?.resourceManagerShopIds || []).length > 0;

  const privileged = admin || board;

  return {
    canViewEventbriteHistory: privileged || rm,
    canScanNfc: !!user?.id && user.status === 'activeMember' && Number(user.expirationTime) > Date.now(),
    canManageNfcCards: privileged && !!user?.id && user.status === 'activeMember' && Number(user.expirationTime) > Date.now(),
    canIssueFobs: fobIssuer && !!user?.id && user.status === 'activeMember' && Number(user.expirationTime) > Date.now(),
    canViewAllMembers:           privileged || rm,
    canEditMembers:              privileged,
    canCreateMembers:            privileged,
    canChangeOtherPasswords:     privileged,
    canViewEmailStatus:          privileged || rm,
    canViewOtherPaidMembershipMonths: privileged,
    canIncreasePaidMembershipMonths: admin,

    canManageInvoices:           privileged,
    canSettleInvoices:           privileged,
    canManageBilling:            privileged,
    canRefundTransactions:       privileged,
    canCancelOtherSubscriptions: privileged,
    canManageEarnedMemberships:  privileged,

    canManageRentals:            privileged || rm,
    canDeleteRentals:            privileged,

    canManageShopFees:           privileged || rm,
    canManageCheckouts:          privileged || managesShops || approver,
    canViewShopQrCodes:         privileged || rm,
    canManageCheckoutApprovers:  privileged,
    canReviewVolunteer:          privileged || rm || approver,
    canManageVolunteer:          privileged || rm,
    canDeleteVolunteerRecords:   privileged,

    canViewPortalSettings:       admin, // admin ONLY
    canViewAuditLog:             privileged,
    canViewAnalytics:            privileged,
  };
};

export const useCapabilities = (): UserCapabilities => {
  const { currentUser } = useAuthState();
  return useMemo(() => computeCapabilities(currentUser), [currentUser]);
};
