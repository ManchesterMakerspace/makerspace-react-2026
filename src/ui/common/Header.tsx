// @ts-nocheck
import * as React from "react";
import { Link } from "react-router-dom";
import { RouteComponentProps } from "react-router-dom";
import { withRouter } from 'ui/utils/withRouter';
import { connect } from "react-redux";

import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { Box, Button } from "@mui/material";
import AppearanceMenu from "./AppearanceMenu";
import BrandLogo from "./BrandLogo";
import Divider from "@mui/material/Divider";
import Chip from "@mui/material/Chip";
import { ROLE_BADGE_COLORS } from "ui/common/statusColors";
import MenuIcon from "@mui/icons-material/Menu";
import EventIcon from "@mui/icons-material/Event";
import ConstructionIcon from "@mui/icons-material/Construction";
import CampaignIcon from "@mui/icons-material/Campaign";
import AddCardIcon from "@mui/icons-material/AddCard";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";

import { ScopedThunkDispatch, State as ReduxState } from "ui/reducer";
import { logoutUserAction } from "ui/auth/actions";
import { AuthMember } from "ui/auth/interfaces";
import { Routing, Whitelists } from "app/constants";
import Help from "ui/common/Help";
import ScanNfc, { NfcController } from 'ui/nfc/ScanNfc';
import NfcIcon from '@mui/icons-material/Nfc';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import ScanQr, { QrController } from 'ui/qr/ScanQr';
import { computeCapabilities } from 'app/permissions';

interface OwnProps extends RouteComponentProps<any> {}
interface StateProps {
  currentUser: AuthMember;
  authRequesting: boolean;
  billingEnabled: boolean;
  earnedMembershipEnabled: boolean;
  totpEnrollmentRequired: boolean;
}
interface DispatchProps {
  logout: () => void;
}
interface Props extends OwnProps, StateProps, DispatchProps {}
interface State {
  authOpen: boolean;
  anchorEl: HTMLElement;
}

const roleBadge = (currentUser: AuthMember): JSX.Element | null => {
  if (currentUser.isAdmin) {
    return (
      <Chip
        label="Admin"
        size="small"
        sx={theme => ({
          marginLeft: 1, height: 20, fontSize: 10,
          backgroundColor: ROLE_BADGE_COLORS.admin(theme), color: theme.palette.getContrastText(ROLE_BADGE_COLORS.admin(theme)),
          fontWeight: 700, letterSpacing: "0.05em"
        })}
      />
    );
  }
  if (currentUser.isBoardMember) {
    return (
      <Chip
        label="Board"
        size="small"
        sx={theme => ({
          marginLeft: 1, height: 20, fontSize: 10,
          backgroundColor: ROLE_BADGE_COLORS.board_member(theme), color: theme.palette.getContrastText(ROLE_BADGE_COLORS.board_member(theme)),
          fontWeight: 700, letterSpacing: "0.05em"
        })}
      />
    );
  }
  if (currentUser.isResourceManager) {
    return (
      <Chip
        label="RM"
        size="small"
        sx={theme => ({
          marginLeft: 1, height: 20, fontSize: 10,
          backgroundColor: ROLE_BADGE_COLORS.resource_manager(theme), color: theme.palette.getContrastText(ROLE_BADGE_COLORS.resource_manager(theme)),
          fontWeight: 700, letterSpacing: "0.05em"
        })}
      />
    );
  }
  return null;
};

class Header extends React.Component<Props, State> {
  private nfcScanner = React.createRef<NfcController>();
  private qrScanner = React.createRef<QrController>();

  constructor(props: Props) {
    super(props);
    this.state = { authOpen: false, anchorEl: null };
  }

  private attachMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    this.setState({ anchorEl: event.currentTarget });
  }

  private detachMenu = () => {
    this.setState({ anchorEl: null });
  };

  private renderMenuNavLink = (
    path: string,
    label: string,
    id: string,
    icon?: React.ReactNode
  ) => {
    const match = this.props.location && this.props.location.pathname === path;
    return (
      <MenuItem component={Link} key={id} id={id} to={path} selected={match}
        onClick={this.detachMenu} sx={{ py: 0.75, px: 2, gap: 1 }}>
        {icon}{label}
      </MenuItem>
    );
  }

  private renderLoginLink = () => {
    return (
      <Button component={Link} to={Routing.Login} sx={{ textTransform: "none", width: { xs: "100%", sm: "auto" } }}>
        Already a member? Login
      </Button>
    );
  }

  private renderHambMenu = (): JSX.Element => {
    const { currentUser, billingEnabled, earnedMembershipEnabled } = this.props;
    const { anchorEl } = this.state;
    const menuOpen = Boolean(anchorEl);
    const profileUrl = Routing.Profile.replace(Routing.PathPlaceholder.MemberId, currentUser.id);
    const settingsUrl = Routing.Settings.replace(Routing.PathPlaceholder.MemberId, currentUser.id);

    const caps = computeCapabilities(currentUser);

    // Everyday navigation, including self-service pages available to all members.
    const navigationItems: JSX.Element[] = [
      this.renderMenuNavLink("/fix-tickets", "Fix Tickets", "fix-tickets", <CampaignIcon fontSize="small" />),
      ...(caps.canIssueFobs ? [this.renderMenuNavLink(Routing.IssueFob, "Issue Fob", "issue-fob")] : []),
      ...(earnedMembershipEnabled && caps.canManageEarnedMemberships ? [this.renderMenuNavLink(Routing.EarnedMemberships, "Earned Memberships", "earnedMembership")] : []),
      ...(caps.canViewAllMembers ? [this.renderMenuNavLink(Routing.Members, "Members", "members")] : []),
      ...(caps.canManageRentals ? [this.renderMenuNavLink(Routing.AdminRentals, "Rentals", "rentals")] : []),
      this.renderMenuNavLink(Routing.Reservations, "Reservations", "reservations"),
      ...(caps.canManageShopFees ? [this.renderMenuNavLink(Routing.ShopFees, "Shop Fees", "shop-fees")] : []),
      this.renderMenuNavLink(Routing.ToolCheckouts, "Tool Checkouts", "tool-checkouts"),
      ...(caps.canReviewVolunteer ? [this.renderMenuNavLink(Routing.Volunteer, "Volunteer", "volunteer")] : []),
      this.renderMenuNavLink(
        Routing.Workshops,
        "Workshops",
        "workshops",
        <ConstructionIcon fontSize="small" />
      ),
    ];

    const administrativeItems: JSX.Element[] = [
      ...(caps.canViewAnalytics ? [this.renderMenuNavLink(Routing.Analytics, "Analytics", "analytics")] : []),
      ...(caps.canViewAuditLog ? [this.renderMenuNavLink(Routing.AuditLog, "Audit Log", "audit-log")] : []),
      ...(billingEnabled && caps.canManageBilling ? [this.renderMenuNavLink(Routing.Billing, "Billing", "billing")] : []),
      ...(caps.canViewEventbriteHistory ? [this.renderMenuNavLink(Routing.Eventbrite, "Events", "eventbrite", <EventIcon fontSize="small" />)] : []),
      ...(caps.canViewPortalSettings ? [this.renderMenuNavLink(Routing.SystemSettings, "Portal Settings", "system-settings")] : []),
    ];

    // Settings submenu items - shown for the shorter member menu.
    const settingsSubRoutes = [
      { route: "security", label: "Security", id: "settings-submenu-security" },
    ];

    const settingsItems: JSX.Element[] = settingsSubRoutes.map(({ route, label, id }) => {
      const subSettingsUrl = `${settingsUrl}/${route}`;
      return this.renderMenuNavLink(subSettingsUrl, label, id);
    });

    return (
      <>
        <Box sx={{ display: "flex", alignItems: "center", order: { xs: 1, sm: 0 },
          width: { xs: "100%", sm: "auto" }, minWidth: 0, maxWidth: { sm: "45%" }, pb: { xs: 1, sm: 0 } }}>
          <Typography variant="body1" color="secondary">
            {currentUser.firstname} {currentUser.lastname}
          </Typography>
          {roleBadge(currentUser)}
        </Box>
        <IconButton
          id="menu-button"
          title="Menu"
          color="inherit"
          aria-label="Menu"
          aria-haspopup="menu"
          aria-controls={menuOpen ? "menu-appbar" : undefined}
          aria-expanded={menuOpen}
          onClick={this.attachMenu}
        >
          <MenuIcon />
        </IconButton>
        <Menu
          id="menu-appbar"
          anchorEl={anchorEl}
          transitionDuration={0}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          open={menuOpen}
          onClose={this.detachMenu}
        >
          {/* Member section */}
          {this.renderMenuNavLink(Routing.Home, "Home", "home")}
          {this.renderMenuNavLink(profileUrl, "My Profile", "profile")}
          <MenuItem onClick={() => { this.detachMenu(); this.qrScanner.current?.start(); }} sx={{ gap: 1 }}>
            <QrCodeScannerIcon fontSize="small" />Scan QR
          </MenuItem>
          {caps.canScanNfc && <MenuItem onClick={() => { this.detachMenu(); this.nfcScanner.current?.start(); }} sx={{ gap: 1 }}>
            <NfcIcon fontSize="small" />SCAN NFC
          </MenuItem>}
          {billingEnabled && this.renderMenuNavLink(`${settingsUrl}/subscriptions`, "Subscriptions", "settings-submenu-subscriptions")}
          {billingEnabled && this.renderMenuNavLink(`${settingsUrl}/payment-methods`, "Payment Methods", "settings-submenu-payment-methods", <AddCardIcon fontSize="small" />)}

          {/* Everyday navigation */}
          {navigationItems.length > 0 && <Divider />}
          {navigationItems}

          {/* Settings submenu - shown for the shorter member menu */}
          {navigationItems.length < 5 && settingsItems.length > 0 && <Divider />}
          {navigationItems.length < 5 && settingsItems}

          {/* Logout */}
          <Divider />
          <MenuItem id="logout" onClick={this.logoutUser} sx={{ gap: 1, color: "error.main" }}>
            <ExitToAppIcon fontSize="small" />
            Logout
          </MenuItem>

          {/* Administrative tools stay at the bottom, with no empty separator. */}
          {administrativeItems.length > 0 && <Divider id="administrative-menu-divider" />}
          {administrativeItems}
        </Menu>
        <ScanNfc ref={this.nfcScanner} hiddenTrigger />
        <ScanQr ref={this.qrScanner} />
      </>
    );
  }

  private logoutUser = () => {
    const { logout } = this.props;
    logout();
    this.detachMenu();
  }

  public render(): JSX.Element {
    const { currentUser, authRequesting, totpEnrollmentRequired } = this.props;
    return (
      <AppBar color="default" style={{ marginBottom: "1em" }} position="static" title="Manchester Makerspace">
        <Toolbar sx={{ flexWrap: "wrap" }}>
          <Box sx={{ flex: 1, minWidth: 90 }}><BrandLogo header /></Box>
          <AppearanceMenu />
          <Help />
          {currentUser.id
            ? (!totpEnrollmentRequired && this.renderHambMenu())
            : (!authRequesting && this.props.location?.pathname !== Routing.Login && this.renderLoginLink())
          }
        </Toolbar>
      </AppBar>
    );
  }
}

const mapStateToProps = (state: ReduxState, _ownProps: OwnProps): StateProps => {
  const { auth: { currentUser, isRequesting, permissions, totpEnrollmentRequired } } = state;
  return {
    currentUser,
    billingEnabled: !!permissions[Whitelists.billing] || false,
    earnedMembershipEnabled: !!permissions[Whitelists.earnedMembership],
    authRequesting: isRequesting,
    totpEnrollmentRequired,
  };
};

const mapDispatchToProps = (dispatch: ScopedThunkDispatch): DispatchProps => {
  return { logout: () => dispatch(logoutUserAction()) };
};

export default withRouter(connect(mapStateToProps, mapDispatchToProps)(Header));
