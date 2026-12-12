import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { MembershipOptions } from "pages/registration/MembershipOptions/MembershipOptions";

const monthly = { id: "monthly", name: "Monthly plan", planId: "plan", quantity: 1, amount: 60 };
jest.mock("hooks/useMembershipOptions", () => ({
  useMembershipOptions: () => ({ normalOptions: [monthly], promotionOptions: [] }),
}));
jest.mock("ui/common/table/TableContainer", () => ({ columns, data }: any) => (
  <table><tbody><tr><td>{columns.find((c: any) => c.id === "select").cell(data[0])}</td></tr></tbody></table>
));

const CurrentQuery = () => <output>{useLocation().search}</output>;

it.each([320, 600, 899, 900, 1280])("renders one catalog with consistent selection at %dpx", async width => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const original = window.matchMedia;
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: width >= Number(query.match(/min-width:\s*(\d+)/)?.[1]),
    addEventListener: jest.fn(), removeEventListener: jest.fn(),
  }));
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const select = jest.fn();
  try {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/signup?optionId=plan&discountId=existing"]}>
          <MembershipOptions onSelect={select} />
          <CurrentQuery />
        </MemoryRouter>
      );
    });
    expect(host.querySelectorAll("table")).toHaveLength(width >= 900 ? 1 : 0);
    expect(host.querySelector("output")!.textContent).toBe("?optionId=monthly&discountId=existing");
    const actions = host.querySelectorAll<HTMLButtonElement>("#membership-select-table-monthly-select-button");
    expect(actions).toHaveLength(1);
    act(() => actions[0].click());
    expect(select).toHaveBeenCalledWith(monthly);
  } finally {
    act(() => root.unmount());
    host.remove();
    window.matchMedia = original;
  }
});
