import {
  attachGlobalAuthInterceptor,
  setGlobalDispatch,
  setupGlobalAuthInterceptor,
  shouldRedirectToLogin,
} from "ui/common/globalAuthInterceptor";

describe("global authentication interception", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/login");
  });

  it("recognizes protected and public routes", () => {
    expect(shouldRedirectToLogin("/members/123")).toBe(true);
    expect(shouldRedirectToLogin("/reservations")).toBe(true);
    expect(shouldRedirectToLogin("/")).toBe(false);
    expect(shouldRedirectToLogin("/tour")).toBe(false);
    expect(shouldRedirectToLogin("/tour/")).toBe(false);
    expect(shouldRedirectToLogin("/tourism")).toBe(true);
    expect(shouldRedirectToLogin("/login")).toBe(false);
    expect(shouldRedirectToLogin("/signup")).toBe(false);
    expect(shouldRedirectToLogin("/resetPassword")).toBe(false);
    expect(shouldRedirectToLogin("/auth/callback")).toBe(false);
    // The emailed household invitation must reach its own page before anyone is signed in.
    expect(shouldRedirectToLogin("/household/join")).toBe(false);
  });

  it("handles a 401 from an isolated Axios instance", async () => {
    const dispatch = jest.fn();
    const use = jest.fn();
    const api = {
      interceptors: {
        response: { use },
      },
    } as any;
    setGlobalDispatch(dispatch);
    attachGlobalAuthInterceptor(api);

    const rejectResponse = use.mock.calls[0][1];
    const error = { response: { status: 401 } };
    await expect(rejectResponse(error)).rejects.toBe(error);

    expect(dispatch).toHaveBeenCalledWith({ type: "reset" });
    expect(dispatch).toHaveBeenCalledWith({ type: "AUTH/LOGOUT" });
  });

  it("allows anonymous session restoration to land on the tour", async () => {
    window.history.replaceState({}, "", "/tour");
    const dispatch = jest.fn();
    const use = jest.fn();
    setGlobalDispatch(dispatch);
    attachGlobalAuthInterceptor({ interceptors: { response: { use } } } as any);
    const error = { config: { url: "/api/members/sign_in" }, response: { status: 401 } };
    await expect(use.mock.calls[0][1](error)).rejects.toBe(error);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("leaves Firebase login 401 responses for the login flow to handle", async () => {
    const dispatch = jest.fn();
    const use = jest.fn();
    const api = {
      interceptors: {
        response: { use },
      },
    } as any;
    setGlobalDispatch(dispatch);
    attachGlobalAuthInterceptor(api);

    const rejectResponse = use.mock.calls[0][1];
    const error = {
      config: { url: "/api/auth/firebase_login" },
      response: { status: 401 },
    };
    await expect(rejectResponse(error)).rejects.toBe(error);

    expect(dispatch).not.toHaveBeenCalled();
  });

  it("handles API 401 responses returned through window.fetch", async () => {
    const dispatch = jest.fn();
    const originalFetch = jest.fn().mockResolvedValue({ status: 401 });
    window.fetch = originalFetch as any;
    setupGlobalAuthInterceptor(dispatch);

    await window.fetch("/api/reservations");

    expect(originalFetch).toHaveBeenCalledWith("/api/reservations");
    expect(dispatch).toHaveBeenCalledWith({ type: "reset" });
    expect(dispatch).toHaveBeenCalledWith({ type: "AUTH/LOGOUT" });
    dispatch.mockClear();

    await window.fetch("/api/members/sign_in");
    await window.fetch("/api/auth/firebase_login");

    expect(originalFetch).toHaveBeenCalledWith("/api/members/sign_in");
    expect(originalFetch).toHaveBeenCalledWith("/api/auth/firebase_login");
    expect(dispatch).not.toHaveBeenCalled();

    window.history.replaceState({}, "", "/reservations");
    const navigationError = jest.spyOn(console, "error").mockImplementation(() => {});
    await window.fetch("/api/members/sign_in");
    navigationError.mockRestore();

    expect(dispatch).toHaveBeenCalledWith({ type: "reset" });
    expect(dispatch).toHaveBeenCalledWith({ type: "AUTH/LOGOUT" });
  });
});
