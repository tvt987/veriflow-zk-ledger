import * as THREE from "three";
import type { RenderTier } from "./zkStageMaterials";

/**
 * 1. MerkleCrystalZigguratGLSL
 * Internal emerald-jade Fresnel refraction + upward hash-verification pulse waves
 * climbing from the 16 institutional pedestals to the Sovereign Merkle-Sum Root.
 */
export function createMerkleCrystalZigguratMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
      uniforms: {
      uTime: { value: 0 },
      uPulseSpeed: { value: 2.2 },
      uDaylightFactor: { value: 0.0 },
      uCutawayEnabled: { value: 0.0 },
      uCutPlaneZ: { value: 1.25 },
      uSunDir: { value: new THREE.Vector3(0.52, 0.74, 0.42).normalize() },
    },
    vertexShader: `
      attribute vec3 aCrystalRole;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec3 vRole;

      void main() {
        vUv = uv;
        vRole = aCrystalRole;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulseSpeed;
      uniform float uDaylightFactor;
      uniform float uCutawayEnabled;
      uniform float uCutPlaneZ;
      uniform vec3 uSunDir;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying vec3 vRole;

      void main() {
        float sliceDist = uCutPlaneZ - vWorldPos.z;
        if (uCutawayEnabled > 0.5 && sliceDist < 0.0 && vWorldPos.y > 1.15) {
          discard;
        }

        vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float NdotV = max(dot(N, V), 0.02);
        float fresnel = pow(1.0 - NdotV, 3.0);
        float diff = max(dot(N, L), 0.0);
        vec3 H = normalize(V + L);
        float spec = pow(max(dot(N, H), 0.0), 64.0);

        float role = vRole.x;
        float lvl = vRole.y;
        float isRoot = vRole.z;

        vec3 coreColor = mix(vec3(0.08, 0.25, 0.27), vec3(0.15, 0.35, 0.39), uDaylightFactor);
        vec3 rimColor = vec3(0.22, 0.82, 0.60);
        float alpha = mix(0.88, 0.92, uDaylightFactor);

        if (role > 2.5) {
          coreColor = vec3(0.46, 0.05, 0.12);
          rimColor = vec3(1.0, 0.26, 0.36);
          alpha = 0.96;
        } else if (role > 1.5) {
          coreColor = vec3(0.42, 0.26, 0.05);
          rimColor = vec3(0.98, 0.74, 0.22);
          alpha = 0.94;
        } else if (role > 0.5) {
          coreColor = mix(vec3(0.04, 0.40, 0.28), vec3(0.07, 0.50, 0.35), isRoot);
          rimColor = mix(vec3(0.18, 0.96, 0.68), vec3(0.48, 1.0, 0.82), isRoot);
          alpha = 0.96;
        }

        float climbWave = 0.5 + 0.5 * sin(vWorldPos.y * 2.8 - uTime * uPulseSpeed + lvl * 1.4);
        float activeBoost = role > 0.5 ? (0.32 + 0.68 * pow(climbWave, 3.0)) : (0.08 * climbWave);

        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float bevelEdge = 1.0 - smoothstep(0.0, 0.075, edgeDist);
        vec3 col = coreColor * (0.44 + 0.68 * diff);
        col += rimColor * (fresnel * 0.86 + activeBoost * 0.52 + bevelEdge * 0.44);
        col += vec3(0.95, 0.99, 1.0) * (spec * 0.64 + bevelEdge * diff * 0.24);

        if (uCutawayEnabled > 0.5 && vWorldPos.y > 1.15) {
          float cutRim = 1.0 - smoothstep(0.0, 0.16, abs(sliceDist));
          col = mix(col, vec3(0.98, 0.80, 0.32) * 1.35, cutRim * 0.85);
        }

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = "MerkleCrystalZigguratGLSL";
  return mat;
}

/**
 * 2. Groth16ProofRingGLSL
 * Orbiting 192 B Groth16 toroidal verification ring etched with R1CS arithmetic gate
 * pulses (Poseidon2 240 gates jade-green vs SHA-256 27,280 gates vs Maxwell crimson alarm).
 */
export function createGroth16ProofRingMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCircuitSha256: { value: 0.0 },
      uBreachState: { value: 0.0 },
      uDaylightFactor: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCircuitSha256;
      uniform float uBreachState;
      uniform float uDaylightFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.45, 0.78, 0.42));
        vec3 H = normalize(V + L);

        float diff = max(dot(N, L), 0.0);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.02), 3.0);

        float brush = 0.92 + 0.08 * sin(vUv.x * 180.0);
        vec3 metalBase = mix(vec3(0.74, 0.80, 0.87), vec3(0.56, 0.62, 0.70), uDaylightFactor) * brush;
        vec3 litMetal = metalBase * (0.34 + 0.72 * diff) + vec3(1.0) * spec * 0.85;

        float gateFreq = mix(24.0, 96.0, uCircuitSha256);
        float trackMask = smoothstep(0.32, 0.44, abs(sin(vUv.y * 12.566)));
        float gatePulse = pow(0.5 + 0.5 * sin(vUv.x * gateFreq * 6.28318 - uTime * (3.2 + uBreachState * 4.5)), 4.0);

        vec3 healthyGlow = mix(vec3(0.08, 0.92, 0.62), vec3(0.96, 0.68, 0.16), uCircuitSha256);
        vec3 alarmGlow = vec3(0.98, 0.18, 0.28);
        vec3 circuitCol = mix(healthyGlow, alarmGlow, uBreachState);

        float alarmStrobe = uBreachState > 0.5 ? (0.65 + 0.35 * sin(uTime * 9.0)) : 1.0;
        vec3 finalCol = litMetal + circuitCol * (gatePulse * (1.0 - trackMask * 0.65) * 1.15 + fresnel * 0.48) * alarmStrobe;

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = "Groth16ProofRingGLSL";
  return mat;
}

/**
 * 3. VaultObsidianFloorGLSL
 * Dark honed gunmetal-obsidian subterranean floor (or Swiss granite in Daylight Audit)
 * with concentric platinum floor-inlay rings and radial contact shadow gradient.
 */
export function createVaultObsidianFloorMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDaylightFactor: { value: 0.0 },
      uBreachState: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDaylightFactor;
      uniform float uBreachState;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float r = length(xz);

        float grain = vnoise(xz * 1.8) * 0.65 + vnoise(xz * 4.2) * 0.35;

        vec3 obsidianBase = vec3(0.036, 0.054, 0.086) + (grain - 0.5) * 0.018;
        vec3 swissStoneBase = vec3(0.84, 0.87, 0.91) + (grain - 0.5) * 0.035;
        vec3 col = mix(obsidianBase, swissStoneBase, uDaylightFactor);

        float ring1 = 1.0 - smoothstep(0.0, 0.045, abs(r - 6.2));
        float ring2 = 1.0 - smoothstep(0.0, 0.035, abs(r - 8.4));
        float ring3 = 1.0 - smoothstep(0.0, 0.03, abs(r - 11.2));

        vec2 gridCell = abs(fract((xz + vec2(1.325)) / 2.65) - 0.5);
        float gridLine = (1.0 - smoothstep(0.0, 0.014, min(gridCell.x, gridCell.y))) * smoothstep(9.5, 5.2, r);

        vec3 inlayTint = mix(
          mix(vec3(0.16, 0.58, 0.46), vec3(0.86, 0.20, 0.28), uBreachState),
          mix(vec3(0.38, 0.48, 0.58), vec3(0.75, 0.16, 0.24), uBreachState),
          uDaylightFactor
        );
        float pulse = 0.78 + 0.22 * sin(r * 1.4 - uTime * 1.8);
        col = mix(col, inlayTint * pulse, clamp(ring1 * 0.72 + ring2 * 0.52 + ring3 * 0.35 + gridLine * 0.28, 0.0, 0.85));

        float centerAo = smoothstep(0.6, 6.8, r);
        col *= mix(0.68, 1.0, centerAo);

        float outerFade = smoothstep(10.5, 17.0, r);
        vec3 horizonBg = mix(vec3(0.024, 0.035, 0.059), vec3(0.933, 0.949, 0.969), uDaylightFactor);
        col = mix(col, horizonBg, outerFade);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = "VaultObsidianFloorGLSL";
  return mat;
}

/**
 * 4. SectionCutawayGLSL
 * Subterranean vault architectural ribs & Ziggurat collar with smooth section
 * clipping plane, solid poche fill, and glowing bevel rim.
 */
export function createVaultSectionCutawayMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uCutEnabled: { value: 0.0 },
      uCutHeight: { value: 3.35 },
      uDaylightFactor: { value: 0.0 },
      uBreachState: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uCutEnabled;
      uniform float uCutHeight;
      uniform float uDaylightFactor;
      uniform float uBreachState;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;

      void main() {
        float clipDist = uCutHeight - vWorldPos.y;
        if (uCutEnabled > 0.5 && clipDist < 0.0) {
          discard;
        }

        vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.48, 0.76, 0.44));
        float diff = max(dot(N, L), 0.0);
        vec3 H = normalize(V + L);
        float spec = pow(max(dot(N, H), 0.0), 38.0) * 0.35;

        vec3 darkRib = vec3(0.11, 0.15, 0.22);
        vec3 lightRib = vec3(0.76, 0.81, 0.87);
        vec3 baseCol = mix(darkRib, lightRib, uDaylightFactor);

        float rimMask = uCutEnabled > 0.5 ? (1.0 - smoothstep(0.0, 0.24, clipDist)) : 0.0;
        vec3 rimCol = mix(vec3(0.20, 0.88, 0.64), vec3(0.96, 0.24, 0.32), uBreachState);

        vec3 col;
        if (!gl_FrontFacing && uCutEnabled > 0.5) {
          float hatch = 0.92 + 0.08 * sin((vWorldPos.x + vWorldPos.z) * 14.0);
          col = mix(vec3(0.16, 0.20, 0.26) * hatch, rimCol * 1.25, rimMask);
        } else {
          col = baseCol * (0.38 + 0.68 * diff) + vec3(1.0) * spec;
          col = mix(col, rimCol * 1.3, rimMask);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = "SectionCutawayGLSL";
  return mat;
}

/**
 * 5. DvpEscrowBeamGLSL
 * Bidirectional ISO 20022 pacs.008 Delivery-vs-Payment golden optical conduit.
 */
export function createDvpEscrowBeamMaterial(directionSign = 1.0): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uRollbackState: { value: 0.0 },
      uDirectionSign: { value: directionSign },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uRollbackState;
      uniform float uDirectionSign;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float core = pow(max(dot(N, V), 0.05), 0.75);

        float phase = uRollbackState > 0.5
          ? abs(fract(vUv.x * 3.0 + uTime * 2.4) - 0.5) * 2.0
          : fract(vUv.x * 4.0 - uTime * 1.65 * uDirectionSign);
        float packet = smoothstep(0.55, 0.96, phase);

        vec3 settledGold = mix(vec3(0.96, 0.62, 0.06), vec3(1.0, 0.88, 0.48), packet);
        vec3 rollbackRed = mix(vec3(0.92, 0.16, 0.24), vec3(1.0, 0.58, 0.22), packet);
        vec3 col = mix(settledGold, rollbackRed, uRollbackState);

        float alpha = clamp(0.45 + packet * 0.50, 0.38, 0.96) * (0.55 + 0.45 * core);
        gl_FragColor = vec4(col * (1.05 + packet * 0.55), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  mat.userData.tvtCustomShader = "DvpEscrowBeamGLSL";
  return mat;
}

export interface TvtStageMetricsPayload {
  mode: "threejs";
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  renderTier: RenderTier;
  fpsRolling: number;
  frameMsAvg: number;
  warmupFramesSkipped: number;
  paused: boolean;
  disposed: boolean;
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetricsPayload;
  }
}

const PBR_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "bumpMap",
  "emissiveMap",
  "aoMap",
] as const;

function countGeoTriangles(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
}

export function collectAndPublishStageMetrics(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  renderTier: RenderTier,
  perfPatch: {
    fpsRolling: number;
    frameMsAvg: number;
    warmupFramesSkipped: number;
    paused: boolean;
    disposed: boolean;
  },
  los: { heroLineOfSightRatio: number; heroLineOfSightClear: boolean }
): TvtStageMetricsPayload {
  const shaders = new Set<string>();
  const textures = new Set<string>();
  let walkedTris = 0;
  let hasShadowCaster = false;

  if (scene.environment instanceof THREE.Texture) {
    textures.add(scene.environment.uuid);
  }

  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Light && obj.castShadow) {
      hasShadowCaster = true;
    }
    if (obj instanceof THREE.Mesh) {
      if (obj.castShadow || obj.receiveShadow) hasShadowCaster = true;
      const gTris = countGeoTriangles(obj.geometry);
      walkedTris += obj instanceof THREE.InstancedMesh ? gTris * obj.count : gTris;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
          shaders.add(
            typeof mat.userData?.tvtCustomShader === "string"
              ? mat.userData.tvtCustomShader
              : mat.uuid
          );
        }
        const rec = mat as unknown as Record<string, unknown>;
        for (const slot of PBR_SLOTS) {
          const t = rec[slot];
          if (t instanceof THREE.Texture) {
            textures.add(t.uuid);
          }
        }
      }
    }
  });

  const infoTris = renderer.info.render.triangles;
  const payload: TvtStageMetricsPayload = {
    mode: "threejs",
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTris > 0 ? infoTris : walkedTris,
    drawCalls: renderer.info.render.calls,
    activeCustomShaders: shaders.size,
    pbrTextureCount: textures.size,
    hasShadows: renderer.shadowMap.enabled && hasShadowCaster,
    hasRaycast: true,
    renderTier,
    fpsRolling: perfPatch.fpsRolling,
    frameMsAvg: perfPatch.frameMsAvg,
    warmupFramesSkipped: perfPatch.warmupFramesSkipped,
    paused: perfPatch.paused,
    disposed: perfPatch.disposed,
    heroLineOfSightRatio: los.heroLineOfSightRatio,
    heroLineOfSightClear: los.heroLineOfSightClear,
  };

  if (typeof window !== "undefined") {
    window.__TVT_STAGE_METRICS__ = payload;
  }
  return payload;
}

export function evaluateHeroFrustumLineOfSight(
  camera: THREE.Camera,
  scene: THREE.Scene,
  heroAnchor: THREE.Vector3,
  heroRadius: number,
  raycaster: THREE.Raycaster,
  scratchRight: THREE.Vector3,
  scratchUp: THREE.Vector3,
  scratchTarget: THREE.Vector3,
  scratchDir: THREE.Vector3
): { heroLineOfSightRatio: number; heroLineOfSightClear: boolean } {
  camera.updateMatrixWorld();
  scratchRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  scratchUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

  const offset = 0.35 * heroRadius;
  const offsets: readonly [number, number][] = [
    [0, 0],
    [offset, 0],
    [-offset, 0],
    [0, offset],
    [0, -offset],
  ];

  let clearHits = 0;
  for (const [rx, ry] of offsets) {
    scratchTarget
      .copy(heroAnchor)
      .addScaledVector(scratchRight, rx)
      .addScaledVector(scratchUp, ry);
    scratchDir.subVectors(scratchTarget, camera.position);
    const distToAnchor = scratchDir.length();
    if (distToAnchor < 0.01) {
      clearHits += 1;
      continue;
    }
    scratchDir.divideScalar(distToAnchor);
    raycaster.set(camera.position, scratchDir);
    raycaster.near = 0.1;
    raycaster.far = distToAnchor + heroRadius;

    const hits = raycaster.intersectObjects(scene.children, true);
    let blockedByEnclosure = false;
    for (const hit of hits) {
      const obj = hit.object;
      if (!obj.visible || obj instanceof THREE.Line) continue;
      if (obj instanceof THREE.Mesh) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat && mat.transparent && typeof mat.opacity === "number" && mat.opacity < 0.5) {
          continue;
        }
        if (obj.userData?.isHeroSubject === true) {
          break;
        }
        if (obj.userData?.isVaultEnclosure === true && hit.distance < distToAnchor - 0.4) {
          blockedByEnclosure = true;
          break;
        }
      }
    }
    if (!blockedByEnclosure) {
      clearHits += 1;
    }
  }

  return {
    heroLineOfSightRatio: Math.round((clearHits / 5) * 100) / 100,
    heroLineOfSightClear: clearHits >= 4,
  };
}
