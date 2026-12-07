import * as THREE from "three";
import { describe, expect, it } from "vitest";
import viteConfig from "../../../vite.config";
import appSrc from "../../App.tsx?raw";
import vaultSrc from "../MerkleVault3D.tsx?raw";
import matSrc from "../zkStageMaterials.ts?raw";
import actorsSrc from "../../graphics/livingZkVaultMachinery.ts?raw";
import audioSrc from "../../engines/zkAudioFoley.ts?raw";
import tourSrc from "../../engines/zkGuidedTour.ts?raw";
import cssSrc from "../../styles.css?raw";
import { detectVaultRenderTier } from "../zkStageMaterials";

function makeFakeGl(rendererName: string, vendorName = "TestVendor"): WebGLRenderingContext {
  const ext = {
    UNMASKED_RENDERER_WEBGL: 0x9246,
    UNMASKED_VENDOR_WEBGL: 0x9245,
  };
  return {
    RENDERER: 0x1f01,
    getExtension(name: string) {
      return name === "WEBGL_debug_renderer_info" ? ext : null;
    },
    getParameter(param: number) {
      if (param === ext.UNMASKED_RENDERER_WEBGL) return rendererName;
      if (param === ext.UNMASKED_VENDOR_WEBGL) return vendorName;
      return rendererName;
    },
  } as unknown as WebGLRenderingContext;
}

describe("Wave 19G — Zero-Lag Bundle Hygiene, Shadow Clamping & React Concurrency", () => {
  it("excludes lazy docs, workbench-deep & postprocessing chunks from T=0 modulePreload and keeps preload-helper in vendor-react", () => {
    const cfg = viteConfig as {
      build?: {
        modulePreload?: {
          resolveDependencies?: (
            filename: string,
            deps: string[],
            context: { hostId: string; hostType: "html" | "js" }
          ) => string[];
        };
        rollupOptions?: {
          output?: {
            manualChunks?: (id: string) => string | undefined;
          };
        };
      };
    };

    const resolveDeps = cfg.build?.modulePreload?.resolveDependencies;
    expect(typeof resolveDeps).toBe("function");

    const sampleDeps = [
      "assets/vendor-react-abc.js",
      "assets/ProjectDocsDrawer-def.js",
      "assets/workbench-deep-ghi.js",
      "assets/three-postprocessing-jkl.js",
      "assets/postprocessing-mno.js",
      "assets/index-pqr.js",
    ];
    const filtered = resolveDeps!("index.html", sampleDeps, {
      hostId: "index.html",
      hostType: "html",
    });

    expect(filtered).toEqual(["assets/vendor-react-abc.js", "assets/index-pqr.js"]);

    const manualChunks = cfg.build?.rollupOptions?.output?.manualChunks;
    expect(typeof manualChunks).toBe("function");
    expect(manualChunks!("\0vite/preload-helper.js")).toBe("vendor-react");
    expect(manualChunks!("/node_modules/react/index.js")).toBe("vendor-react");
    expect(manualChunks!("/node_modules/three/build/three.module.js")).toBe("vendor-three");
    expect(
      manualChunks!("/node_modules/three/examples/jsm/postprocessing/EffectComposer.js")
    ).toBe("three-postprocessing");
  });

  it("clamps shadow maps <= 1024 on discrete GPU and uses 512 BasicShadowMap with bloom disabled on SwiftShader", () => {
    const gpuTier = detectVaultRenderTier(makeFakeGl("ANGLE (NVIDIA GeForce RTX 4070 Direct3D11)"));
    expect(gpuTier.tier).toBe("high-gpu");
    expect(gpuTier.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(gpuTier.shadowMapSize).toBe(1024);
    expect(gpuTier.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(gpuTier.pbrTextureSize).toBe(256);

    const swTier = detectVaultRenderTier(
      makeFakeGl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")
    );
    expect(swTier.tier).toBe("balanced-swiftshader");
    expect(swTier.shadowMapSize).toBe(512);
    expect(swTier.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(swTier.pbrTextureSize).toBe(128);
    expect(swTier.allowBloom).toBe(false);

    const nullTier = detectVaultRenderTier(null);
    expect(nullTier.tier).toBe("balanced-swiftshader");
    expect(nullTier.shadowMapSize).toBe(512);
    expect(nullTier.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(nullTier.allowBloom).toBe(false);
  });

  it("uses useDeferredValue and startTransition in App.tsx for non-urgent ZK/Merkle/R1CS/LCR updates", () => {
    expect(appSrc).toContain("useDeferredValue");
    expect(appSrc).toContain("startTransition");
    expect(appSrc).toContain("deferredActiveAttack");
    expect(appSrc).toContain("deferredOnChainReservesCents");
    expect(appSrc).toContain("deferredR1csHashFamily");
    expect(appSrc).toContain("docsOpen={docsOpen}");
  });

  it("enforces zero static postprocessing imports, zero PointLights, zero backdrop-filter, zero external audio URLs, and zero UI emojis", () => {
    const staticPostFxRe = /import\s+[\s\S]*?\b(?:EffectComposer|UnrealBloomPass|OutputPass)\b/;
    expect(staticPostFxRe.test(vaultSrc)).toBe(false);
    expect(staticPostFxRe.test(matSrc)).toBe(false);

    const pointLightCtorRe = /new\s+(?:THREE\.)?PointLight\s*\(/;
    expect(pointLightCtorRe.test(vaultSrc)).toBe(false);
    expect(pointLightCtorRe.test(actorsSrc)).toBe(false);

    expect(/backdrop-filter\s*:/i.test(cssSrc)).toBe(false);
    expect(/https?:\/\/|\.(?:mp3|wav|ogg|m4a)\b/i.test(audioSrc)).toBe(false);

    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const src of [vaultSrc, actorsSrc, audioSrc, tourSrc, appSrc]) {
      expect(emojiRe.test(src)).toBe(false);
    }
  });

  it("replaces cartoon human meshes with context-authentic Groth16 Optical Verifier Arm and dual Prover Drones", () => {
    expect(actorsSrc).toContain("lensHeadPivot");
    expect(actorsSrc).toContain("sealRingOuter");
    expect(actorsSrc).toContain("sealPressDie");
    expect(actorsSrc).toContain("opticalBeamCore");
    expect(actorsSrc).toContain("proverDroneAlpha");
    expect(actorsSrc).toContain("proverDroneBeta");
    expect(actorsSrc).toContain("tamperArcSegs");

    const forbiddenHumanPartRe = /\b(?:cranium|hairCap|eyelids|smileArc|skinMat|auditorRoot)\b/;
    expect(forbiddenHumanPartRe.test(actorsSrc)).toBe(false);
  });
});
