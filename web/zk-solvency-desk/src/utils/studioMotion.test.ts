import { describe, expect, it, vi } from "vitest";
import {
  FpsTelemetryAccumulator,
  clampFrameDelta,
  disposeThreeSceneResources,
  expDampAlpha,
  isEditableEventTarget,
  matchStudioShortcut,
  prefersReducedMotion,
} from "./studioMotion";

describe("Wave 9 Studio Motion, 60/120Hz rAF, Disposal & Shortcuts", () => {
  it("clamps frame delta to <= 0.05s and resets cleanly on resume", () => {
    expect(clampFrameDelta(1000, 0)).toBe(0);
    expect(clampFrameDelta(1016.67, 1000)).toBeCloseTo(0.01667, 4);
    expect(clampFrameDelta(1008.33, 1000)).toBeCloseTo(0.00833, 4);
    expect(clampFrameDelta(5000, 1000)).toBe(0.05);
    expect(clampFrameDelta(900, 1000)).toBe(0);
  });

  it("produces frame-rate independent exponential damping across 60Hz and 120Hz", () => {
    const k = 6.0;
    const step60 = expDampAlpha(k, 1 / 60);
    const step120 = expDampAlpha(k, 1 / 120);
    // Two 120Hz steps should match one 60Hz step: (1 - a120)^2 == (1 - a60)
    expect((1 - step120) ** 2).toBeCloseTo(1 - step60, 6);
    expect(expDampAlpha(k, 0)).toBe(0);
  });

  it("throttles FPS telemetry output to 500ms intervals", () => {
    const tracker = new FpsTelemetryAccumulator(500);
    expect(tracker.recordFrame(1000)).toBeNull();
    for (let i = 1; i < 30; i += 1) {
      expect(tracker.recordFrame(1000 + i * 16)).toBeNull();
    }
    const sample = tracker.recordFrame(1500);
    expect(sample).not.toBeNull();
    expect(sample!.fps).toBe(60);
    expect(sample!.label).toContain("FPS");
    expect(sample!.label).toContain("ms");
    tracker.reset(2000);
    expect(tracker.recordFrame(2100)).toBeNull();
  });

  it("disposes every unique geometry, material, and texture via scene.traverse", () => {
    const sharedGeo = { dispose: vi.fn() };
    const uniqueGeo = { dispose: vi.fn() };
    const texA = { isTexture: true, dispose: vi.fn() };
    const texB = { isTexture: true, dispose: vi.fn() };
    const matA = { map: texA, emissiveMap: texA, dispose: vi.fn() };
    const matB = { roughnessMap: texB, dispose: vi.fn() };

    const objects = [
      { geometry: sharedGeo, material: matA },
      { geometry: sharedGeo, material: [matA, matB] },
      { geometry: uniqueGeo, material: matB },
      { light: true },
    ];
    const mockScene = {
      traverse(cb: (o: unknown) => void) {
        objects.forEach(cb);
      },
    };

    const stats = disposeThreeSceneResources(mockScene);
    expect(stats).toEqual({ geometries: 2, materials: 2, textures: 2 });
    expect(sharedGeo.dispose).toHaveBeenCalledTimes(1);
    expect(uniqueGeo.dispose).toHaveBeenCalledTimes(1);
    expect(matA.dispose).toHaveBeenCalledTimes(1);
    expect(matB.dispose).toHaveBeenCalledTimes(1);
    expect(texA.dispose).toHaveBeenCalledTimes(1);
    expect(texB.dispose).toHaveBeenCalledTimes(1);
  });

  it("maps VIP Pro studio keyboard shortcuts and ignores editable inputs", () => {
    expect(matchStudioShortcut({ key: "1" }, 5)).toEqual({ type: "tab", index: 0 });
    expect(matchStudioShortcut({ key: "4" }, 5)).toEqual({ type: "tab", index: 3 });
    expect(matchStudioShortcut({ key: "5" }, 5)).toEqual({ type: "tab", index: 4 });
    expect(matchStudioShortcut({ key: "6" }, 5)).toBeNull();
    expect(matchStudioShortcut({ key: " ", code: "Space" }, 5)).toEqual({ type: "togglePlay" });
    expect(matchStudioShortcut({ key: "r" }, 5)).toEqual({ type: "resetCamera" });
    expect(matchStudioShortcut({ key: "R" }, 5)).toEqual({ type: "resetCamera" });
    expect(matchStudioShortcut({ key: "l" }, 5)).toEqual({ type: "toggleLocale" });
    expect(matchStudioShortcut({ key: "?" }, 5)).toEqual({ type: "toggleShortcuts" });
    expect(matchStudioShortcut({ key: "Escape" }, 5)).toEqual({ type: "closeShortcuts" });

    // Modifier keys must not hijack browser shortcuts
    expect(matchStudioShortcut({ key: "r", ctrlKey: true }, 5)).toBeNull();
    expect(matchStudioShortcut({ key: "l", metaKey: true }, 5)).toBeNull();

    // Editable fields must be ignored
    const inputTarget = { tagName: "INPUT" } as unknown as EventTarget;
    const textareaTarget = { tagName: "TEXTAREA" } as unknown as EventTarget;
    const selectTarget = { tagName: "SELECT" } as unknown as EventTarget;
    const editableTarget = { tagName: "DIV", isContentEditable: true } as unknown as EventTarget;

    expect(isEditableEventTarget(inputTarget)).toBe(true);
    expect(isEditableEventTarget(textareaTarget)).toBe(true);
    expect(isEditableEventTarget(selectTarget)).toBe(true);
    expect(isEditableEventTarget(editableTarget)).toBe(true);
    expect(matchStudioShortcut({ key: " ", target: inputTarget }, 5)).toBeNull();
    expect(matchStudioShortcut({ key: "r", target: textareaTarget }, 5)).toBeNull();
    expect(matchStudioShortcut({ key: "1", target: selectTarget }, 5)).toBeNull();
    expect(matchStudioShortcut({ key: "?", target: editableTarget }, 5)).toBeNull();
  });

  it("safely evaluates prefersReducedMotion in headless Node test environments", () => {
    expect(prefersReducedMotion()).toBe(false);
  });
});
