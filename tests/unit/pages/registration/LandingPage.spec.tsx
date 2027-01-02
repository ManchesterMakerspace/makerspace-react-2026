import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { createStore } from "redux";
import { MemoryRouter } from "react-router-dom";
import { getRootReducer } from "ui/reducer";
import LandingPage from "pages/registration/LandingPage";

let mockStore: any;
jest.mock("app/main", () => ({ getStore: () => mockStore }));
// The Firebase SDK needs fetch, which the test environment does not provide.
jest.mock("ui/auth/firebase", () => ({}));
// Both import SVG files, which Jest is not set up to read.
jest.mock("components/AppLoading/AppLoading", () => ({ AppLoading: () => <div>Loading</div> }));
jest.mock("ui/common/BrandLogo", () => () => null);

// A looping page would never settle, so stop answering after a few calls.
const mockCalls = { options: 0, discounts: 0 };
const mockFail = (request: keyof typeof mockCalls) => {
  mockCalls[request] += 1;
  return mockCalls[request] > 8
    ? new Promise(() => undefined)
    : Promise.resolve({ error: { message: "Service unavailable" }, response: { status: 503 } });
};
jest.mock("api/invoiceOptions", () => ({
  listSignupInvoiceOptions: function listSignupInvoiceOptions() { return mockFail("options"); },
}));
jest.mock("makerspace-ts-api-client", () => ({
  ...(jest.requireActual("makerspace-ts-api-client") as object),
  listBillingDiscounts: function listBillingDiscounts() { return mockFail("discounts"); },
}));

it("stops asking when prices and discounts cannot be loaded", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const originalMatchMedia = window.matchMedia;
  window.matchMedia = jest.fn().mockImplementation(() => ({
    matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn(),
    addListener: jest.fn(), removeListener: jest.fn(),
  }));
  mockStore = createStore(getRootReducer());
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(<Provider store={mockStore}><MemoryRouter><LandingPage /></MemoryRouter></Provider>);
    });
    for (let tick = 0; tick < 20; tick += 1) {
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    }
    // The first load, plus one retry when the price list appears.
    expect(mockCalls.options).toBeLessThanOrEqual(2);
    expect(mockCalls.discounts).toBeLessThanOrEqual(2);
    expect(host.textContent).toContain("Our Membership Options");
  } finally {
    act(() => root.unmount());
    host.remove();
    window.matchMedia = originalMatchMedia;
  }
});
