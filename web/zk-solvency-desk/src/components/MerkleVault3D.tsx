import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  DvpSettlementResult,
  HashCircuitFamily,
  InclusionProof,
  MerkleSumNode,
  MerkleSumTreeSnapshot,
  VerificationReport,
  collectPathNodeIds,
  formatCompactUsd,
  shortHash,
} from "../engines/zkLedgerEngine";
import { Dictionary, Locale } from "../i18n/translations";
import { ClientPerfTelemetryGuard } from "../utils/clientPerfTelemetryGuard";
import { clampFrameDelta, expDampAlpha } from "../utils/studioMotion";
import {
  VaultLightingMode,
  ZkStagePmremController,
  createZkStagePbrLibrary,
  detectVaultRenderTier,
  normalizeGeometryBoxUvs,
} from "./zkStageMaterials";
import {
  createChamferedSquareTerraceGeometry,
  createFacetedEmeraldCrystalGeometry,
} from "./zkStageGeometries";
import {
  ZK_ACTIVITY_PHASES,
  ZkActivityDirectorState,
  ZkActivityPhaseId,
  advanceZkActivityDirector,
  computeZkChoreographyFrame,
  createZkActivityDirectorState,
  getZkActivityPhaseMeta,
  selectZkActivityPhase,
  toggleZkActivityAutoCycle,
} from "../engines/zkActivityDirector";
import { ZkVaultAudioFoley } from "../engines/zkAudioFoley";
import {
  ZK_GUIDED_TOUR_STOPS,
  ZkGuidedTourState,
  advanceZkGuidedTour,
  cancelZkGuidedTour,
  createIdleZkGuidedTourState,
  evaluateZkGuidedTourPose,
  getZkGuidedTourStop,
  jumpToZkGuidedTourStop,
  startZkGuidedTour,
} from "../engines/zkGuidedTour";
import { createLivingZkVaultMachinery } from "../graphics/livingZkVaultMachinery";
import {
  collectAndPublishStageMetrics,
  createDvpEscrowBeamMaterial,
  createGroth16ProofRingMaterial,
  createMerkleCrystalZigguratMaterial,
  createVaultObsidianFloorMaterial,
  createVaultSectionCutawayMaterial,
  evaluateHeroFrustumLineOfSight,
} from "./zkStageShaders";

export type VaultCameraMode = "SOLVENCY" | "PROOF_PATH" | "DVP_ESCROW" | "CUTAWAY";

const CAMERA_PRESETS: Record<
  VaultCameraMode,
  { radius: number; y: number; lookY: number; yawBias: number }
> = {
  SOLVENCY: { radius: 15.1, y: 7.25, lookY: 2.58, yawBias: 0.66 },
  PROOF_PATH: { radius: 11.4, y: 5.5, lookY: 2.42, yawBias: 0.36 },
  DVP_ESCROW: { radius: 12.2, y: 6.1, lookY: 2.05, yawBias: -0.52 },
  CUTAWAY: { radius: 10.2, y: 5.15, lookY: 2.52, yawBias: 0.18 },
};

export interface MerkleVault3DProps {
  tree: MerkleSumTreeSnapshot;
  proof: InclusionProof;
  verification: VerificationReport;
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  cameraMode: VaultCameraMode;
  onCameraModeChange: (mode: VaultCameraMode) => void;
  lightingMode: VaultLightingMode;
  onToggleLightingMode: () => void;
  r1csHashFamily: HashCircuitFamily;
  dvpResult: DvpSettlementResult;
  compromisedNodeIds: readonly string[];
  activeAttackLabel: string | null;
  t: Dictionary;
  isPaused?: boolean;
  onTogglePause?: () => void;
  cameraResetSeq?: number;
  onResetCamera?: () => void;
  locale?: Locale;
  docsOpen?: boolean;
}

interface NodePosition3D {
  node: MerkleSumNode;
  pos: THREE.Vector3;
}

interface HoveredPedestalCard {
  leafIdx: number;
  userId: string;
  institutionName: string;
  balanceLabel: string;
  hashShort: string;
  roleLabel: string;
}

function computeZigguratPositions(tree: MerkleSumTreeSnapshot): Map<string, NodePosition3D> {
  const map = new Map<string, NodePosition3D>();
  const spacing = 2.62;
  const baseLeafY = 0.78;
  const levelStepY = 0.96;

  const leaves = tree.levels[0];
  leaves.forEach((leaf, idx) => {
    let x = 0;
    let z = 0;
    if (leaves.length === 16) {
      const gx = (idx & 1 ? 1 : 0) + (idx & 4 ? 2 : 0);
      const gz = (idx & 2 ? 1 : 0) + (idx & 8 ? 2 : 0);
      x = (gx - 1.5) * spacing;
      z = (gz - 1.5) * spacing;
    } else {
      const cols = Math.ceil(Math.sqrt(leaves.length));
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      x = (col - (cols - 1) / 2) * spacing;
      z = (row - (Math.ceil(leaves.length / cols) - 1) / 2) * spacing;
    }
    map.set(leaf.id, { node: leaf, pos: new THREE.Vector3(x, baseLeafY, z) });
  });

  for (let lvl = 1; lvl < tree.levels.length; lvl++) {
    const levelNodes = tree.levels[lvl];
    levelNodes.forEach((node, idx) => {
      const leftPos = map.get(`L${lvl - 1}-${idx * 2}`)?.pos ?? new THREE.Vector3();
      const rightPos = map.get(`L${lvl - 1}-${idx * 2 + 1}`)?.pos ?? new THREE.Vector3();
      const mid = new THREE.Vector3().addVectors(leftPos, rightPos).multiplyScalar(0.5);
      mid.y = baseLeafY + lvl * levelStepY;
      map.set(node.id, { node, pos: mid });
    });
  }

  return map;
}

function checkWebGLSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

interface StageImperativeHandles {
  syncScene: () => void;
  setPaused: (paused: boolean) => void;
  adjustZoom: (delta: number) => number;
  resetOrbit: () => number;
  renderImmediate: () => void;
  toggleGuidedTour: () => boolean;
  jumpToTourStop: (stopIdx: 0 | 1 | 2 | 3) => void;
  cancelGuidedTour: () => void;
}

export const MerkleVault3D: React.FC<MerkleVault3DProps> = ({
  tree,
  proof,
  verification,
  selectedUserId,
  onSelectUser,
  cameraMode,
  onCameraModeChange,
  lightingMode,
  onToggleLightingMode,
  r1csHashFamily,
  dvpResult,
  compromisedNodeIds,
  activeAttackLabel,
  t,
  isPaused = false,
  onTogglePause,
  cameraResetSeq = 0,
  onResetCamera,
  locale = "en",
  docsOpen = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const stageRef = useRef<StageImperativeHandles | null>(null);

  const [webglOk, setWebglOk] = useState<boolean>(() => checkWebGLSupport());
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [hoveredLeafIdx, setHoveredLeafIdx] = useState<number | null>(null);

  const directorStateRef = useRef<ZkActivityDirectorState>(
    createZkActivityDirectorState("witness_seal", true)
  );
  const [activePhase, setActivePhase] = useState<ZkActivityPhaseId>("witness_seal");
  const [autoCycle, setAutoCycle] = useState<boolean>(true);

  // Wave 19G: Opt-In Procedural Web Audio Foley (muted by default, 0 AudioContext until click)
  const audioFoleyRef = useRef<ZkVaultAudioFoley | null>(null);
  if (audioFoleyRef.current === null) {
    audioFoleyRef.current = new ZkVaultAudioFoley();
  }
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  // Wave 19G: 4-Stop Guided Cinematic Camera Tour
  const tourStateRef = useRef<ZkGuidedTourState>(createIdleZkGuidedTourState());
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<0 | 1 | 2 | 3>(0);

  const pathNodeSet = useMemo(
    () => new Set(collectPathNodeIds(proof.leafIndex, tree.depth)),
    [proof.leafIndex, tree.depth]
  );
  const siblingNodeSet = useMemo(
    () => new Set(proof.siblings.map((s) => `L${s.level}-${s.index}`)),
    [proof.siblings]
  );
  const compromisedSet = useMemo(() => new Set(compromisedNodeIds), [compromisedNodeIds]);
  const isBreach = !verification.isValid;

  // Dynamic hover callout derived from live props (Rule 7: never stale after click-to-mutate!)
  const hoveredCard: HoveredPedestalCard | null = useMemo(() => {
    if (hoveredLeafIdx === null) return null;
    const leaf = tree.levels[0]?.[hoveredLeafIdx];
    const acct = tree.accounts[hoveredLeafIdx];
    if (!leaf || !acct) return null;
    const onPath = pathNodeSet.has(leaf.id);
    const isSib = siblingNodeSet.has(leaf.id);
    const isTampered = leaf.isTampered || compromisedSet.has(leaf.id) || acct.balanceCents < 0;
    const roleLabel = isTampered
      ? locale === "vi"
        ? "LÁ BỊ GIẢ MẠO"
        : "COMPROMISED LEAF"
      : onPath
      ? locale === "vi"
        ? "ĐANG XÁC MINH"
        : "ACTIVE PROOF LEAF"
      : isSib
      ? locale === "vi"
        ? "NHÁNH KỀ O(LOG N)"
        : "PROOF SIBLING"
      : locale === "vi"
      ? "LÁ ẨN DANH ZK"
      : "ZK OPAQUE LEAF";
    return {
      leafIdx: hoveredLeafIdx,
      userId: acct.userId,
      institutionName: acct.institutionName,
      balanceLabel: formatCompactUsd(acct.balanceCents),
      hashShort: shortHash(leaf.hash, 8, 6),
      roleLabel,
    };
  }, [hoveredLeafIdx, tree, pathNodeSet, siblingNodeSet, compromisedSet, locale]);

  // Keep latest props in a mutable ref so the persistent WebGL2 stage never unmounts!
  const latestPropsRef = useRef({
    tree,
    proof,
    verification,
    selectedUserId,
    onSelectUser,
    cameraMode,
    lightingMode,
    r1csHashFamily,
    dvpResult,
    pathNodeSet,
    siblingNodeSet,
    compromisedSet,
    isBreach,
    isPaused,
  });
  latestPropsRef.current = {
    tree,
    proof,
    verification,
    selectedUserId,
    onSelectUser,
    cameraMode,
    lightingMode,
    r1csHashFamily,
    dvpResult,
    pathNodeSet,
    siblingNodeSet,
    compromisedSet,
    isBreach,
    isPaused,
  };

  // Mount persistent WebGL2 Renderer + Scene ONCE (canvasStayedMounted === true across all interactions!)
  useEffect(() => {
    if (!webglOk) return;
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false, // Rule 10 mandatory: never true!
      });
    } catch {
      setWebglOk(false);
      return;
    }

    const gl = renderer.getContext();
    const gl2 =
      typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext
        ? gl
        : null;
    const tierProfile = detectVaultRenderTier(gl);
    const tierLabel = tierProfile.tier === "balanced-swiftshader" ? "SW" : "GPU";

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = tierProfile.shadowMapType;
    renderer.shadowMap.autoUpdate = tierProfile.tier === "high-gpu";
    renderer.shadowMap.needsUpdate = true;

    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.replaceChildren();
    container.appendChild(canvas);

    const perfGuard = new ClientPerfTelemetryGuard({
      skipFirstN: 5,
      windowSize: 16,
      domUpdateStride: 2,
      tierLabel,
    });
    perfGuard.bindElement(fpsPillRef.current);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#06090f");
    scene.fog = new THREE.Fog("#06090f", 19, 42);

    const camera = new THREE.PerspectiveCamera(41, 16 / 10, 0.1, 100);
    camera.position.set(8.6, 7.4, 10.2);

    // Zero PointLights (Rule 10): Directional Key + Directional Rim + Hemisphere IBL
    const hemiLight = new THREE.HemisphereLight("#a7c5eb", "#09101c", 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight("#e2f1ff", 1.95);
    keyLight.position.set(9.5, 16.5, 10.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(tierProfile.shadowMapSize, tierProfile.shadowMapSize);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 38;
    keyLight.shadow.camera.left = -9.5;
    keyLight.shadow.camera.right = 9.5;
    keyLight.shadow.camera.top = 9.5;
    keyLight.shadow.camera.bottom = -9.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#34d399", 0.92);
    rimLight.position.set(-11, 8.5, -9.5);
    scene.add(rimLight);

    // Lazy-baked PMREM IBL + 19 DataTextures (20 unique PBR textures total; 128px on SW, 256px on GPU)
    const pmremRig = new ZkStagePmremController(renderer);
    const pbrLib = createZkStagePbrLibrary(tierProfile.pbrTextureSize);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // 1. Subterranean Vault Floor (Custom Shader #1: VaultObsidianFloorGLSL)
    const floorGeo = new THREE.PlaneGeometry(34, 34, 32, 32);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = createVaultObsidianFloorMaterial();
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.02;
    scene.add(floorMesh);
    disposableGeos.push(floorGeo);
    disposableMats.push(floorMat);

    // Central Grounded Vault Plinth (PBR Stack #1: ashlarStone, 3 textures)
    const plinthGeo = normalizeGeometryBoxUvs(
      new THREE.CylinderGeometry(6.55, 7.05, 0.22, 48, 1),
      0.38
    );
    const plinthMat = new THREE.MeshStandardMaterial({
      color: "#9aa5b4",
      map: pbrLib.ashlarStone.map,
      normalMap: pbrLib.ashlarStone.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrLib.ashlarStone.roughnessMap,
      roughness: 0.72,
      metalness: 0.14,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.y = 0.09;
    plinthMesh.receiveShadow = true;
    plinthMesh.userData.isHeroSubject = true;
    scene.add(plinthMesh);
    disposableGeos.push(plinthGeo);
    disposableMats.push(plinthMat);

    // 2. 16 Brushed-Platinum Institutional Vault Pedestals (1 InstancedMesh + PBR Stack #2: 4 textures)
    const pedestalGeo = normalizeGeometryBoxUvs(
      new THREE.CylinderGeometry(0.46, 0.56, 0.54, 24, 2),
      0.75
    );
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: "#dce3ec",
      map: pbrLib.brushedPlatinum.map,
      normalMap: pbrLib.brushedPlatinum.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrLib.brushedPlatinum.roughnessMap,
      metalnessMap: pbrLib.brushedPlatinum.metalnessMap,
      roughness: 0.28,
      metalness: 0.88,
    });
    const pedestalInstanced = new THREE.InstancedMesh(pedestalGeo, pedestalMat, 16);
    pedestalInstanced.castShadow = true;
    pedestalInstanced.receiveShadow = true;
    pedestalInstanced.userData.isHeroSubject = true;
    scene.add(pedestalInstanced);
    disposableGeos.push(pedestalGeo);
    disposableMats.push(pedestalMat);

    // Grounded Contact Collar Rings under all 16 pedestals (Rule 4 grounding)
    const collarGeo = new THREE.RingGeometry(0.55, 0.72, 24);
    collarGeo.rotateX(-Math.PI / 2);
    const collarMat = new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const collarInstanced = new THREE.InstancedMesh(collarGeo, collarMat, 16);
    collarInstanced.userData.isHeroSubject = true;
    scene.add(collarInstanced);
    disposableGeos.push(collarGeo);
    disposableMats.push(collarMat);

    // 3. Stepped Gunmetal-Obsidian Ziggurat Terrace Frames (PBR Stack #3: 4 textures)
    const terraceMat = new THREE.MeshStandardMaterial({
      color: "#8b98a9",
      map: pbrLib.gunmetalObsidian.map,
      normalMap: pbrLib.gunmetalObsidian.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrLib.gunmetalObsidian.roughnessMap,
      metalnessMap: pbrLib.gunmetalObsidian.metalnessMap,
      roughness: 0.34,
      metalness: 0.84,
    });
    disposableMats.push(terraceMat);

    const terraceSpecs = [
      { halfSpan: 3.55, chamfer: 0.72, y: 1.62 },
      { halfSpan: 2.48, chamfer: 0.52, y: 2.58 },
      { halfSpan: 1.48, chamfer: 0.34, y: 3.54 },
    ];
    for (const spec of terraceSpecs) {
      const tGeo = createChamferedSquareTerraceGeometry(
        spec.halfSpan,
        spec.chamfer,
        0.068,
        64,
        16
      );
      const tMesh = new THREE.Mesh(tGeo, terraceMat);
      tMesh.position.y = spec.y;
      tMesh.castShadow = true;
      tMesh.userData.isHeroSubject = true;
      scene.add(tMesh);
      disposableGeos.push(tGeo);
    }

    // Sovereign Root Champagne-Gold Crown Bezel (PBR Stack #4: 4 textures)
    const goldPbrMat = new THREE.MeshStandardMaterial({
      color: "#f4d284",
      map: pbrLib.sovereignGold.map,
      normalMap: pbrLib.sovereignGold.normalMap,
      normalScale: new THREE.Vector2(0.20, 0.20),
      roughnessMap: pbrLib.sovereignGold.roughnessMap,
      metalnessMap: pbrLib.sovereignGold.metalnessMap,
      roughness: 0.24,
      metalness: 0.92,
    });
    disposableMats.push(goldPbrMat);

    const rootBezelGeo = createChamferedSquareTerraceGeometry(0.88, 0.28, 0.052, 64, 16);
    const rootBezelMesh = new THREE.Mesh(rootBezelGeo, goldPbrMat);
    rootBezelMesh.position.set(0, 4.62, 0);
    rootBezelMesh.userData.isHeroSubject = true;
    scene.add(rootBezelMesh);
    disposableGeos.push(rootBezelGeo);

    // 4. 5-Level Emerald-Jade Merkle-Sum Crystal Ziggurat (Custom Shader #2: MerkleCrystalZigguratGLSL)
    // 31 faceted emerald-cut crystals merged into 1 single draw call with dynamic role + scale updates!
    const unitCrystalGeo = createFacetedEmeraldCrystalGeometry();
    const unitPosAttr = unitCrystalGeo.attributes.position;
    const unitNormAttr = unitCrystalGeo.attributes.normal;
    const unitUvAttr = unitCrystalGeo.attributes.uv;
    const vertsPerCrystal = unitPosAttr.count; // 1,176 vertices = 392 tris per crystal
    const crystalCount = 31; // 16 + 8 + 4 + 2 + 1
    const baseUnitPositions = new Float32Array(unitPosAttr.array);

    const mergedPositions = new Float32Array(crystalCount * vertsPerCrystal * 3);
    const mergedNormals = new Float32Array(crystalCount * vertsPerCrystal * 3);
    const mergedUvs = new Float32Array(crystalCount * vertsPerCrystal * 2);
    const mergedRoles = new Float32Array(crystalCount * vertsPerCrystal * 3);

    for (let c = 0; c < crystalCount; c++) {
      mergedNormals.set(unitNormAttr.array, c * vertsPerCrystal * 3);
      mergedUvs.set(unitUvAttr.array, c * vertsPerCrystal * 2);
    }
    unitCrystalGeo.dispose();

    const zigguratGeo = new THREE.BufferGeometry();
    const zigguratPosAttr = new THREE.BufferAttribute(mergedPositions, 3);
    const zigguratRoleAttr = new THREE.BufferAttribute(mergedRoles, 3);
    zigguratGeo.setAttribute("position", zigguratPosAttr);
    zigguratGeo.setAttribute("normal", new THREE.BufferAttribute(mergedNormals, 3));
    zigguratGeo.setAttribute("uv", new THREE.BufferAttribute(mergedUvs, 2));
    zigguratGeo.setAttribute("aCrystalRole", zigguratRoleAttr);

    const zigguratMat = createMerkleCrystalZigguratMaterial();
    const zigguratMesh = new THREE.Mesh(zigguratGeo, zigguratMat);
    zigguratMesh.castShadow = true;
    zigguratMesh.userData.isHeroSubject = true;
    scene.add(zigguratMesh);
    disposableGeos.push(zigguratGeo);
    disposableMats.push(zigguratMat);

    // Invisible lightweight sphere pickers at the 16 leaf crystals so clicking either pedestal OR leaf crystal picks cleanly
    const leafPickGeo = new THREE.SphereGeometry(0.58, 8, 6);
    const leafPickMat = new THREE.MeshBasicMaterial({ visible: false });
    const leafPickers: THREE.Mesh[] = [];
    for (let i = 0; i < 16; i++) {
      const pm = new THREE.Mesh(leafPickGeo, leafPickMat);
      pm.userData.leafIdx = i;
      scene.add(pm);
      leafPickers.push(pm);
    }
    disposableGeos.push(leafPickGeo);
    disposableMats.push(leafPickMat);

    // 5. Batched LineSegments Hash Conduits (all 30 binary tree links in 1 draw call)
    const conduitPositions = new Float32Array(30 * 2 * 3);
    const conduitGeo = new THREE.BufferGeometry();
    const conduitPosAttr = new THREE.BufferAttribute(conduitPositions, 3);
    conduitGeo.setAttribute("position", conduitPosAttr);
    const conduitMat = new THREE.LineBasicMaterial({
      color: "#475569",
      transparent: true,
      opacity: 0.52,
    });
    const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat);
    scene.add(conduitLines);
    disposableGeos.push(conduitGeo);
    disposableMats.push(conduitMat);

    // Active 4-Hop O(log N) Inclusion Proof Tubes + Climbing Hash Orbs
    const unitHopCylinderGeo = new THREE.CylinderGeometry(0.052, 0.052, 1, 12, 4);
    const activeHopMat = new THREE.MeshStandardMaterial({
      color: "#10b981",
      emissive: "#059669",
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.35,
    });
    const hopMeshes: THREE.Mesh[] = [];
    for (let h = 0; h < 4; h++) {
      const hm = new THREE.Mesh(unitHopCylinderGeo, activeHopMat);
      hm.userData.isHeroSubject = true;
      scene.add(hm);
      hopMeshes.push(hm);
    }
    disposableGeos.push(unitHopCylinderGeo);
    disposableMats.push(activeHopMat);

    const pulseGeo = new THREE.SphereGeometry(0.13, 16, 12);
    const pulseMat = new THREE.MeshStandardMaterial({
      color: "#34d399",
      emissive: "#10b981",
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });
    const pulseOrbs = [0, 0.33, 0.66].map((phase) => {
      const orb = new THREE.Mesh(pulseGeo, pulseMat);
      orb.userData.isHeroSubject = true;
      scene.add(orb);
      return { orb, phase };
    });
    disposableGeos.push(pulseGeo);
    disposableMats.push(pulseMat);

    // 6. Orbiting Groth16 192 B Toroidal Proof Rings (Custom Shader #3: Groth16ProofRingGLSL)
    const grothRingMat = createGroth16ProofRingMaterial();
    const grothRingGeo1 = new THREE.TorusGeometry(1.38, 0.082, 24, 96);
    const grothRingGeo2 = new THREE.TorusGeometry(1.70, 0.044, 16, 80);
    const grothRing1 = new THREE.Mesh(grothRingGeo1, grothRingMat);
    const grothRing2 = new THREE.Mesh(grothRingGeo2, grothRingMat);
    grothRing1.position.set(0, 4.62, 0);
    grothRing2.position.set(0, 4.62, 0);
    grothRing2.rotation.x = Math.PI / 2.2;
    grothRing1.userData.isHeroSubject = true;
    grothRing2.userData.isHeroSubject = true;
    scene.add(grothRing1, grothRing2);
    disposableGeos.push(grothRingGeo1, grothRingGeo2);
    disposableMats.push(grothRingMat);

    // 7. ISO 20022 pacs.008 Golden DvP Escrow Twin Beams (Custom Shader #4: DvpEscrowBeamGLSL)
    const dvpBeamMatA = createDvpEscrowBeamMaterial(1.0);
    const dvpBeamMatB = createDvpEscrowBeamMaterial(-1.0);
    disposableMats.push(dvpBeamMatA, dvpBeamMatB);

    const buildDvpCurve = (start: THREE.Vector3, end: THREE.Vector3, apexLift: number) => {
      const mid = start.clone().lerp(end, 0.5);
      mid.y += apexLift;
      return new THREE.QuadraticBezierCurve3(start, mid, end);
    };

    let dvpGeoA: THREE.BufferGeometry = new THREE.TubeGeometry(
      buildDvpCurve(new THREE.Vector3(-3.9, 0.6, -3.9), new THREE.Vector3(3.9, 0.6, -1.3), 2.3),
      48,
      0.06,
      12,
      false
    );
    let dvpGeoB: THREE.BufferGeometry = new THREE.TubeGeometry(
      buildDvpCurve(new THREE.Vector3(-3.9, 0.6, -3.9), new THREE.Vector3(3.9, 0.6, -1.3), 2.75),
      48,
      0.046,
      12,
      false
    );
    const dvpMeshA = new THREE.Mesh(dvpGeoA, dvpBeamMatA);
    const dvpMeshB = new THREE.Mesh(dvpGeoB, dvpBeamMatB);
    scene.add(dvpMeshA, dvpMeshB);

    const dvpCollarGeo = normalizeGeometryBoxUvs(
      new THREE.CylinderGeometry(0.60, 0.65, 0.14, 24),
      0.8
    );
    const dvpBuyerCollar = new THREE.Mesh(dvpCollarGeo, goldPbrMat);
    const dvpSellerCollar = new THREE.Mesh(dvpCollarGeo, goldPbrMat);
    dvpBuyerCollar.userData.isHeroSubject = true;
    dvpSellerCollar.userData.isHeroSubject = true;
    scene.add(dvpBuyerCollar, dvpSellerCollar);
    disposableGeos.push(dvpCollarGeo);

    // 8. Rear Subterranean Zurich Vault Compression Ribs & HSM Cabinets
    // Strictly behind Ziggurat (z <= -6.2) so 5-ray frustum Line-of-Sight is 100% clear (Rule 13)!
    const cutawayRibMat = createVaultSectionCutawayMaterial();
    disposableMats.push(cutawayRibMat);

    for (const zOff of [-6.8, -9.2]) {
      const archGeo = normalizeGeometryBoxUvs(
        new THREE.TorusGeometry(8.8, 0.22, 12, 36, Math.PI),
        0.38
      );
      const archMesh = new THREE.Mesh(archGeo, cutawayRibMat);
      archMesh.position.set(0, 0.0, zOff);
      archMesh.userData.isVaultEnclosure = true;
      scene.add(archMesh);
      disposableGeos.push(archGeo);
    }

    // Rear HSM Monolith Bays (PBR Stack #5: forgedCarbonHsm, 4 textures)
    const hsmGeo = normalizeGeometryBoxUvs(
      new THREE.BoxGeometry(1.25, 3.1, 0.68, 2, 4, 2),
      0.6
    );
    const hsmMat = new THREE.MeshStandardMaterial({
      color: "#6c7a8e",
      map: pbrLib.forgedCarbonHsm.map,
      normalMap: pbrLib.forgedCarbonHsm.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: pbrLib.forgedCarbonHsm.roughnessMap,
      metalnessMap: pbrLib.forgedCarbonHsm.metalnessMap,
      roughness: 0.38,
      metalness: 0.68,
    });
    const hsmInstanced = new THREE.InstancedMesh(hsmGeo, hsmMat, 6);
    hsmInstanced.userData.isVaultEnclosure = true;
    const hsmDummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI + (i - 2.5) * 0.24;
      hsmDummy.position.set(Math.sin(angle) * 9.6, 1.55, Math.cos(angle) * 8.6);
      hsmDummy.lookAt(0, 1.55, 0);
      hsmDummy.updateMatrix();
      hsmInstanced.setMatrixAt(i, hsmDummy.matrix);
    }
    hsmInstanced.instanceMatrix.needsUpdate = true;
    scene.add(hsmInstanced);
    disposableGeos.push(hsmGeo);
    disposableMats.push(hsmMat);

    // 9. Wave 21C Context-Authentic Non-Human Cryptographic Vault Machinery (ZERO PointLights)
    const livingActors = createLivingZkVaultMachinery();
    scene.add(livingActors.group);

    // Scratch objects allocated ONCE outside rAF
    const dummy = new THREE.Object3D();
    const colorScratch = new THREE.Color();
    const hopSegments: { start: THREE.Vector3; end: THREE.Vector3 }[] = [];
    const cachedLeafPosMap = new Map<string, THREE.Vector3>();
    const cachedRootPos = new THREE.Vector3(0, 4.62, 0);
    const upAxis = new THREE.Vector3(0, 1, 0);
    const hopDir = new THREE.Vector3();
    const hopMid = new THREE.Vector3();
    const heroAnchor = new THREE.Vector3(0, 2.35, 0);
    const losRight = new THREE.Vector3();
    const losUp = new THREE.Vector3();
    const losTarget = new THREE.Vector3();
    const losDir = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let activeLeafAzimuth = 0.68;
    let lastDvpKey = "";
    let lastShadowKey = "";

    const invalidateShadowsDirty = (nextKey: string) => {
      if (nextKey !== lastShadowKey) {
        lastShadowKey = nextKey;
        renderer.shadowMap.needsUpdate = true;
      }
    };

    const syncScene = () => {
      const st = latestPropsRef.current;
      const positions = computeZigguratPositions(st.tree);
      const maxBal = Math.max(
        1,
        ...st.tree.accounts.map((a) => Math.abs(a.balanceCents))
      );

      // Lighting & PMREM dirty-checked transition
      pmremRig.applyMode(
        st.lightingMode,
        scene,
        renderer,
        keyLight,
        rimLight,
        hemiLight
      );
      const daylightVal = st.lightingMode === "daylight" ? 1.0 : 0.0;
      const cutawayVal = st.cameraMode === "CUTAWAY" ? 1.0 : 0.0;
      const breachVal = st.isBreach ? 1.0 : 0.0;
      const sha256Val = st.r1csHashFamily === "Sha256" ? 1.0 : 0.0;
      const dvpRollbackVal = st.dvpResult.isAtomicSuccess ? 0.0 : 1.0;

      zigguratMat.uniforms.uDaylightFactor.value = daylightVal;
      zigguratMat.uniforms.uCutawayEnabled.value = cutawayVal;
      zigguratMat.uniforms.uPulseSpeed.value = st.isBreach ? 5.2 : 2.3;

      grothRingMat.uniforms.uDaylightFactor.value = daylightVal;
      grothRingMat.uniforms.uBreachState.value = breachVal;
      grothRingMat.uniforms.uCircuitSha256.value = sha256Val;

      floorMat.uniforms.uDaylightFactor.value = daylightVal;
      floorMat.uniforms.uBreachState.value = breachVal;

      cutawayRibMat.uniforms.uCutEnabled.value = cutawayVal;
      cutawayRibMat.uniforms.uDaylightFactor.value = daylightVal;
      cutawayRibMat.uniforms.uBreachState.value = breachVal;

      dvpBeamMatA.uniforms.uRollbackState.value = dvpRollbackVal;
      dvpBeamMatB.uniforms.uRollbackState.value = dvpRollbackVal;

      conduitMat.color.set(st.lightingMode === "daylight" ? "#64748b" : "#475569");
      collarMat.color.set(st.isBreach ? "#ef4444" : "#34d399");
      livingActors.setLightingMode(st.lightingMode);

      // Update 16 Institutional Pedestals + Contact Collars
      cachedLeafPosMap.clear();
      const leaves = st.tree.levels[0];
      for (let i = 0; i < 16; i++) {
        const leaf = leaves[i];
        const entry = leaf ? positions.get(leaf.id) : undefined;
        const px = entry ? entry.pos.x : 0;
        const pz = entry ? entry.pos.z : 0;
        if (leaf && entry) {
          cachedLeafPosMap.set(leaf.id, entry.pos);
        }

        dummy.position.set(px, 0.27, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pedestalInstanced.setMatrixAt(i, dummy.matrix);

        const onPath = leaf ? st.pathNodeSet.has(leaf.id) : false;
        const isComp =
          leaf ? leaf.isTampered || st.compromisedSet.has(leaf.id) : false;
        if (st.isBreach && (isComp || onPath)) {
          colorScratch.set("#fca5a5");
        } else if (onPath) {
          colorScratch.set("#6ee7b7");
        } else if (leaf && st.siblingNodeSet.has(leaf.id)) {
          colorScratch.set("#fcd34d");
        } else {
          colorScratch.set(st.lightingMode === "daylight" ? "#cbd5e1" : "#dce3ec");
        }
        pedestalInstanced.setColorAt(i, colorScratch);

        dummy.position.set(px, 0.015, pz);
        dummy.scale.setScalar(onPath ? 1.18 : 1.0);
        dummy.updateMatrix();
        collarInstanced.setMatrixAt(i, dummy.matrix);

        leafPickers[i].position.set(px, 0.72, pz);
      }
      pedestalInstanced.instanceMatrix.needsUpdate = true;
      if (pedestalInstanced.instanceColor) {
        pedestalInstanced.instanceColor.needsUpdate = true;
      }
      collarInstanced.instanceMatrix.needsUpdate = true;

      const selectedLeafPos = positions.get(`L0-${st.proof.leafIndex}`)?.pos;
      if (selectedLeafPos) {
        activeLeafAzimuth = Math.atan2(selectedLeafPos.x, selectedLeafPos.z);
      }

      // Update all 31 Ziggurat crystals in the merged BufferGeometry
      const flatNodes: MerkleSumNode[] = [];
      for (const lvlNodes of st.tree.levels) {
        for (const n of lvlNodes) {
          flatNodes.push(n);
        }
      }
      const rootNodeId = `L${st.tree.depth}-0`;
      const rootEntry = positions.get(rootNodeId);
      const rootPos = rootEntry ? rootEntry.pos : new THREE.Vector3(0, 4.62, 0);
      cachedRootPos.copy(rootPos);

      grothRing1.position.copy(rootPos);
      grothRing2.position.copy(rootPos);
      rootBezelMesh.position.copy(rootPos);

      for (let c = 0; c < crystalCount; c++) {
        const node = flatNodes[c];
        const vOffset = c * vertsPerCrystal;
        if (!node) continue;
        const p = positions.get(node.id)?.pos ?? rootPos;
        const isRoot = node.id === rootNodeId;
        const isOnPath = st.pathNodeSet.has(node.id);
        const isSibling = st.siblingNodeSet.has(node.id);
        const isComp = node.isTampered || st.compromisedSet.has(node.id);

        let roleCode = 0.0;
        if (st.isBreach && (isComp || isOnPath || isRoot)) {
          roleCode = 3.0;
        } else if (isOnPath || isRoot) {
          roleCode = 1.0;
        } else if (isSibling) {
          roleCode = 2.0;
        }

        const lvlNorm = node.level / Math.max(1, st.tree.depth);
        const sx = isRoot ? 0.68 : node.level === 0 ? 0.36 : 0.34 + node.level * 0.06;
        const sy = isRoot
          ? 0.92
          : node.level === 0
          ? 0.32 + 0.34 * (Math.abs(node.sumCents) / maxBal)
          : 0.42 + node.level * 0.08;
        const cy = node.level === 0 ? 0.56 + sy * 0.72 : p.y;

        for (let v = 0; v < vertsPerCrystal; v++) {
          const bi = v * 3;
          const mi = (vOffset + v) * 3;
          mergedPositions[mi] = p.x + baseUnitPositions[bi] * sx;
          mergedPositions[mi + 1] = cy + baseUnitPositions[bi + 1] * sy;
          mergedPositions[mi + 2] = p.z + baseUnitPositions[bi + 2] * sx;

          mergedRoles[mi] = roleCode;
          mergedRoles[mi + 1] = lvlNorm;
          mergedRoles[mi + 2] = isRoot ? 1.0 : 0.0;
        }
      }
      zigguratPosAttr.needsUpdate = true;
      zigguratRoleAttr.needsUpdate = true;
      zigguratGeo.computeBoundingSphere();

      // Update 30 LineSegments Hash Conduits + 4 Active Hop Tubes
      let lineIdx = 0;
      hopSegments.length = 0;
      for (let lvl = 1; lvl < st.tree.levels.length; lvl++) {
        const lvlNodes = st.tree.levels[lvl];
        lvlNodes.forEach((parent, idx) => {
          const pPos = positions.get(parent.id)?.pos ?? rootPos;
          const leftId = `L${lvl - 1}-${idx * 2}`;
          const rightId = `L${lvl - 1}-${idx * 2 + 1}`;
          for (const childId of [leftId, rightId]) {
            const cPos = positions.get(childId)?.pos ?? rootPos;
            if (lineIdx < 30) {
              const base = lineIdx * 6;
              conduitPositions[base] = cPos.x;
              conduitPositions[base + 1] = cPos.y;
              conduitPositions[base + 2] = cPos.z;
              conduitPositions[base + 3] = pPos.x;
              conduitPositions[base + 4] = pPos.y;
              conduitPositions[base + 5] = pPos.z;
              lineIdx += 1;
            }
            if (st.pathNodeSet.has(parent.id) && st.pathNodeSet.has(childId)) {
              hopSegments.push({ start: cPos.clone(), end: pPos.clone() });
            }
          }
        });
      }
      conduitPosAttr.needsUpdate = true;

      activeHopMat.color.set(st.isBreach ? "#ef4444" : "#10b981");
      activeHopMat.emissive.set(st.isBreach ? "#dc2626" : "#059669");
      pulseMat.color.set(st.isBreach ? "#fb7185" : "#34d399");
      pulseMat.emissive.set(st.isBreach ? "#e11d48" : "#10b981");

      for (let h = 0; h < hopMeshes.length; h++) {
        const mesh = hopMeshes[h];
        const seg = hopSegments[h];
        if (!seg) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        hopDir.subVectors(seg.end, seg.start);
        const len = hopDir.length();
        hopMid.addVectors(seg.start, seg.end).multiplyScalar(0.5);
        mesh.position.copy(hopMid);
        mesh.scale.set(1, Math.max(0.05, len), 1);
        mesh.quaternion.setFromUnitVectors(upAxis, hopDir.normalize());
      }

      // Update ISO 20022 pacs.008 DvP Escrow Beam endpoints (selected pedestal <-> counterparty)
      const buyerLeafIdx = Math.max(
        0,
        st.tree.accounts.findIndex((a) => a.userId === st.selectedUserId)
      );
      const sellerLeafIdx = buyerLeafIdx === 7 ? 0 : 7; // ZUR-SNB-008 SIX Digital Exchange
      const bPos = positions.get(`L0-${buyerLeafIdx}`)?.pos ?? new THREE.Vector3(-3.9, 0.86, -3.9);
      const sPos = positions.get(`L0-${sellerLeafIdx}`)?.pos ?? new THREE.Vector3(3.9, 0.86, -1.3);

      dvpBuyerCollar.position.set(bPos.x, 0.56, bPos.z);
      dvpSellerCollar.position.set(sPos.x, 0.56, sPos.z);

      const dvpKey = `${buyerLeafIdx}-${sellerLeafIdx}`;
      if (dvpKey !== lastDvpKey) {
        lastDvpKey = dvpKey;
        const startAnchor = new THREE.Vector3(bPos.x, 0.62, bPos.z);
        const endAnchor = new THREE.Vector3(sPos.x, 0.62, sPos.z);
        const nextGeoA = new THREE.TubeGeometry(
          buildDvpCurve(startAnchor, endAnchor, 2.15),
          48,
          0.06,
          12,
          false
        );
        const nextGeoB = new THREE.TubeGeometry(
          buildDvpCurve(startAnchor, endAnchor, 2.62),
          48,
          0.046,
          12,
          false
        );
        dvpMeshA.geometry = nextGeoA;
        dvpMeshB.geometry = nextGeoB;
        dvpGeoA.dispose();
        dvpGeoB.dispose();
        dvpGeoA = nextGeoA;
        dvpGeoB = nextGeoB;
      }

      invalidateShadowsDirty(
        `${st.lightingMode}|${st.cameraMode}|${st.isBreach ? 1 : 0}|${st.proof.leafIndex}`
      );
    };

    // Dirty-guarded resize (Rule 10 / #549)
    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;

    const resizeStage = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width || container.clientWidth || 960));
      const h = Math.max(240, Math.floor(rect.height || container.clientHeight || 600));
      const dpr = Math.min(window.devicePixelRatio || 1, tierProfile.maxDpr);
      if (w === lastW && h === lastH && Math.abs(dpr - lastDpr) < 1e-4) {
        return;
      }
      lastW = w;
      lastH = h;
      lastDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    };

    resizeStage();
    syncScene();

    // Pointer Orbit + Raycast Picking + Modifier-Only Wheel Zoom (Rule 12: bareWheelPrevented = 0!)
    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let userYaw = 0;
    let userPitch = 0;
    let zoomFactor = 1.0;
    let lastHoveredIdx: number | null = null;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const pickLeafIndex = (clientX: number, clientY: number): number | null => {
      updatePointerNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const instHits = raycaster.intersectObject(pedestalInstanced, false);
      if (instHits.length > 0 && typeof instHits[0].instanceId === "number") {
        return instHits[0].instanceId;
      }
      const proxyHits = raycaster.intersectObjects(leafPickers, false);
      if (proxyHits.length > 0 && typeof proxyHits[0].object.userData.leafIdx === "number") {
        return proxyHits[0].object.userData.leafIdx as number;
      }
      return null;
    };

    const cancelTourInternal = () => {
      if (!tourStateRef.current.active) return;
      tourStateRef.current = cancelZkGuidedTour(tourStateRef.current);
      setTourActive(false);
    };

    let dragOriginX = 0;
    let dragOriginY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      downX = ev.clientX;
      downY = ev.clientY;
      dragOriginX = ev.clientX;
      dragOriginY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isDragging) {
        const dx = ev.clientX - downX;
        const dy = ev.clientY - downY;
        const totalDrag = Math.hypot(ev.clientX - dragOriginX, ev.clientY - dragOriginY);
        if (totalDrag > 3 && tourStateRef.current.active) {
          cancelTourInternal();
        }
        userYaw -= dx * 0.0068;
        userPitch = Math.max(-0.42, Math.min(0.42, userPitch + dy * 0.005));
        downX = ev.clientX;
        downY = ev.clientY;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (
        ev.clientX < rect.left ||
        ev.clientX > rect.right ||
        ev.clientY < rect.top ||
        ev.clientY > rect.bottom
      ) {
        if (lastHoveredIdx !== null) {
          lastHoveredIdx = null;
          setHoveredLeafIdx(null);
        }
        return;
      }
      const hitIdx = pickLeafIndex(ev.clientX, ev.clientY);
      canvas.style.cursor = hitIdx !== null ? "pointer" : "grab";
      if (hitIdx !== lastHoveredIdx) {
        lastHoveredIdx = hitIdx;
        setHoveredLeafIdx(hitIdx);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!isDragging) return;
      const dist = Math.hypot(ev.clientX - dragOriginX, ev.clientY - dragOriginY);
      isDragging = false;
      if (dist < 6) {
        const hitIdx = pickLeafIndex(ev.clientX, ev.clientY);
        if (hitIdx !== null) {
          const acct = latestPropsRef.current.tree.accounts[hitIdx];
          if (acct) {
            audioFoleyRef.current?.playMerkleTick(hitIdx);
            latestPropsRef.current.onSelectUser(acct.userId);
          }
        }
      }
    };

    const onWheel = (ev: WheelEvent) => {
      // Rule 12 CRITICAL: NEVER call preventDefault on bare wheel events!
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) {
        return;
      }
      ev.preventDefault();
      if (tourStateRef.current.active) {
        cancelTourInternal();
      }
      const step = ev.deltaY > 0 ? 0.08 : -0.08;
      zoomFactor = Math.max(0.62, Math.min(1.48, zoomFactor + step));
      setZoomPct(Math.round((1 / zoomFactor) * 100));
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => resizeStage());
    resizeObserver.observe(container);

    // Non-blocking WebGL2 fenceSync polling + ClientPerfTelemetryGuard (skipFirstN = 5)
    let pendingFence: WebGLSync | null = null;
    let pendingFenceIssuedMs = 0;
    let rafId = 0;
    let paceTimerId: number | null = null;
    let lastTickMs = 0;
    let lastRenderSubmitMs = 0;
    let simElapsed = 0;
    let renderedFrames = 0;
    let isTabVisible = typeof document !== "undefined" ? !document.hidden : true;
    let isInViewport = true;
    let disposed = false;

    const targetLook = new THREE.Vector3(0, 2.35, 0);
    const desiredLook = new THREE.Vector3(0, 2.35, 0);
    const desiredCamPos = new THREE.Vector3();

    const pollGpuFenceReady = (nowMs: number): boolean => {
      if (!gl2 || !pendingFence) return true;
      const status = gl2.clientWaitSync(pendingFence, 0, 0);
      if (
        status === gl2.ALREADY_SIGNALED ||
        status === gl2.CONDITION_SATISFIED ||
        status === gl2.WAIT_FAILED ||
        nowMs - pendingFenceIssuedMs > 380
      ) {
        gl2.deleteSync(pendingFence);
        pendingFence = null;
        return true;
      }
      return false;
    };

    const publishTelemetryIfReady = () => {
      const snap = perfGuard.getSnapshot();
      // Publish window.__TVT_STAGE_METRICS__ only after sampleCount >= 1 (or upon disposal)
      if (snap.sampleCount < 1 && !disposed) return;
      const los = evaluateHeroFrustumLineOfSight(
        camera,
        scene,
        heroAnchor,
        2.6,
        raycaster,
        losRight,
        losUp,
        losTarget,
        losDir
      );
      collectAndPublishStageMetrics(
        scene,
        renderer,
        tierProfile.tier,
        perfGuard.toStageMetricsPatch(),
        los
      );
    };

    const renderSingleStep = (nowMs: number) => {
      const rawDt = lastTickMs > 0 ? Math.max(0, (nowMs - lastTickMs) / 1000) : 0.016;
      const dt = lastTickMs > 0 ? clampFrameDelta(nowMs, lastTickMs, 0.05) : 0.016;
      lastTickMs = nowMs;
      lastRenderSubmitMs = nowMs;
      simElapsed += dt;

      const st = latestPropsRef.current;

      // Wave 19G: 4-Stop Guided Cinematic Camera Tour (zero-allocation C2 smoothstep)
      if (tourStateRef.current.active) {
        const tourStep = advanceZkGuidedTour(tourStateRef.current, rawDt, st.isPaused);
        tourStateRef.current = tourStep.state;
        if (tourStep.stopChanged) {
          setTourStopIndex(tourStep.activeStop.index);
          audioFoleyRef.current?.playTourStopCue(tourStep.activeStop.index);
          if (directorStateRef.current.autoCycle && !st.isBreach) {
            const synced = selectZkActivityPhase(
              directorStateRef.current,
              tourStep.activeStop.recommendedPhase,
              false
            );
            directorStateRef.current = synced;
            setActivePhase(synced.activePhase);
          }
        }
        evaluateZkGuidedTourPose(tourStep.state, desiredCamPos, desiredLook);
        camera.position.copy(desiredCamPos);
        targetLook.copy(desiredLook);
        camera.lookAt(targetLook);
      } else {
        const preset = CAMERA_PRESETS[st.cameraMode];
        const baseAngle =
          st.cameraMode === "PROOF_PATH"
            ? activeLeafAzimuth + preset.yawBias
            : preset.yawBias + Math.sin(simElapsed * 0.2) * 0.16;
        const yaw = baseAngle + userYaw;
        const effRadius = preset.radius * zoomFactor;
        const effY = Math.max(1.8, (preset.y + userPitch * 5.2) * (0.85 + 0.15 * zoomFactor));

        desiredCamPos.set(Math.sin(yaw) * effRadius, effY, Math.cos(yaw) * effRadius);
        desiredLook.set(0, preset.lookY, 0);

        const camAlpha = renderedFrames === 0 ? 1.0 : Math.max(0.08, expDampAlpha(6.5, dt));
        camera.position.lerp(desiredCamPos, camAlpha);
        targetLook.lerp(desiredLook, camAlpha);
        camera.lookAt(targetLook);
      }

      // Measure ONLY actual CPU scene + WebGL render work (Rule 3 + Rule 14)
      perfGuard.beginFrame();

      zigguratMat.uniforms.uTime.value = simElapsed;
      grothRingMat.uniforms.uTime.value = simElapsed;
      floorMat.uniforms.uTime.value = simElapsed;
      dvpBeamMatA.uniforms.uTime.value = simElapsed;
      dvpBeamMatB.uniforms.uTime.value = simElapsed;

      const ringSpeed = st.isBreach ? -1.45 : 0.58;
      grothRing1.rotation.y = simElapsed * ringSpeed;
      grothRing1.rotation.x = Math.sin(simElapsed * 0.42) * 0.34;
      grothRing2.rotation.z = -simElapsed * ringSpeed * 0.75;
      grothRing2.rotation.y = simElapsed * 0.26;

      if (hopSegments.length > 0) {
        const orbSpeed = st.isBreach ? 0.95 : 0.48;
        for (const item of pulseOrbs) {
          item.orb.visible = true;
          const prog = (((simElapsed * orbSpeed + item.phase) % 1) + 1) % 1;
          const scaled = prog * hopSegments.length;
          const segIdx = Math.min(hopSegments.length - 1, Math.floor(scaled));
          const localT = scaled - segIdx;
          item.orb.position.lerpVectors(
            hopSegments[segIdx].start,
            hopSegments[segIdx].end,
            localT
          );
        }
      } else {
        for (const item of pulseOrbs) {
          item.orb.visible = false;
        }
      }

      // Advance Wave 21C Activity Director & animate Groth16 Optical Verifier Arm / Prover Drones / Capsule / Crown
      const prevDirState = directorStateRef.current;
      const nextDirState = advanceZkActivityDirector(prevDirState, dt, st.isPaused);
      directorStateRef.current = nextDirState;
      if (nextDirState.activePhase !== prevDirState.activePhase) {
        setActivePhase(nextDirState.activePhase);
        audioFoleyRef.current?.onPhaseTransition(nextDirState.activePhase, st.isBreach);
      }
      const choreoFrame = computeZkChoreographyFrame(nextDirState, st.isBreach);
      const activeLeafId = `L0-${st.proof.leafIndex}`;
      let tamperLeafId = "L0-14";
      for (const cid of st.compromisedSet) {
        if (cid.startsWith("L0-")) {
          tamperLeafId = cid;
          break;
        }
      }
      livingActors.update(
        simElapsed,
        dt,
        choreoFrame,
        cachedLeafPosMap,
        cachedRootPos,
        activeLeafId,
        tamperLeafId
      );

      renderer.render(scene, camera);
      perfGuard.endFrame();

      if (gl2 && pendingFence === null) {
        pendingFence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        pendingFenceIssuedMs = nowMs;
      }

      renderedFrames += 1;
      const snap = perfGuard.getSnapshot();
      if (snap.sampleCount === 1 || snap.sampleCount === 3 || renderedFrames % 12 === 0) {
        publishTelemetryIfReady();
      }
    };

    let isBgExternalPaused = false;
    const shouldAnimate = () =>
      !disposed &&
      isTabVisible &&
      isInViewport &&
      !isBgExternalPaused &&
      !latestPropsRef.current.isPaused;

    const scheduleNext = () => {
      if (!shouldAnimate() || rafId !== 0 || paceTimerId !== null) return;
      if (tierProfile.tier === "balanced-swiftshader" && renderedFrames >= 6) {
        // Rule 9 + Rule 11: yield cleanly via setTimeout between paced SwiftShader frames
        // so Chromium's compositor always has idle slices for instant <2s screenshots!
        paceTimerId = window.setTimeout(() => {
          paceTimerId = null;
          if (shouldAnimate() && rafId === 0) {
            rafId = requestAnimationFrame(tick);
          }
        }, tierProfile.minFrameIntervalMs);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      if (!shouldAnimate()) return;

      // During first 6 warmup frames on SwiftShader, pace gently at 55ms so sampleCount >= 1
      // completes within ~350ms, then switch to 130ms idle-yielding cadence.
      const minGap =
        tierProfile.tier === "balanced-swiftshader"
          ? renderedFrames < 6
            ? 55
            : 0
          : 0;
      if (minGap > 0 && nowMs - lastRenderSubmitMs < minGap) {
        scheduleNext();
        return;
      }

      if (!pollGpuFenceReady(nowMs) && tierProfile.tier === "balanced-swiftshader") {
        scheduleNext();
        return;
      }

      renderSingleStep(nowMs);
      scheduleNext();
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (paceTimerId !== null) {
        clearTimeout(paceTimerId);
        paceTimerId = null;
      }
      lastTickMs = 0;
    };

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      audioFoleyRef.current?.setSilenceReason("hidden", document.hidden);
      if (isTabVisible) {
        scheduleNext();
      } else {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onExternalBgPause = (ev: Event) => {
      const detail = (ev as CustomEvent<{ paused?: boolean }>).detail;
      isBgExternalPaused = Boolean(detail?.paused);
      audioFoleyRef.current?.setSilenceReason("bg_pause", isBgExternalPaused);
      if (isBgExternalPaused) {
        stopLoop();
      } else {
        scheduleNext();
      }
    };
    window.addEventListener("tvt:pause-bg-webgl", onExternalBgPause);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some(
                (e) => e.isIntersecting && e.intersectionRatio >= 0.05
              );
              if (isInViewport) {
                scheduleNext();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    stageRef.current = {
      syncScene: () => {
        syncScene();
        if (!shouldAnimate()) {
          renderer.render(scene, camera);
        }
        publishTelemetryIfReady();
      },
      setPaused: (paused: boolean) => {
        perfGuard.setPaused(paused);
        audioFoleyRef.current?.setSilenceReason("scene_pause", paused);
        if (paused) {
          stopLoop();
          renderer.render(scene, camera);
        } else {
          scheduleNext();
        }
        publishTelemetryIfReady();
      },
      adjustZoom: (delta: number) => {
        cancelTourInternal();
        zoomFactor = Math.max(0.62, Math.min(1.48, zoomFactor + delta));
        const pct = Math.round((1 / zoomFactor) * 100);
        if (!shouldAnimate()) {
          renderSingleStep(performance.now());
        }
        return pct;
      },
      resetOrbit: () => {
        cancelTourInternal();
        userYaw = 0;
        userPitch = 0;
        zoomFactor = 1.0;
        if (!shouldAnimate()) {
          renderSingleStep(performance.now());
        }
        return 100;
      },
      renderImmediate: () => {
        const stNow = latestPropsRef.current;
        const choreoFrame = computeZkChoreographyFrame(
          directorStateRef.current,
          stNow.isBreach
        );
        const activeLeafId = `L0-${stNow.proof.leafIndex}`;
        let tamperLeafId = "L0-14";
        for (const cid of stNow.compromisedSet) {
          if (cid.startsWith("L0-")) {
            tamperLeafId = cid;
            break;
          }
        }
        livingActors.update(
          simElapsed,
          0.016,
          choreoFrame,
          cachedLeafPosMap,
          cachedRootPos,
          activeLeafId,
          tamperLeafId
        );
        renderer.render(scene, camera);
      },
      toggleGuidedTour: () => {
        if (tourStateRef.current.active) {
          cancelTourInternal();
          return false;
        }
        const nextTour = startZkGuidedTour(camera.position, targetLook, 0);
        tourStateRef.current = nextTour;
        setTourActive(true);
        setTourStopIndex(0);
        const stop0 = getZkGuidedTourStop(0);
        audioFoleyRef.current?.playTourStopCue(0);
        if (directorStateRef.current.autoCycle && !latestPropsRef.current.isBreach) {
          const synced = selectZkActivityPhase(
            directorStateRef.current,
            stop0.recommendedPhase,
            false
          );
          directorStateRef.current = synced;
          setActivePhase(synced.activePhase);
        }
        if (!shouldAnimate()) {
          evaluateZkGuidedTourPose(nextTour, desiredCamPos, desiredLook);
          camera.position.copy(desiredCamPos);
          targetLook.copy(desiredLook);
          camera.lookAt(targetLook);
          renderer.render(scene, camera);
        }
        return true;
      },
      jumpToTourStop: (stopIdx: 0 | 1 | 2 | 3) => {
        const nextTour = jumpToZkGuidedTourStop(
          tourStateRef.current,
          camera.position,
          targetLook,
          stopIdx
        );
        tourStateRef.current = nextTour;
        setTourActive(true);
        setTourStopIndex(stopIdx);
        const stop = getZkGuidedTourStop(stopIdx);
        audioFoleyRef.current?.playTourStopCue(stopIdx);
        if (directorStateRef.current.autoCycle && !latestPropsRef.current.isBreach) {
          const synced = selectZkActivityPhase(
            directorStateRef.current,
            stop.recommendedPhase,
            false
          );
          directorStateRef.current = synced;
          setActivePhase(synced.activePhase);
        }
        if (!shouldAnimate()) {
          evaluateZkGuidedTourPose(nextTour, desiredCamPos, desiredLook);
          camera.position.copy(desiredCamPos);
          targetLook.copy(desiredLook);
          camera.lookAt(targetLook);
          renderer.render(scene, camera);
        }
      },
      cancelGuidedTour: () => {
        cancelTourInternal();
      },
    };

    // Render crisp initial frame and start loop
    renderSingleStep(performance.now());
    if (latestPropsRef.current.isPaused) {
      perfGuard.setPaused(true);
    } else {
      scheduleNext();
    }

    return () => {
      disposed = true;
      stageRef.current = null;
      stopLoop();
      if (gl2 && pendingFence) {
        gl2.deleteSync(pendingFence);
        pendingFence = null;
      }
      perfGuard.dispose();
      publishTelemetryIfReady();

      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("tvt:pause-bg-webgl", onExternalBgPause);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      livingActors.dispose();
      dvpGeoA.dispose();
      dvpGeoB.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      pbrLib.disposeAll();
      pmremRig.dispose();
      renderer.dispose();
    };
  }, [webglOk]);

  // Dispose procedural Web Audio foley cleanly on component unmount
  useEffect(() => {
    return () => {
      audioFoleyRef.current?.dispose();
    };
  }, []);

  // Immediately silence Web Audio foley whenever Docs Drawer opens
  useEffect(() => {
    audioFoleyRef.current?.setSilenceReason("docs", Boolean(docsOpen));
  }, [docsOpen]);

  // Trigger restrained alert cue if live cryptographic fraud breach activates while sound is ON
  const prevBreachRef = useRef<boolean>(isBreach);
  useEffect(() => {
    if (isBreach && !prevBreachRef.current) {
      audioFoleyRef.current?.playTamperAlert();
    } else if (!isBreach && prevBreachRef.current) {
      audioFoleyRef.current?.playSolvencyVerifiedChord();
    }
    prevBreachRef.current = isBreach;
  }, [isBreach]);

  // Sync declarative React state changes into the persistent WebGL2 scene (0 canvas unmounts!)
  useEffect(() => {
    stageRef.current?.syncScene();
  }, [
    tree,
    proof,
    verification,
    selectedUserId,
    cameraMode,
    lightingMode,
    r1csHashFamily,
    dvpResult,
    compromisedNodeIds,
  ]);

  useEffect(() => {
    stageRef.current?.setPaused(isPaused);
  }, [isPaused]);

  useEffect(() => {
    if (cameraResetSeq > 0 && stageRef.current) {
      setZoomPct(stageRef.current.resetOrbit());
    }
  }, [cameraResetSeq]);

  const handleZoomStep = (delta: number) => {
    if (stageRef.current) {
      setZoomPct(stageRef.current.adjustZoom(delta));
    }
  };

  const handleToggleSound = () => {
    const foley = audioFoleyRef.current;
    if (!foley) return;
    const nextOn = foley.toggle();
    setSoundEnabled(nextOn);
  };

  const handleToggleTour = () => {
    stageRef.current?.toggleGuidedTour();
  };

  const handleJumpTourStop = (stopIdx: 0 | 1 | 2 | 3) => {
    stageRef.current?.jumpToTourStop(stopIdx);
  };

  const handleCameraModeSelect = (mode: VaultCameraMode) => {
    stageRef.current?.cancelGuidedTour();
    onCameraModeChange(mode);
  };

  const handleSelectActivityPhase = (phaseId: ZkActivityPhaseId) => {
    const next = selectZkActivityPhase(directorStateRef.current, phaseId, true);
    directorStateRef.current = next;
    setActivePhase(next.activePhase);
    setAutoCycle(next.autoCycle);
    audioFoleyRef.current?.onPhaseTransition(next.activePhase, isBreach);
    stageRef.current?.renderImmediate();
  };

  const handleToggleAutoCycle = () => {
    const next = toggleZkActivityAutoCycle(directorStateRef.current);
    directorStateRef.current = next;
    setAutoCycle(next.autoCycle);
  };

  const activeTourStop = getZkGuidedTourStop(tourStopIndex);

  const effectiveDisplayPhase: ZkActivityPhaseId = isBreach ? "tamper_trap" : activePhase;
  const activePhaseMeta = getZkActivityPhaseMeta(effectiveDisplayPhase);

  const renderPhaseIcon = (phaseId: ZkActivityPhaseId) => {
    switch (phaseId) {
      case "witness_seal":
        return (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <circle cx="6" cy="6" r="4.2" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="6" cy="6" r="1.5" fill="currentColor" />
          </svg>
        );
      case "snark_prove":
        return (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M6 1.2L10.4 6L6 10.8L1.6 6L6 1.2Z" stroke="currentColor" strokeWidth="1.4" />
            <path d="M6 3.5V8.5" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        );
      case "tamper_trap":
        return (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M6 1.5L10.8 9.8H1.2L6 1.5Z" stroke="currentColor" strokeWidth="1.35" />
            <path d="M6 4.7V7.2" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        );
      case "solvency_ok":
        return (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2 8.8L3.3 3.6L6 6.1L8.7 3.6L10 8.8H2Z" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        );
    }
  };

  const modeLabels: Record<VaultCameraMode, string> =
    locale === "vi"
      ? {
          SOLVENCY: "KIM TỰ THÁP",
          PROOF_PATH: "ĐƯỜNG DẪN O(LOG N)",
          DVP_ESCROW: "TIA DVP PACS.008",
          CUTAWAY: "MẶT CẮT R1CS CUTAWAY",
        }
      : {
          SOLVENCY: "SOLVENCY PYRAMID",
          PROOF_PATH: "PROOF PATH",
          DVP_ESCROW: "DVP ESCROW",
          CUTAWAY: "R1CS CUTAWAY",
        };

  return (
    <div className={`vault-viewport-wrap ${lightingMode === "daylight" ? "is-daylight" : "is-obsidian"}`}>
      {webglOk ? (
        <div
          ref={hostRef}
          className="vault-canvas-host"
          data-testid="zk-vault-canvas-host"
          aria-label="Interactive 3D Subterranean Zurich Cryptographic Bullion Vault"
        />
      ) : (
        <div className="vault-fallback-banner mono">
          WEBGL2 UNAVAILABLE // DETERMINISTIC SHA-256 MERKLE-SUM VERIFIER ACTIVE
        </div>
      )}

      {/* Top HUD Bar: Crisp Semi-Opaque Architectural Pills (Rule 11: pure matte HUD) */}
      <div className="vault-overlay-top">
        <div className="vault-hud-box vault-hud-info">
          <div className="vault-hud-kicker-row">
            <span className="card-kicker">{t.vaultKicker}</span>
            <span className="hud-mode-pill mono" data-testid="hud-active-mode-pill">
              {lightingMode === "obsidian"
                ? locale === "vi"
                  ? "OBSIDIAN HẦM NGẦM"
                  : "OBSIDIAN VAULT"
                : locale === "vi"
                ? "ÁNH SÁNG SWISS"
                : "SWISS DAYLIGHT"}{" "}
              · {modeLabels[cameraMode]} · {r1csHashFamily === "Poseidon2" ? "POSEIDON2 240G" : "SHA-256 27,280G"}
            </span>
          </div>
          <div className="mono vault-hud-path-line">
            {t.vaultActivePath}: <strong>{selectedUserId}</strong> &rarr; ROOT ({tree.depth}{" "}
            {t.hopsUnit}) · {dvpResult.status}
          </div>
          <div className="mono vault-hud-hint">
            {hoveredCard
              ? `${t.vaultInspectPrefix} L0-${hoveredCard.leafIdx} ${hoveredCard.userId} · ${hoveredCard.institutionName} · ${hoveredCard.balanceLabel} · ${hoveredCard.roleLabel} (${hoveredCard.hashShort})`
              : t.vaultHint}
          </div>
        </div>

        <div className="vault-hud-box vault-hud-cam">
          <div className="btn-row">
            <span
              className={`fps-telemetry-pill mono ${isPaused ? "paused" : ""}`}
              data-testid="hud-fps-pill"
            >
              <span className="fps-dot" aria-hidden="true" />
              <span ref={fpsPillRef}>WARMUP | SW</span>
            </span>

            <button
              type="button"
              className={`btn btn-sm ${lightingMode === "daylight" ? "active" : ""}`}
              onClick={onToggleLightingMode}
              data-testid="toggle-light-mode-btn"
            >
              {lightingMode === "obsidian"
                ? locale === "vi"
                  ? "LIGHT MODE (BAN NGÀY)"
                  : "LIGHT MODE"
                : locale === "vi"
                ? "LIGHT MODE: BẬT"
                : "LIGHT MODE: ON"}
            </button>

            <button
              type="button"
              className={`btn btn-sm vault-pill-btn tour-pill-btn ${tourActive ? "active" : ""}`}
              aria-pressed={tourActive}
              onClick={handleToggleTour}
              data-testid="toggle-guided-tour-btn"
              title={
                locale === "vi"
                  ? "Chuyến tham quan camera 4 điểm dừng (tự dừng khi kéo/cuộn)"
                  : "4-Stop Guided Cinematic Camera Tour (cancels on drag/wheel)"
              }
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.25" />
                <path
                  d="M4.6 4.4L8.4 6L4.6 7.6V4.4Z"
                  fill="currentColor"
                />
              </svg>
              <span>
                {tourActive
                  ? locale === "vi"
                    ? `Tham Quan ${tourStopIndex + 1}/4`
                    : `Tour ${tourStopIndex + 1}/4`
                  : locale === "vi"
                  ? "Tham Quan"
                  : "Tour"}
              </span>
            </button>

            <button
              type="button"
              className={`btn btn-sm vault-pill-btn sound-pill-btn ${soundEnabled ? "active" : ""}`}
              aria-pressed={soundEnabled}
              onClick={handleToggleSound}
              data-testid="toggle-audio-foley-btn"
              title={
                locale === "vi"
                  ? "Âm thanh Web Audio tổng hợp hầm mật mã ZK (tắt mặc định)"
                  : "Procedural Web Audio ZK Vault Foley (muted by default)"
              }
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path
                  d="M2 4.5H4.2L6.8 2.4V9.6L4.2 7.5H2V4.5Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {soundEnabled ? (
                  <path
                    d="M8.4 4.1C9.1 4.8 9.1 7.2 8.4 7.9M9.8 2.8C11.1 4.2 11.1 7.8 9.8 9.2"
                    stroke="currentColor"
                    strokeWidth="1.15"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M8.3 4.3L10.7 7.7M10.7 4.3L8.3 7.7"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>
                {soundEnabled
                  ? locale === "vi"
                    ? "Âm Thanh: BẬT"
                    : "Sound: ON"
                  : locale === "vi"
                  ? "Âm Thanh: TẮT"
                  : "Sound: OFF"}
              </span>
            </button>

            {(["SOLVENCY", "PROOF_PATH", "DVP_ESCROW", "CUTAWAY"] as VaultCameraMode[]).map(
              (mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`btn btn-sm ${!tourActive && cameraMode === mode ? "active" : ""}`}
                  onClick={() => handleCameraModeSelect(mode)}
                  data-testid={`cam-mode-${mode.toLowerCase()}`}
                >
                  {modeLabels[mode]}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {isBreach && (
        <div className="vault-breach-banner" role="alert">
          {t.vaultBreachPrefix} {verification.statusCode}
          {activeAttackLabel ? ` // ${activeAttackLabel}` : ""}
        </div>
      )}

      {/* Bottom HUD Bar: Optional Guided Tour Strip + ZK Audit Living Proof Bar + Legend + Controls */}
      <div className="vault-overlay-bottom">
        {tourActive && (
          <div
            className="zk-tour-strip mono"
            role="status"
            aria-live="polite"
            data-testid="guided-tour-banner"
          >
            <div className="zk-tour-copy">
              <span className="zk-tour-badge">
                {locale === "vi" ? "THAM QUAN 3D" : "GUIDED TOUR"} · {activeTourStop.code}/04
              </span>
              <span className="zk-tour-title">
                {locale === "vi" ? activeTourStop.viTitle : activeTourStop.enTitle}
              </span>
              <span className="zk-tour-sub">
                {locale === "vi" ? activeTourStop.viSubtitle : activeTourStop.enSubtitle}
              </span>
            </div>

            <div className="zk-tour-stops" role="group" aria-label="Guided Tour Waypoints">
              {ZK_GUIDED_TOUR_STOPS.map((stop) => (
                <button
                  key={stop.id}
                  type="button"
                  className={`zk-tour-stop-btn ${tourStopIndex === stop.index ? "is-active" : ""}`}
                  aria-pressed={tourStopIndex === stop.index}
                  onClick={() => handleJumpTourStop(stop.index)}
                  title={locale === "vi" ? stop.viTitle : stop.enTitle}
                  data-testid={`tour-stop-${stop.code}`}
                >
                  {stop.code}
                </button>
              ))}
              <button
                type="button"
                className="zk-tour-exit-btn"
                onClick={() => stageRef.current?.cancelGuidedTour()}
                aria-label={locale === "vi" ? "Thoát tham quan" : "Exit guided tour"}
              >
                {locale === "vi" ? "THOÁT" : "EXIT"}
              </button>
            </div>
          </div>
        )}
        <div
          className="zk-living-proof-bar mono"
          role="region"
          aria-label={locale === "vi" ? "Thanh Điều Phối Kiểm Toán ZK Sống" : "ZK Audit Living Proof Director"}
          data-testid="zk-living-proof-bar"
        >
          <div className="zk-proof-bar-head">
            <span className="zk-proof-bar-title">
              <span
                className="zk-phase-dot"
                style={{ backgroundColor: activePhaseMeta.accentHex }}
                aria-hidden="true"
              />
              {locale === "vi" ? "KIỂM TOÁN ZK" : "ZK LIVING PROOF"}
            </span>
            <span
              className="zk-proof-status-pill"
              style={{ borderColor: activePhaseMeta.accentHex, color: activePhaseMeta.accentHex }}
            >
              {locale === "vi" ? activePhaseMeta.statusBadgeVi : activePhaseMeta.statusBadgeEn}
            </span>
          </div>

          <div className="zk-proof-phase-group" role="group" aria-label="ZK Proof Activity Phases">
            {ZK_ACTIVITY_PHASES.map((phase) => {
              const isActive = effectiveDisplayPhase === phase.id;
              return (
                <button
                  key={phase.id}
                  type="button"
                  className={`zk-phase-btn ${isActive ? "is-active" : ""} phase-${phase.id}`}
                  aria-pressed={isActive}
                  onClick={() => handleSelectActivityPhase(phase.id)}
                  title={locale === "vi" ? phase.viCaption : phase.enCaption}
                  data-testid={`zk-phase-${phase.id}`}
                >
                  {renderPhaseIcon(phase.id)}
                  <span className="zk-phase-code">{phase.code}</span>
                  <span>{locale === "vi" ? phase.viLabel : phase.enLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`zk-auto-btn ${autoCycle ? "is-on" : ""}`}
            aria-pressed={autoCycle}
            onClick={handleToggleAutoCycle}
            data-testid="zk-auto-cycle-btn"
          >
            <span className="zk-auto-dot" aria-hidden="true" />
            {locale === "vi"
              ? autoCycle
                ? "TỰ ĐỘNG"
                : "GHIM PHA"
              : autoCycle
              ? "AUTO CYCLE"
              : "PINNED"}
          </button>
        </div>

        <div className="vault-bottom-utility-row">
          <div className="vault-legend">
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#10b981" }} />
              {t.vaultLegendBeam}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#f59e0b" }} />
              {t.vaultLegendSiblings(proof.siblings.length)}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#ef4444" }} />
              {t.vaultLegendCompromised}
            </span>
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "#64748b" }} />
              {t.vaultLegendOpaque}
            </span>
          </div>

          <div className="vault-zoom-cluster mono">
            <button
              type="button"
              className="btn btn-sm zoom-step-btn"
              onClick={() => handleZoomStep(0.1)}
              aria-label={locale === "vi" ? "Thu nhỏ 3D (-)" : "Zoom out 3D (-)"}
              title="Zoom out (-)"
            >
              -
            </button>
            <span className="zoom-readout">{zoomPct}%</span>
            <button
              type="button"
              className="btn btn-sm zoom-step-btn"
              onClick={() => handleZoomStep(-0.1)}
              aria-label={locale === "vi" ? "Phóng to 3D (+)" : "Zoom in 3D (+)"}
              title="Zoom in (+)"
            >
              +
            </button>
            {onTogglePause && (
              <button
                type="button"
                className={`btn btn-sm ${isPaused ? "btn-brass" : ""}`}
                onClick={onTogglePause}
                aria-pressed={isPaused}
              >
                {isPaused
                  ? locale === "vi"
                    ? "CHẠY"
                    : "PLAY"
                  : locale === "vi"
                  ? "DỪNG"
                  : "PAUSE"}
              </button>
            )}
            {onResetCamera && (
              <button type="button" className="btn btn-sm" onClick={onResetCamera}>
                {locale === "vi" ? "ĐẶT LẠI" : "RESET"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MerkleVault3D;
