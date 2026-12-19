import * as React from "react";
import { MemoryRouter } from 'react-router-dom';
import { expirationPoints } from 'ui/admin/ActiveFobsTab';
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { ThemeProvider } from "@mui/material/styles";
import { portalTheme } from "app/theme";
import AdminAnalyticsPage from "ui/admin/AdminAnalyticsPage";
import { getAnalyticsSummary, getMemberGrowth, getMemberLosses, getActiveMembers } from "api/analytics";

jest.mock("api/analytics", () => ({
  getActiveFobs: async () => ({ data: {
    asOf: '2027-06-01T12:00:00Z', total: 3,
    reasons: [
      { reason: 'subscription', count: 1, estimated: 0 },
      { reason: 'braintree_prepaid', count: 1, estimated: 0 },
      { reason: 'cash_check', count: 1, estimated: 1 },
    ],
    dates: [{ date: '2027-07-01', activeMember: 1, nonMember: 0 }, { date: '2027-08-01', activeMember: 1, nonMember: 1 }],
  } }),
  getAnalyticsSummary: jest.fn(), getMemberGrowth: jest.fn(), getMemberLosses: jest.fn(), getActiveMembers: jest.fn(),
  getVolunteerSummaryAnalytics: async () => ({ data: {
    credits_by_month: [{ month: "2026-04", count: 2, total_value: 5 }], tasks_by_month: [],
    top_volunteers: [{ name: "Example volunteer with a long name", value: 5 }],
    total_credits: 2, total_credit_value: 5, pending_credits: 0,
  } }),
}));
jest.mock("api/spaceUsage", () => ({
  getSpaceUsageDateRange: async () => ({ data: { earliest_year: 2024, latest_year: 2026 } }),
  getSpaceUsage: async () => ({ data: [{ date: "2026-04", unique_members: 8 }] }),
}));
// Supply only the measurements missing from jsdom. Keep Recharts' actual SVGs.
jest.mock("recharts", () => ({
  ...jest.requireActual("recharts"),
  ResponsiveContainer: ({ children }) => jest.requireActual("react").cloneElement(children, { width: 300, height: 280 }),
}));

describe("Analytics", () => {
  let host: HTMLDivElement;
  let root: Root;
  const render = async (mode: "light" | "dark") => {
    await act(async () => root.render(<ThemeProvider theme={portalTheme(mode)}><MemoryRouter><AdminAnalyticsPage /></MemoryRouter></ThemeProvider>));
  };
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    (getAnalyticsSummary as jest.Mock).mockResolvedValue({ data: { totalMembers: 123 } });
    (getMemberGrowth as jest.Mock).mockResolvedValue({ data: [{ month: "2026-04", count: 7 }] });
    (getMemberLosses as jest.Mock).mockResolvedValue({ data: [{ month: "2026-05", count: 2 }] });
    (getActiveMembers as jest.Mock).mockResolvedValue({ data: [] });
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    jest.clearAllMocks();
  });

  it('keeps 29 empty dates and breaks at 30', () => {
    const day = (date: string) => ({ date, activeMember: 1, nonMember: 0 });
    expect(expirationPoints([day('2027-07-01'), day('2027-07-31')])).toHaveLength(31);
    expect(expirationPoints([day('2027-07-01'), day('2027-08-01')]).map(p => p.total)).toEqual([1, null, 1]);
  });

  it('shows estimated subtotals and date links for both types of fob', async () => {
    await render('light');
    await act(async () => host.querySelector<HTMLButtonElement>('#analytics-tab-fobs')!.click());
    expect(host.textContent).toContain('Braintree non-recurring pre-paid');
    expect(host.querySelector('a[href="/members?fobReason=cash_check"]')?.textContent).toContain('Cash/check1 (1 estimated)');
    expect(host.querySelectorAll('a[href*="fobReason="]')).toHaveLength(3);
    expect(host.textContent).toContain('Subscription');
    expect(host.textContent).not.toContain('Other paid membership');
    const link = host.querySelector('a[href="/members?fobExpiresOn=2027-08-01"]');
    expect(Array.from(link.closest('tr').querySelectorAll('td'), c => c.textContent)).toEqual(['1', '1', '2']);
  });

  it("recovers the summary independently of the charts and keeps the selected tab on a mode change", async () => {
    (getAnalyticsSummary as jest.Mock).mockResolvedValueOnce({ error: "timeout" });
    await render("light");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Could not load analytics summary");
    const values = Array.from(host.querySelectorAll("tbody tr"), row =>
      Array.from(row.querySelectorAll("th, td"), cell => cell.textContent));
    expect(values).toEqual([["2026-04", "7", "0"], ["2026-05", "0", "2"]]);
    const chartFill = () => host.querySelector(".recharts-bar-rectangle path")?.getAttribute("fill");
    expect(chartFill()).toBe(portalTheme("light").palette.primary.main);
    await render("dark");
    expect(chartFill()).toBe(portalTheme("dark").palette.primary.main);
    await act(async () => host.querySelector<HTMLButtonElement>('[role="alert"] button')!.click());
    expect(host.textContent).toContain("123");
    await act(async () => host.querySelector<HTMLButtonElement>('#analytics-tab-volunteer')!.click());
    await render("light");
    expect(host.querySelector('table[aria-label="top volunteers"]')?.textContent).toContain("Example volunteer with a long name");
    await act(async () => host.querySelector<HTMLButtonElement>('#analytics-tab-space')!.click());
    expect(host.querySelector('table[aria-label="unique member checkins"]')?.textContent).toContain("2026-048");
    expect(getMemberGrowth).toHaveBeenCalledTimes(1);
  });

  it("does not present a failed response as zero losses", async () => {
    (getMemberLosses as jest.Mock).mockResolvedValueOnce({ error: "timeout" });
    await render("dark");
    expect(host.textContent).toContain("Could not load membership activity");
    expect(host.querySelector("table")).toBeNull();
  });
});
