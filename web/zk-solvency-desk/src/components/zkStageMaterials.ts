import * as THREE from "three";

export type VaultLightingMode = "obsidian" | "daylight";
export type RenderTier = "high-gpu" | "balanced-swiftshader";

export interface VaultTierProfile {
  readonly tier: RenderTier;
  readonly rendererString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly pbrTextureSize: 128 | 256;
  readonly allowBloom: boolean;
  readonly minFrameIntervalMs: number;
}

const SOFTWARE_GPU_RE =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

export function detectVaultRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null
): VaultTierProfile {
  let rendererString = "unknown";
  let vendorString = "unknown";
  if (gl) {
    try {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) {
        const r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        const v = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL);
        if (typeof r === "string") rendererString = r;
        if (typeof v === "string") vendorString = v;
      } else {
        const r = gl.getParameter(gl.RENDERER);
        if (typeof r === "string") rendererString = r;
      }
    } catch {
      // Masked renderer string fallback
    }
  }
  const isSoftware =
    !gl || SOFTWARE_GPU_RE.test(rendererString) || SOFTWARE_GPU_RE.test(vendorString);
  if (isSoftware) {
    return {
      tier: "balanced-swiftshader",
      rendererString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      pbrTextureSize: 128,
      allowBloom: false,
      minFrameIntervalMs: 110,
    };
  }
  return {
    tier: "high-gpu",
    rendererString,
    maxDpr: 2.0,
    shadowMapSize: 1024,
    shadowMapType: THREE.PCFSoftShadowMap,
    pbrTextureSize: 256,
    allowBloom: true,
    minFrameIntervalMs: 0,
  };
}

/**
 * Rule 2: World-space box/planar UV projection ensuring matching texel density
 * across top caps and vertical side faces (zero zebra-stripe stretching).
 */
export function normalizeGeometryBoxUvs(
  geo: THREE.BufferGeometry,
  texelScale = 0.45
): THREE.BufferGeometry {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * texelScale + 0.5;
      uvs[i * 2 + 1] = z * texelScale + 0.5;
    } else if (nx >= nz) {
      uvs[i * 2] = z * texelScale + 0.5;
      uvs[i * 2 + 1] = y * texelScale + 0.5;
    } else {
      uvs[i * 2] = x * texelScale + 0.5;
      uvs[i * 2 + 1] = y * texelScale + 0.5;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

interface EnvLightPanel {
  readonly pos: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function bakeStudioPmrem(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvLightPanel[],
  sigma: number
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(44, 28, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.72, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const panelMats: THREE.Material[] = [];
  for (const p of panels) {
    const col = new THREE.Color(p.colorHex).multiplyScalar(p.intensity);
    const m = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(planeGeo, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.scale.set(p.size[0], p.size[1], 1);
    mesh.lookAt(p.lookAt[0], p.lookAt[1], p.lookAt[2]);
    envScene.add(mesh);
    panelMats.push(m);
  }

  const rt = pmrem.fromScene(envScene, sigma);
  domeGeo.dispose();
  domeMat.dispose();
  planeGeo.dispose();
  panelMats.forEach((m) => m.dispose());
  return rt;
}

export class ZkStagePmremController {
  private readonly renderer: THREE.WebGLRenderer;
  private obsidianTarget: THREE.WebGLRenderTarget | null = null;
  private daylightTarget: THREE.WebGLRenderTarget | null = null;
  private appliedMode: VaultLightingMode | null = null;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
  }

  private ensureTarget(mode: VaultLightingMode): THREE.WebGLRenderTarget {
    if (mode === "obsidian") {
      if (!this.obsidianTarget) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        // ObsidianLabPMREM — Subterranean Zurich Cryptographic Bullion Chamber
        this.obsidianTarget = bakeStudioPmrem(
          pmrem,
          "#050912",
          "#0d1728",
          "#03060c",
          [
            { pos: [-7, 22, 0], lookAt: [-7, 0, 0], size: [3.4, 28], colorHex: "#dceeff", intensity: 4.8 },
            { pos: [7, 22, 0], lookAt: [7, 0, 0], size: [3.4, 28], colorHex: "#b8e2ff", intensity: 4.4 },
            { pos: [-19, 7, -11], lookAt: [0, 2.5, 0], size: [18, 4.6], colorHex: "#34d399", intensity: 3.1 },
            { pos: [19, 6.5, 11], lookAt: [0, 2.5, 0], size: [15, 4.2], colorHex: "#f59e0b", intensity: 2.3 },
          ],
          0.02
        );
        pmrem.dispose();
      }
      return this.obsidianTarget;
    }

    if (!this.daylightTarget) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      // ClinicalDaylightPMREM — Swiss Daylight Regulatory Audit Chamber (baked lazily on toggle)
      this.daylightTarget = bakeStudioPmrem(
        pmrem,
        "#cfdbe9",
        "#edf2f7",
        "#babec4",
        [
          { pos: [0, 24, 0], lookAt: [0, 0, 0], size: [28, 28], colorHex: "#ffffff", intensity: 3.1 },
          { pos: [20, 12, 9], lookAt: [0, 2, 0], size: [16, 10], colorHex: "#f7fbff", intensity: 2.6 },
          { pos: [-20, 10, -9], lookAt: [0, 2, 0], size: [16, 10], colorHex: "#d6e8f8", intensity: 1.85 },
        ],
        0.038
      );
      pmrem.dispose();
    }
    return this.daylightTarget;
  }

  applyMode(
    mode: VaultLightingMode,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    keyLight: THREE.DirectionalLight,
    rimLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight
  ): boolean {
    if (this.disposed || this.appliedMode === mode) {
      return false;
    }
    this.appliedMode = mode;

    if (mode === "obsidian") {
      scene.environment = this.ensureTarget("obsidian").texture;
      scene.environmentIntensity = 1.05;
      scene.background = new THREE.Color("#06090f");
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.set("#06090f");
        scene.fog.near = 19;
        scene.fog.far = 42;
      }
      renderer.toneMappingExposure = 1.12;
      hemiLight.color.set("#a7c5eb");
      hemiLight.groundColor.set("#09101c");
      hemiLight.intensity = 0.62;
      keyLight.color.set("#e2f1ff");
      keyLight.intensity = 1.95;
      keyLight.position.set(9.5, 16.5, 10.5);
      rimLight.color.set("#34d399");
      rimLight.intensity = 0.92;
      rimLight.position.set(-11, 8.5, -9.5);
    } else {
      scene.environment = this.ensureTarget("daylight").texture;
      scene.environmentIntensity = 0.96;
      scene.background = new THREE.Color("#eef2f7");
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.set("#eef2f7");
        scene.fog.near = 22;
        scene.fog.far = 48;
      }
      renderer.toneMappingExposure = 1.04;
      hemiLight.color.set("#ffffff");
      hemiLight.groundColor.set("#cbd5e1");
      hemiLight.intensity = 1.08;
      keyLight.color.set("#fffcf5");
      keyLight.intensity = 1.65;
      keyLight.position.set(11.5, 17.5, 9.0);
      rimLight.color.set("#38bdf8");
      rimLight.intensity = 0.58;
      rimLight.position.set(-10, 9.5, -8.5);
    }
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.obsidianTarget?.dispose();
    this.daylightTarget?.dispose();
    this.obsidianTarget = null;
    this.daylightTarget = null;
  }
}

export interface ZkPbrStack {
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly metalnessMap?: THREE.DataTexture;
  dispose(): void;
}

export interface ZkStagePbrLibrary {
  readonly brushedPlatinum: ZkPbrStack;
  readonly gunmetalObsidian: ZkPbrStack;
  readonly sovereignGold: ZkPbrStack;
  readonly forgedCarbonHsm: ZkPbrStack;
  readonly ashlarStone: ZkPbrStack;
  disposeAll(): void;
}

function hashPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(seed, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoisePeriodic(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const v00 = hashPeriodic(x0, y0, period, seed);
  const v10 = hashPeriodic(x0 + 1, y0, period, seed);
  const v01 = hashPeriodic(x0, y0 + 1, period, seed);
  const v11 = hashPeriodic(x0 + 1, y0 + 1, period, seed);
  return (v00 + (v10 - v00) * sx) * (1 - sy) + (v01 + (v11 - v01) * sx) * sy;
}

function clampByte(v: number): number {
  const n = Math.round(v * 255);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function makeDataTex(
  buf: Uint8Array<ArrayBuffer>,
  size: number,
  srgb: boolean,
  repeat: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function sobelNormals(
  height: Float32Array,
  size: number,
  normalStrength: number
): Uint8Array<ArrayBuffer> {
  const capped = Math.min(0.58, Math.max(0.12, normalStrength));
  const out = new Uint8Array(new ArrayBuffer(size * size * 4));
  const mask = size - 1;
  const hAt = (x: number, y: number) => height[(y & mask) * size + (x & mask)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        (hAt(x + 1, y - 1) +
          2 * hAt(x + 1, y) +
          hAt(x + 1, y + 1) -
          (hAt(x - 1, y - 1) + 2 * hAt(x - 1, y) + hAt(x - 1, y + 1))) *
        capped;
      const dy =
        (hAt(x - 1, y + 1) +
          2 * hAt(x, y + 1) +
          hAt(x + 1, y + 1) -
          (hAt(x - 1, y - 1) + 2 * hAt(x, y - 1) + hAt(x + 1, y - 1))) *
        capped;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      out[idx] = clampByte(-dx * inv * 0.5 + 0.5);
      out[idx + 1] = clampByte(-dy * inv * 0.5 + 0.5);
      out[idx + 2] = clampByte(inv * 0.5 + 0.5);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function buildMetalStack(
  baseRgb: readonly [number, number, number],
  roughBase: number,
  metalBase: number,
  flutes: number,
  seed: number,
  repeat: number,
  size: 128 | 256 = 256
): ZkPbrStack {
  const albedo = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rough = new Uint8Array(new ArrayBuffer(size * size * 4));
  const metal = new Uint8Array(new ArrayBuffer(size * size * 4));
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const brush =
        vnoisePeriodic(u * 6, v * 0.5, 16, seed) * 0.65 +
        vnoisePeriodic(u * 18, v, 32, seed + 19) * 0.35;
      const flute = flutes > 0 ? 0.5 + 0.5 * Math.cos(u * flutes * Math.PI * 2) : 0.5;
      const shade = 0.88 + (brush - 0.5) * 0.16 + (flute - 0.5) * 0.1;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(baseRgb[0] * shade);
      albedo[idx + 1] = clampByte(baseRgb[1] * shade);
      albedo[idx + 2] = clampByte(baseRgb[2] * shade);
      albedo[idx + 3] = 255;

      const rb = clampByte(
        Math.max(0.08, Math.min(0.92, roughBase + (brush - 0.5) * 0.12 + (0.5 - flute) * 0.06))
      );
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(metalBase);
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = 0.5 + (flute - 0.5) * 0.28 + (brush - 0.5) * 0.16;
    }
  }

  const normalBuf = sobelNormals(height, size, 0.52);
  const map = makeDataTex(albedo, size, true, repeat);
  const normalMap = makeDataTex(normalBuf, size, false, repeat);
  const roughnessMap = makeDataTex(rough, size, false, repeat);
  const metalnessMap = makeDataTex(metal, size, false, repeat);
  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
    },
  };
}

function buildAshlarStoneStack(seed: number, repeat: number, size: 128 | 256 = 256): ZkPbrStack {
  const albedo = new Uint8Array(new ArrayBuffer(size * size * 4));
  const rough = new Uint8Array(new ArrayBuffer(size * size * 4));
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * 4);
    const lv = (v * 4) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const lu = ((u + (row % 2) * 0.25) * 2) % 1;
      const joint = lu < 0.018 || lv < 0.022 ? 1 : 0;
      const grain =
        vnoisePeriodic(u, v, 8, seed) * 0.6 + vnoisePeriodic(u, v, 24, seed + 37) * 0.4;
      const base = 0.19 + (grain - 0.5) * 0.07 - joint * 0.06;

      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(base * 0.94);
      albedo[idx + 1] = clampByte(base * 1.0);
      albedo[idx + 2] = clampByte(base * 1.12);
      albedo[idx + 3] = 255;

      const rb = clampByte(0.58 + (1 - grain) * 0.16 + joint * 0.15);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      height[y * size + x] = 0.55 + (grain - 0.5) * 0.22 - joint * 0.35;
    }
  }

  const normalBuf = sobelNormals(height, size, 0.55);
  const map = makeDataTex(albedo, size, true, repeat);
  const normalMap = makeDataTex(normalBuf, size, false, repeat);
  const roughnessMap = makeDataTex(rough, size, false, repeat);
  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createZkStagePbrLibrary(textureSize: 128 | 256 = 256): ZkStagePbrLibrary {
  const size: 128 | 256 = textureSize <= 128 ? 128 : 256;
  const brushedPlatinum = buildMetalStack([0.82, 0.86, 0.91], 0.24, 0.92, 16, 101, 1.0, size);
  const gunmetalObsidian = buildMetalStack([0.13, 0.16, 0.21], 0.32, 0.86, 8, 202, 1.25, size);
  const sovereignGold = buildMetalStack([0.88, 0.69, 0.32], 0.22, 0.94, 12, 303, 1.0, size);
  const forgedCarbonHsm = buildMetalStack([0.09, 0.12, 0.17], 0.36, 0.64, 32, 404, 1.5, size);
  const ashlarStone = buildAshlarStoneStack(505, 1.5, size);

  return {
    brushedPlatinum,
    gunmetalObsidian,
    sovereignGold,
    forgedCarbonHsm,
    ashlarStone,
    disposeAll() {
      brushedPlatinum.dispose();
      gunmetalObsidian.dispose();
      sovereignGold.dispose();
      forgedCarbonHsm.dispose();
      ashlarStone.dispose();
    },
  };
}
