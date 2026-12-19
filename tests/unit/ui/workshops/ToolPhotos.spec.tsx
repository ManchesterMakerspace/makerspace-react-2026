import * as React from "react";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { ToolPhotos } from "ui/common/ToolPhotos";
import { addToolPhoto, loadToolPhoto, removeToolPhoto } from "api/toolCheckouts";

jest.mock("api/toolCheckouts", () => ({
  addToolPhoto: jest.fn(), loadToolPhoto: jest.fn(), removeToolPhoto: jest.fn(),
}));

describe("Tool photos", () => {
  let host: HTMLDivElement;
  let root: Root;
  const refresh = jest.fn();
  const tool = { id: "t", name: "Lathe", photoIds: ["a", "b"] };
  const click = async (label: string) => {
    const button = Array.from(document.querySelectorAll("button")).find(b => b.textContent === label);
    await act(async () => button!.click());
  };

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    URL.createObjectURL = jest.fn().mockReturnValue("blob:test");
    URL.revokeObjectURL = jest.fn();
    Object.defineProperty(crypto, "randomUUID", { configurable: true, value: () => "unique-upload" });
    jest.mocked(loadToolPhoto).mockResolvedValue(new Blob(["test"]));
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("allows members to browse images and releases object URLs", async () => {
    await act(async () => root.render(<ToolPhotos tool={tool} onChanged={refresh} />));
    expect(host.querySelector('img[alt="Lathe, photo 1"]')).toBeTruthy();
    expect(loadToolPhoto).toHaveBeenCalledTimes(2);
    await click("Next");
    expect(host.querySelector('img[alt="Lathe, photo 2"]')).toBeTruthy();
    expect(host.textContent).not.toMatch(/Choose photo|Remove photo/);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("previews and retries a photo with the same request ID for approvers", async () => {
    jest.mocked(addToolPhoto).mockRejectedValueOnce(new Error("offline")).mockResolvedValue("a");
    await act(async () => root.render(<ToolPhotos tool={{ ...tool, canAddPhoto: true, photoIds: [] }} onChanged={refresh} />));
    expect(host.textContent).toContain("No photos yet");
    const input = host.querySelector("input")!;
    const file = new File(["test"], "test.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(host.querySelector('img[alt="Upload preview"]')).toBeTruthy();
    await click("Upload photo");
    expect(refresh).not.toHaveBeenCalled();
    await click("Upload photo");
    expect(addToolPhoto).toHaveBeenNthCalledWith(1, "t", file, "unique-upload");
    expect(addToolPhoto).toHaveBeenNthCalledWith(2, "t", file, "unique-upload");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain("Remove photo");
  });

  it("requires confirmation to unlink just the selected photo", async () => {
    await act(async () => root.render(<ToolPhotos tool={{ ...tool, canRemovePhoto: true }} onChanged={refresh} />));
    await click("Next");
    await click("Remove photo");
    expect(removeToolPhoto).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Slack file will remain");
    await click("Remove");
    expect(removeToolPhoto).toHaveBeenCalledWith("t", "b");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
