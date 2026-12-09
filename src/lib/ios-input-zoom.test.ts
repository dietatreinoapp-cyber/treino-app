import { afterEach, describe, expect, it, vi } from "vitest";
import { resetIosInputZoom } from "./ios-input-zoom";

vi.mock("@/lib/training-embed-chrome", () => ({
  postTrainingEmbedZoomResetToParent: vi.fn(),
}));

describe("resetIosInputZoom", () => {
  afterEach(() => {
    document.head.innerHTML = "";
    vi.clearAllMocks();
  });

  it("toggles maximum-scale on the viewport meta and restores it", () => {
    vi.useFakeTimers();
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1";
    document.head.append(meta);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    resetIosInputZoom();
    expect(meta.content).toContain("maximum-scale=1");
    vi.runAllTimers();
    expect(meta.content).toBe("width=device-width, initial-scale=1");
    expect(scrollTo).toHaveBeenCalled();
    vi.useRealTimers();
  });
});