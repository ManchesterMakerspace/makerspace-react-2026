import * as React from "react";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import * as Leaflet from "leaflet";
import TourPage from "ui/tour/TourPage";

const plan = '<svg viewBox="0 0 1000 500"></svg>';
const tools = [
  { id: "t1", name: "Lathe <b>A</b>", shopId: "metal", floorName: "1", locationId: "pin" },
  { id: "t2", name: "Mill", shopId: "metal", floorName: "1", locationId: "bench" },
  { id: "t3", name: "Drill", shopId: "metal", floorName: "1", locationId: "bench" },
  { id: "t4", name: "Buffer", shopId: "metal", floorName: "1", locationId: null },
];
const map = {
  shops: [
    { id: "metal", name: "Metal", floorName: "1", color: "#a4bdfc" },
    { id: "fiber", name: "Fiber", floorName: "2", color: "#7ae7bf" },
  ],
  locations: [
    { id: "room", shopId: "metal", floorName: "1", toolIds: [],
      shapePoints: [{ x: 10, y: 10 }, { x: 40, y: 10 }, { x: 25, y: 40 }] },
    { id: "pin", shopId: "metal", floorName: "1", parentId: "room", xPct: 30, yPct: 20,
      icon: "lathe", toolIds: ["t1"] },
    { id: "bench", shopId: "metal", floorName: "1", parentId: "room", xPct: 20, yPct: 20,
      icon: "workbench", toolIds: ["t2", "t3"] },
    { id: "empty", shopId: "metal", floorName: "1", parentId: "room", xPct: 18, yPct: 15,
      icon: "pin", toolIds: [] },
    { id: "studio", shopId: "fiber", floorName: "2", toolIds: [], xPct: 40, yPct: 50 },
    { id: "undrawn", shopId: "fiber", floorName: "1", toolIds: [], xPct: null, yPct: null },
  ],
  tools,
};
const details = {
  id: "t1", name: tools[0].name, shopName: "Metal", description: "Machine metal", requestorAnnotation: "Wear goggles",
  photoUrl: "/api/tool/t1/public/photo/public-key", open: false, outOfService: false, shopOutOfService: true,
  reservable: true, prerequisiteNames: ["Orientation"], reservationPrerequisiteNames: ["Metal safety"],
  checkoutTrainingPlanUrl: "https://example.org/training", wikiUrl: "https://example.org/wiki",
  notes: "Private information", outOfServiceNote: "Private outage",
  bounties: [{ title: "Clean", url: "/volunteer/bounties" }, { title: "Oil", url: "/volunteer/bounties" }],
};
const button = (name: string, parent: ParentNode = document) =>
  Array.from(parent.querySelectorAll("button")).find(b => b.textContent === name)!;
const click = (name: string, parent?: ParentNode) => act(async () => button(name, parent).click());
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const renderClick = (element: Element) => act(async () => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }));
});

describe("virtual tour", () => {
  let root: Root;
  let host: HTMLDivElement;
  let tool: any;
  let read: jest.Mock;
  const originalFetch = global.fetch;
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    tool = details;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    read = jest.fn(async (path: string) => {
      if (path.startsWith("/assets/")) return { ok: true, text: async () => plan };
      if (path === "/api/tour") return { ok: true, json: async () => map };
      if (path.startsWith("/api/tour/tools/")) return { ok: true, json: async () => tool };
      throw new Error(`Unexpected request ${path}`);
    });
    global.fetch = read;
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });
  const render = () => act(async () => root.render(<MemoryRouter><TourPage /></MemoryRouter>));

  it("starts on 1, fits a clickable area, refits the same shop, and switches floors by shop or selector", async () => {
    const fit = jest.spyOn(Leaflet.Map.prototype, "fitBounds");
    await render();
    expect(host.textContent).not.toContain("Basement");
    expect(host.querySelector(".leaflet-image-layer")?.getAttribute("src")).toContain("floor-1.svg");
    expect(host.querySelector(".floor-map-marker")).toBeNull();
    const area = host.querySelector(".leaflet-overlay-pane path")!;
    expect(area.getAttribute("fill")).toBe("#a4bdfc");
    const full = fit.mock.calls[0][0];
    await renderClick(area);
    expect(host.textContent).toContain("Tools in Metal");
    expect(host.querySelectorAll(".floor-map-marker")).toHaveLength(2);
    const count = fit.mock.calls.length;
    expect(fit.mock.calls[count - 1][0]).not.toEqual(full);
    await click("Metal");
    expect(fit.mock.calls).toHaveLength(count + 1);
    await click("Fiber");
    expect(host.querySelector(".leaflet-image-layer")?.getAttribute("src")).toContain("floor-2.svg");
    expect(host.textContent).toContain("No tools are listed");
    await click("Show entire floor");
    expect(host.textContent).toContain("All shops, 2nd floor");
    await click("1st floor");
    expect(host.textContent).toContain("All shops, 1st floor");
    await click("2nd floor");
    expect(host.textContent).toContain("All shops, 2nd floor");
  });

  it("uses literal text in tooltips on hover and focus, opens on Enter, and keeps notes out of public details", async () => {
    await render();
    await click("Metal");
    const pin = host.querySelector<HTMLElement>(".leaflet-marker-icon[aria-label^='Lathe']")!;
    await act(async () => { pin.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
    expect(host.querySelector(".leaflet-tooltip")?.textContent).toBe(tools[0].name);
    expect(host.querySelector(".leaflet-tooltip b")).toBeNull();
    await act(async () => {
      pin.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
      pin.focus();
    });
    expect(host.querySelector(".leaflet-tooltip")?.textContent).toBe(tools[0].name);
    await act(async () => { pin.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(read).toHaveBeenCalledWith("/api/tour/tools/t1", expect.objectContaining({ credentials: "include", cache: "no-store" }));
    expect(dialog().querySelector("img")?.getAttribute("src")).toBe(details.photoUrl);
    for (const text of ["Machine metal", "Wear goggles", "Metal is out of service", "In service", "Reservable",
      "Orientation", "Metal safety", "Bounty available:"]) expect(dialog().textContent).toContain(text);
    expect(dialog().querySelectorAll('a[href="/volunteer/bounties"]')).toHaveLength(2);
    expect(dialog().textContent).not.toMatch(/Private|GDrive|Request checkout/);
    expect(dialog().querySelectorAll('a[target="_blank"][rel="noopener noreferrer"]')).toHaveLength(2);
    await click("Close");
    expect(dialog()).toBeNull();
    expect(host.textContent).toContain("Tools in Metal");
  });

  it("offers shared marker choices and keeps token-protected task names unlinked", async () => {
    tool = { ...details, photoUrl: null, open: true, reservable: false, bounties: [{ title: "Clean", url: null }],
      checkoutTrainingPlanUrl: "javascript:void(0)", wikiUrl: "https://name:password@example.org/" };
    await render();
    await click("Metal");
    await renderClick(host.querySelector('[aria-label="Mill, Drill"]')!);
    expect(dialog().textContent).toContain("Choose a tool");
    await click("Drill", dialog());
    expect(read).toHaveBeenCalledWith("/api/tour/tools/t3", expect.anything());
    expect(dialog().textContent).toContain("No checkout required");
    expect(dialog().textContent).toContain("Clean");
    expect(dialog().querySelector("img, a")).toBeNull();
  });

  it("offers unmapped tools, member links and eligible tasks, and refetches after closing", async () => {
    tool = { ...details, checkedOut: false, gdriveId: "folder-1", requestCheckoutUrl: "/tools/t4/request-checkout",
      bounties: [{ title: "Clean", url: "/volunteer/tasks/claimable" }] };
    await render();
    await click("Metal");
    await click("Buffer (Not on the map yet)");
    expect(dialog().querySelector('a[href="/tools/t4/request-checkout"]')).not.toBeNull();
    expect(dialog().querySelector('a[href="/volunteer/tasks/claimable"]')?.textContent).toBe("Clean");
    expect(dialog().querySelector('a[href="https://drive.google.com/drive/folders/folder-1"]')?.getAttribute("target")).toBe("_blank");
    await click("Close");
    tool = { ...details, checkedOut: true, bounties: [] };
    await click("Buffer (Not on the map yet)");
    expect(dialog().textContent).toContain("You are checked out");
    expect(dialog().textContent).not.toMatch(/Bounty available|GDrive|Request checkout/);
  });

  it("recovers independently from map, detail, and photo failures", async () => {
    read.mockResolvedValueOnce({ ok: false });
    await render();
    expect(host.textContent).toContain("The tour could not be loaded");
    await click("Retry");
    await click("Metal");
    read.mockResolvedValueOnce({ ok: false });
    await click("Mill");
    expect(dialog().textContent).toContain("Tool details are unavailable");
    await click("Retry");
    await act(async () => { dialog().querySelector("img")!.dispatchEvent(new Event("error")); });
    expect(dialog().textContent).toContain("Photo unavailable");
    await click("Retry");
    expect(dialog().querySelector("img")).not.toBeNull();
  });
});
