import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@mui/material/styles";
import { portalTheme, theme } from "app/theme";
import { FormContextProvider } from "components/Form/FormContext";
import { PaymentMethodChoices } from "pages/registration/PaymentMethods/PaymentMethodChoices";
import { hostedFieldStyles } from "pages/registration/PaymentMethods/constants";

jest.mock("pages/registration/PaymentMethods/PaymentMethodsContext", () => ({
  usePaymentMethodsContext: () => ({ loading: false }),
}));
jest.mock("pages/registration/PaymentMethods/CreditCardForm", () => ({
  useCreditCardContext: () => ({ loading: false }),
  CreditCardForm: () => <iframe title="Card number" />,
}));
jest.mock("pages/registration/PaymentMethods/PayPalForm", () => ({
  usePayPalContext: () => ({ loading: false }),
  PayPalForm: () => <button>PayPal</button>,
}));
jest.mock("pages/registration/PaymentMethods/VenmoForm", () => ({
  useVenmoContext: () => ({ loading: false }),
  VenmoForm: () => <button>Venmo</button>,
}));

it("uses radios without nested buttons and preserves hosted fields across selection and appearance changes", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const refresh = jest.fn();
  const render = (mode: "dark" | "light") => act(async () => {
    root.render(
      <ThemeProvider theme={portalTheme(mode)}>
        <FormContextProvider>
          <PaymentMethodChoices savedMethods={<span>Saved Visa</span>}
            refreshAction={<button id="refresh" onClick={refresh}>Refresh</button>} />
        </FormContextProvider>
      </ThemeProvider>
    );
  });
  try {
    await render("light");
    const frame = host.querySelector("iframe")!;
    const card = host.querySelector<HTMLInputElement>('input[value="CREDIT"]')!;
    const panel = document.getElementById(card.getAttribute("aria-controls")!)!;
    expect(panel.hidden).toBe(true);
    expect(host.querySelector('[role="radiogroup"]')?.getAttribute("aria-label")).toBe("Payment type");
    expect(host.querySelector("button input, button button, label button")).toBeNull();
    act(() => card.click());
    expect(panel.hidden).toBe(false);
    act(() => host.querySelector<HTMLButtonElement>("#refresh")!.click());
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(card.checked).toBe(true);
    await render("dark");
    expect(host.querySelector("iframe")).toBe(frame);
    expect(card.checked).toBe(true);
    expect(hostedFieldStyles.input.color).toBe(theme.palette.text.primary);
    expect(hostedFieldStyles["input.invalid"].color).toBe(theme.palette.error.main);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
