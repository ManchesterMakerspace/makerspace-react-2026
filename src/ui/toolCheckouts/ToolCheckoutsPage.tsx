import * as React from "react";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import { useLocation, useNavigate } from "react-router-dom";

import { CheckoutCatalogProvider } from "./CheckoutCatalog";
import CheckoutRoster from "./CheckoutRoster";
import ShopManager from "./ShopManager";
import ToolManager from "./ToolManager";
import ShopMapView from "./ShopMapView";
import CheckoutApproversManager from "./CheckoutApproversManager";
import ToolCheckoutRequestsManager from "./ToolCheckoutRequestsManager";
import { useAuthState } from "ui/reducer/hooks";
import { memberIsResourceManager } from "ui/member/utils";
import { useCapabilities } from "app/permissions";
import { Routing } from "app/constants";

type TabKey = "active" | "requests" | "roster" | "shops" | "tools" | "shopMap" | "approvers";

const ToolCheckoutsPage: React.FC = () => {
  const { currentUser } = useAuthState();
  const isRM = memberIsResourceManager(currentUser);
  const managesShops = isRM && ((currentUser as any).resourceManagerShopIds || []).length > 0;
  const caps = useCapabilities();
  const { search } = useLocation();
  const navigate = useNavigate();
  const selfService = React.useMemo(
    () => new URLSearchParams(search).get("mode") === "self-service",
    [search]
  );
  const defaultTab: TabKey = selfService
    ? "requests"
    : caps.canManageCheckouts
      ? "roster"
      : "active";
  const [activeTab, setActiveTab] = React.useState<TabKey>(defaultTab);
  const [userSelectedTab, setUserSelectedTab] = React.useState(false);

  React.useEffect(() => {
    if (!userSelectedTab) setActiveTab(defaultTab);
  }, [defaultTab, userSelectedTab]);

  const tabs: { key: TabKey; label: string; adminOnly?: boolean }[] = [
    { key: "active", label: "My Checkouts" },
    { key: "requests", label: "Requests" },
    { key: "roster", label: "Checkout Roster", adminOnly: true },
    { key: "shops", label: "Shops", adminOnly: true },
    { key: "tools", label: "Tools", adminOnly: true },
    { key: "shopMap", label: "Shop Map" },
    { key: "approvers", label: "Approvers", adminOnly: true },
  ];

  const visibleTabs = tabs.filter(t => {
    if (!t.adminOnly) return true;
    if (t.key === "approvers") return caps.canManageCheckoutApprovers;
    if (t.key === "shops") return caps.canViewShopQrCodes;
    // Tools tab also needs to reach a plain (non-shop-manager) checkout
    // approver so they can set a tool's notes -- see #189.
    if (t.key === "tools") return managesShops || caps.canManageCheckoutApprovers || caps.canManageCheckouts;
    return caps.canManageCheckouts;
  });

  return (
    <CheckoutCatalogProvider key={JSON.stringify(currentUser)} scopeKey={JSON.stringify(currentUser)}>
    <Grid container spacing={3} justifyContent="center">
      <Grid size={{ xs: 12, md: 10 }}>
        <Typography variant="h5" component="h1" gutterBottom>Tool Checkouts</Typography>
        <Typography variant="body2" color="textSecondary">
          Manage and request member tool checkouts.
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, md: 10 }}>
        <Tabs aria-label="Tool checkout sections"
          value={activeTab}
          onChange={(_, val) => { setUserSelectedTab(true); setActiveTab(val as TabKey); }}
          indicatorColor="primary"
          textColor="primary"
          variant="scrollable"
          scrollButtons="auto"
        >
          {visibleTabs.map(t => (
            <Tab key={t.key} aria-controls="tool-checkouts-panel" id={`tool-checkouts-tab-${t.key}`} value={t.key} label={t.label} />
          ))}
        </Tabs>
      </Grid>
      <Grid size={{ xs: 12, md: 10 }} role="tabpanel" id="tool-checkouts-panel" aria-labelledby={`tool-checkouts-tab-${activeTab}`}>
        {activeTab === "active" &&
          <CheckoutRoster memberView isAdmin={false} isResourceManager={false} />}
        {activeTab === "requests" && (
          <ToolCheckoutRequestsManager canManage={caps.canManageCheckouts && !selfService} />
        )}
        {activeTab === "roster" && caps.canManageCheckouts && <CheckoutRoster isAdmin={caps.canManageCheckouts} isResourceManager={managesShops} />}
        {activeTab === "shops" && <ShopManager />}
        {activeTab === "tools" && <ToolManager
          // Editing a shop's map now happens on that shop's own Workshops
          // page (ShopLocationMap, gated there by admin/board/RM-for-this-
          // shop), not a separate shop-picker-based admin tab -- jump
          // straight there with the tool preselected in the "place a
          // specific tool here" picker instead of making the admin hunt
          // for the shop and tool themselves.
          onPlaceOnMap={(shopId, toolId) =>
            navigate(`${Routing.Workshops}?shop=${shopId}&placeTool=${toolId}`)
          } />}
        {activeTab === "shopMap" && <ShopMapView />}
        {activeTab === "approvers" && caps.canManageCheckoutApprovers && <CheckoutApproversManager />}
      </Grid>
    </Grid>
    </CheckoutCatalogProvider>
  );
};

export default ToolCheckoutsPage;
