import * as THREE from "three";
import type { ZkChoreographyFrame } from "../engines/zkActivityDirector";
import type { VaultLightingMode } from "../components/zkStageMaterials";

export interface LivingZkVaultMachineryHandle {
  readonly group: THREE.Group;
  update(
    simElapsed: number,
    dt: number,
    frame: ZkChoreographyFrame,
    leafPositions: ReadonlyMap<string, THREE.Vector3>,
    rootPosition: THREE.Vector3,
    activeLeafId?: string,
    tamperLeafId?: string
  ): void;
  setLightingMode(mode: VaultLightingMode): void;
  dispose(): void;
}

const VERIFIER_ARM_POS = new THREE.Vector3(5.56, 0.2, -0.35);
const CONSOLE_POS = new THREE.Vector3(5.14, 0.2, 0.86);
const CAPSULE_POS = new THREE.Vector3(-2.3, 0.2, 4.98);
const DEFAULT_ACTIVE_LEAF_ID = "L0-0";
const DEFAULT_TAMPER_LEAF_ID = "L0-14";
const WITNESS_TARGET_LEAF_IDS = ["L0-11", "L0-14", "L0-15", "L0-13"] as const;
const DRONE_ALPHA_LEAVES = ["L0-11", "L0-10", "L0-14"] as const;
const DRONE_BETA_LEAVES = ["L0-13", "L0-15", "L0-7"] as const;

function markHero(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.userData.isHeroSubject = true;
  });
}

function createConsoleScreenTexture(mode: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const palette =
      mode === 0
        ? { bg: "#07131e", accent: "#38bdf8", secondary: "#34d399", badge: "01 // WITNESS SEAL" }
        : mode === 1
        ? { bg: "#0c141d", accent: "#f59e0b", secondary: "#34d399", badge: "02 // SNARK PROVE" }
        : mode === 2
        ? { bg: "#1c090e", accent: "#ef4444", secondary: "#f59e0b", badge: "03 // TAMPER TRAP" }
        : { bg: "#061913", accent: "#10b981", secondary: "#6ee7b7", badge: "04 // SOLVENCY OK" };

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, 512, 320);

    // Subtle technical grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 24; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 24; y < 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 300);

    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(14, 14, 484, 48);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(14, 58, 484, 3);

    ctx.font = "bold 20px Consolas, monospace";
    ctx.fillStyle = palette.accent;
    ctx.fillText(palette.badge, 28, 45);

    ctx.font = "bold 15px Consolas, monospace";
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "right";
    ctx.fillText("GROTH16 OPTICS", 484, 44);
    ctx.textAlign = "left";

    const headline =
      mode === 0
        ? "PEDERSEN BLINDING ACTIVE"
        : mode === 1
        ? "OPTICAL PAIRING LOCK: 192 B"
        : mode === 2
        ? "TAMPER ARC INTERCEPT <2MS"
        : "MERKLE-SEAL PRESS LOCKED";
    const subline =
      mode === 0
        ? "PROVER DRONES x2: SEALED LEAVES (0 LEAK)"
        : mode === 1
        ? "VERIFIER ARM: L0 -> ROOT 240G POSEIDON2"
        : mode === 2
        ? "CRIMSON ARCS QUARANTINE FORGED LEAF"
        : "RESERVES >= LIABILITIES · 100% SOLVENT";

    ctx.font = "bold 23px Consolas, monospace";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(headline, 28, 102);

    ctx.font = "15px Consolas, monospace";
    ctx.fillStyle = palette.secondary;
    ctx.fillText(subline, 28, 128);

    const barValues =
      mode === 0
        ? [0.64, 0.78, 0.56, 0.88, 0.72, 0.81, 0.69, 0.92]
        : mode === 1
        ? [0.85, 0.94, 0.98, 0.91, 0.96, 1.0, 0.89, 0.95]
        : mode === 2
        ? [0.55, 0.42, 0.98, 0.35, 0.94, 0.48, 0.86, 0.38]
        : [0.92, 0.95, 0.96, 0.98, 0.97, 0.99, 0.96, 1.0];

    for (let i = 0; i < barValues.length; i++) {
      const bx = 30 + i * 56;
      const bh = Math.round(barValues[i] * 92);
      const by = 250 - bh;
      ctx.fillStyle =
        mode === 2 && (i === 2 || i === 4)
          ? "#ef4444"
          : i % 2 === 0
          ? palette.accent
          : palette.secondary;
      ctx.fillRect(bx, by, 38, bh);

      ctx.strokeStyle = "rgba(248, 250, 252, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, 154, 38, 96);
    }

    ctx.fillStyle = palette.accent;
    ctx.fillRect(28, 268, 456, 26);
    ctx.font = "bold 14px Consolas, monospace";
    ctx.fillStyle = mode === 2 ? "#ffffff" : "#051018";
    const footerText =
      mode === 0
        ? "WITNESS COMMITMENT: 0x9A4F..E21C | ZERO KNOWLEDGE"
        : mode === 1
        ? "e(A,B) = e(alpha,beta) * e(L,gamma) * e(C,delta) | OK"
        : mode === 2
        ? "TRAP STATUS: REJECTED | DUAL PROVER ARCS LOCKED"
        : "SOVEREIGN SOLVENCY SEAL STAMPED | 0 BYTES EXPOSED";
    ctx.fillText(footerText, 36, 286);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface ProverDroneRig {
  readonly root: THREE.Group;
  readonly coreCrystal: THREE.Mesh;
  readonly coreMat: THREE.MeshStandardMaterial;
  readonly eqRing: THREE.Mesh;
  readonly ringEnergyMat: THREE.MeshBasicMaterial;
  readonly innerRingsInst: THREE.InstancedMesh;
  readonly spindlesInst: THREE.InstancedMesh;
  readonly blindingOuter: THREE.Mesh;
  readonly blindingCore: THREE.Mesh;
  readonly blindingOuterMat: THREE.MeshBasicMaterial;
  readonly blindingCoreMat: THREE.MeshBasicMaterial;
  readonly leafHalo: THREE.Mesh;
  readonly leafHaloMat: THREE.MeshBasicMaterial;
  readonly tamperArcSegs: THREE.Mesh[];
}

export function createLivingZkVaultMachinery(): LivingZkVaultMachineryHandle {
  const group = new THREE.Group();
  group.name = "LivingZkVaultMachinery";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const initDummy = new THREE.Object3D();

  // Shared Swiss Horological Architectural Materials (ZERO PointLights — PBR + emissive accents)
  const platinumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const obsidianMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#1b2434",
      emissive: "#070c14",
      emissiveIntensity: 0.16,
      roughness: 0.32,
      metalness: 0.82,
    })
  );
  const darkAnodizedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#111827",
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#e8be66",
      emissive: "#8a5a08",
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.93,
    })
  );
  const burnishedGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f6d47a",
      emissive: "#9a640b",
      emissiveIntensity: 0.25,
      roughness: 0.19,
      metalness: 0.95,
    })
  );
  const emeraldGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#10b981",
      emissive: "#059669",
      emissiveIntensity: 1.4,
      roughness: 0.12,
      metalness: 0.24,
    })
  );
  const emeraldConduitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#34d399",
      emissive: "#10b981",
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.32,
    })
  );

  // Shared unit beam & prism geometries
  const unitBeamGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.084, 1, 10, 1, true));
  const unitCoreBeamGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.034, 1, 8, 1));
  const unitThinBeamGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 1, 6, 1));

  // =========================================================================
  // 1. PRIMARY NON-HUMAN ACTOR: ARTICULATED GROTH16 OPTICAL-LENS VERIFIER ARM
  //    & ROTATING BRASS/EMERALD MERKLE-SEAL PRESS (BATCHED INSTANCED RIG)
  // =========================================================================
  const verifierArmStation = new THREE.Group();
  verifierArmStation.position.copy(VERIFIER_ARM_POS);
  group.add(verifierArmStation);

  // Heavy Stepped Octagonal Obsidian & Sovereign Brass Dais
  const daisBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.84, 0.96, 0.26, 8)),
    obsidianMetalMat
  );
  daisBase.position.y = 0.13;
  daisBase.castShadow = true;
  daisBase.receiveShadow = true;
  verifierArmStation.add(daisBase);

  const daisSteppedLip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.72, 0.78, 0.08, 8)),
    darkAnodizedMat
  );
  daisSteppedLip.position.y = 0.3;
  verifierArmStation.add(daisSteppedLip);

  const daisBrassRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.84, 0.034, 8, 28)),
    brassMat
  );
  daisBrassRim.rotation.x = Math.PI / 2;
  daisBrassRim.position.y = 0.26;
  verifierArmStation.add(daisBrassRim);

  const daisGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#10b981",
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const daisGlowRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.98, 1.12, 28)),
    daisGlowMat
  );
  daisGlowRing.rotation.x = -Math.PI / 2;
  daisGlowRing.position.y = 0.015;
  verifierArmStation.add(daisGlowRing);

  // Armored Floor Conduit linking Verifier Arm Dais cleanly to Proof Console
  const conduitBridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.08, 1.32)),
    darkAnodizedMat
  );
  conduitBridge.position.set(-0.21, 0.04, 0.6);
  conduitBridge.rotation.y = -0.33;
  verifierArmStation.add(conduitBridge);

  const conduitBridgeGlow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.06, 0.095, 1.24)),
    emeraldConduitMat
  );
  conduitBridgeGlow.position.set(-0.21, 0.045, 0.6);
  conduitBridgeGlow.rotation.y = -0.33;
  verifierArmStation.add(conduitBridgeGlow);

  // Rotating Azimuth Turret Carriage (local +Z aims horizontally at target!)
  const armAzimuthPivot = new THREE.Group();
  armAzimuthPivot.position.y = 0.34;
  armAzimuthPivot.rotation.y = -1.5;
  verifierArmStation.add(armAzimuthPivot);

  // Horological Fluted Rotary Turret Drum (8 flutes batched into 1 InstancedMesh!)
  const turretDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.48, 0.58, 0.54, 16)),
    obsidianMetalMat
  );
  turretDrum.position.y = 0.27;
  turretDrum.castShadow = true;
  armAzimuthPivot.add(turretDrum);

  const fluteGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.46, 0.085));
  const flutesInst = new THREE.InstancedMesh(fluteGeo, brassMat, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    initDummy.position.set(Math.sin(a) * 0.51, 0.27, Math.cos(a) * 0.51);
    initDummy.rotation.set(0, a, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    flutesInst.setMatrixAt(i, initDummy.matrix);
  }
  flutesInst.instanceMatrix.needsUpdate = true;
  armAzimuthPivot.add(flutesInst);

  const turretBearingCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.49, 0.036, 8, 24)),
    platinumMat
  );
  turretBearingCollar.rotation.x = Math.PI / 2;
  turretBearingCollar.position.y = 0.54;
  armAzimuthPivot.add(turretBearingCollar);

  const turretEmeraldBandMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.85,
    })
  );
  const turretEmeraldBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.545, 0.018, 8, 28)),
    turretEmeraldBandMat
  );
  turretEmeraldBand.rotation.x = Math.PI / 2;
  turretEmeraldBand.position.y = 0.14;
  armAzimuthPivot.add(turretEmeraldBand);

  // Heavy Twin Shoulder Trunnion Cheek Plates + Trims (batched!)
  const cheekGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.56, 0.44));
  const cheeksInst = new THREE.InstancedMesh(cheekGeo, obsidianMetalMat, 2);
  const cheekTrimGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 14));
  const cheekTrimsInst = new THREE.InstancedMesh(cheekTrimGeo, brassMat, 2);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    initDummy.position.set(side * 0.25, 0.82, 0);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    cheeksInst.setMatrixAt(i, initDummy.matrix);

    initDummy.position.set(side * 0.31, 0.98, 0);
    initDummy.rotation.set(0, 0, Math.PI / 2);
    initDummy.updateMatrix();
    cheekTrimsInst.setMatrixAt(i, initDummy.matrix);
  }
  cheeksInst.instanceMatrix.needsUpdate = true;
  cheekTrimsInst.instanceMatrix.needsUpdate = true;
  armAzimuthPivot.add(cheeksInst, cheekTrimsInst);

  const shoulderAxle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 14)),
    platinumMat
  );
  shoulderAxle.rotation.z = Math.PI / 2;
  shoulderAxle.position.y = 0.98;
  armAzimuthPivot.add(shoulderAxle);

  // Articulated Lower Twin-Spar Horological Boom + Weighted Brass Counterweight
  const shoulderPivot = new THREE.Group();
  shoulderPivot.position.set(0, 0.98, 0);
  shoulderPivot.rotation.x = -0.34;
  armAzimuthPivot.add(shoulderPivot);

  const lowerSparGeo = trackGeo(new THREE.BoxGeometry(0.075, 1.42, 0.135));
  const lowerSparsInst = new THREE.InstancedMesh(lowerSparGeo, obsidianMetalMat, 2);
  for (let i = 0; i < 2; i++) {
    initDummy.position.set((i === 0 ? -1 : 1) * 0.145, 0.68, 0);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    lowerSparsInst.setMatrixAt(i, initDummy.matrix);
  }
  lowerSparsInst.instanceMatrix.needsUpdate = true;
  shoulderPivot.add(lowerSparsInst);

  const lowerWaveguide = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 1.28, 8)),
    emeraldConduitMat
  );
  lowerWaveguide.position.set(0, 0.66, 0.02);
  shoulderPivot.add(lowerWaveguide);

  const crossBraceGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.072, 0.165));
  const crossBracesInst = new THREE.InstancedMesh(crossBraceGeo, brassMat, 3);
  [0.28, 0.69, 1.1].forEach((by, idx) => {
    initDummy.position.set(0, by, 0);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    crossBracesInst.setMatrixAt(idx, initDummy.matrix);
  });
  crossBracesInst.instanceMatrix.needsUpdate = true;
  shoulderPivot.add(crossBracesInst);

  // Sculpted Swiss Observatory Brass & Obsidian Counterweight extending behind shoulder
  const counterStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.56, 10)),
    platinumMat
  );
  counterStem.rotation.x = Math.PI / 2 + 0.34;
  counterStem.position.set(0, -0.09, -0.26);
  shoulderPivot.add(counterStem);

  const counterDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 14)),
    obsidianMetalMat
  );
  counterDrum.rotation.x = Math.PI / 2 + 0.34;
  counterDrum.position.set(0, -0.17, -0.52);
  shoulderPivot.add(counterDrum);

  const counterRingGeo = trackGeo(new THREE.TorusGeometry(0.23, 0.026, 8, 20));
  const counterRingsInst = new THREE.InstancedMesh(counterRingGeo, burnishedGoldMat, 2);
  initDummy.position.set(0, -0.14, -0.42);
  initDummy.rotation.set(0.34, 0, 0);
  initDummy.scale.set(1, 1, 1);
  initDummy.updateMatrix();
  counterRingsInst.setMatrixAt(0, initDummy.matrix);
  initDummy.position.set(0, -0.21, -0.62);
  initDummy.scale.set(0.95, 0.95, 0.95);
  initDummy.updateMatrix();
  counterRingsInst.setMatrixAt(1, initDummy.matrix);
  counterRingsInst.instanceMatrix.needsUpdate = true;
  shoulderPivot.add(counterRingsInst);

  // Exposed Horological Escapement Elbow Joint
  const elbowPivot = new THREE.Group();
  elbowPivot.position.set(0, 1.36, 0);
  elbowPivot.rotation.x = 0.34;
  shoulderPivot.add(elbowPivot);

  const elbowHousing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.38, 16)),
    platinumMat
  );
  elbowHousing.rotation.z = Math.PI / 2;
  elbowPivot.add(elbowHousing);

  const elbowRingGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.026, 8, 20));
  const elbowRingsInst = new THREE.InstancedMesh(elbowRingGeo, burnishedGoldMat, 2);
  for (let i = 0; i < 2; i++) {
    initDummy.position.set((i === 0 ? -1 : 1) * 0.18, 0, 0);
    initDummy.rotation.set(0, Math.PI / 2, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    elbowRingsInst.setMatrixAt(i, initDummy.matrix);
  }
  elbowRingsInst.instanceMatrix.needsUpdate = true;
  elbowPivot.add(elbowRingsInst);

  // Spinning Horological Escapement Balance Wheel on outer elbow cheek
  const escapementWheel = new THREE.Group();
  escapementWheel.position.set(-0.215, 0, 0);
  elbowPivot.add(escapementWheel);

  const escRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.155, 0.018, 8, 20)),
    burnishedGoldMat
  );
  escRim.rotation.y = Math.PI / 2;
  escapementWheel.add(escRim);

  const escSpokeGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.29, 0.024));
  const escSpokesInst = new THREE.InstancedMesh(escSpokeGeo, brassMat, 2);
  initDummy.position.set(0, 0, 0);
  initDummy.rotation.set(0, 0, 0);
  initDummy.scale.set(1, 1, 1);
  initDummy.updateMatrix();
  escSpokesInst.setMatrixAt(0, initDummy.matrix);
  initDummy.rotation.set(Math.PI / 2, 0, 0);
  initDummy.updateMatrix();
  escSpokesInst.setMatrixAt(1, initDummy.matrix);
  escSpokesInst.instanceMatrix.needsUpdate = true;
  escapementWheel.add(escSpokesInst);

  const escJewel = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.045, 0)),
    emeraldGlassMat
  );
  escapementWheel.add(escJewel);

  // Upper Articulated Twin-Rail Optical Boom extending along +Z toward Merkle Ziggurat
  const upperRailGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.092, 1.32));
  const upperRailsInst = new THREE.InstancedMesh(upperRailGeo, platinumMat, 2);
  for (let i = 0; i < 2; i++) {
    initDummy.position.set((i === 0 ? -1 : 1) * 0.115, 0.02, 0.66);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    upperRailsInst.setMatrixAt(i, initDummy.matrix);
  }
  upperRailsInst.instanceMatrix.needsUpdate = true;
  elbowPivot.add(upperRailsInst);

  const upperWaveguide = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.24, 8)),
    emeraldConduitMat
  );
  upperWaveguide.rotation.x = Math.PI / 2;
  upperWaveguide.position.set(0, 0.02, 0.64);
  elbowPivot.add(upperWaveguide);

  const upperCollarGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.125, 0.065));
  const upperCollarsInst = new THREE.InstancedMesh(upperCollarGeo, brassMat, 2);
  [0.36, 0.82].forEach((bz, idx) => {
    initDummy.position.set(0, 0.02, bz);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    upperCollarsInst.setMatrixAt(idx, initDummy.matrix);
  });
  upperCollarsInst.instanceMatrix.needsUpdate = true;
  elbowPivot.add(upperCollarsInst);

  // Gimbal Cradle & Multi-Element Groth16 Optical-Lens Verifier Head + Rotating Merkle-Seal Press
  const lensHeadPivot = new THREE.Group();
  lensHeadPivot.position.set(0, 0.02, 1.34);
  elbowPivot.add(lensHeadPivot);

  const barrelRear = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.185, 0.215, 0.44, 16)),
    obsidianMetalMat
  );
  barrelRear.rotation.x = Math.PI / 2;
  barrelRear.position.z = 0.06;
  barrelRear.castShadow = true;
  lensHeadPivot.add(barrelRear);

  const barrelVernier = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.232, 0.232, 0.11, 16)),
    platinumMat
  );
  barrelVernier.rotation.x = Math.PI / 2;
  barrelVernier.position.z = 0.24;
  lensHeadPivot.add(barrelVernier);

  const barrelSnout = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.185, 0.235, 0.2, 16)),
    brassMat
  );
  barrelSnout.rotation.x = Math.PI / 2;
  barrelSnout.position.z = 0.39;
  lensHeadPivot.add(barrelSnout);

  // Multi-Element Glowing Emerald Optical Objective Lens
  const lensCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#6ee7b7",
      transparent: true,
      opacity: 0.94,
    })
  );
  const objectiveLens = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.165, 14, 10)),
    emeraldGlassMat
  );
  objectiveLens.scale.set(1, 1, 0.42);
  objectiveLens.position.z = 0.47;
  lensHeadPivot.add(objectiveLens);

  const lensFocalIris = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.135, 0.018, 8, 20)),
    lensCoreMat
  );
  lensFocalIris.position.z = 0.51;
  lensHeadPivot.add(lensFocalIris);

  // 3 Curved Brass Caliper Struts (1 InstancedMesh) anchoring outer ring cage to barrel
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.29, 0.048));
  const calipersInst = new THREE.InstancedMesh(caliperGeo, brassMat, 3);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    initDummy.position.set(Math.sin(a) * 0.33, Math.cos(a) * 0.33, 0.34);
    initDummy.rotation.set(0, 0, -a);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    calipersInst.setMatrixAt(i, initDummy.matrix);
  }
  calipersInst.instanceMatrix.needsUpdate = true;
  lensHeadPivot.add(calipersInst);

  // CONCENTRIC ROTATING CRYPTOGRAPHIC BRASS/EMERALD MERKLE-SEAL PRESS RINGS
  // Ring 1: Outer Sovereign Brass Cipher Ring (8 teeth + 4 emerald jewels batched!)
  const sealRingOuter = new THREE.Group();
  sealRingOuter.position.z = 0.35;
  lensHeadPivot.add(sealRingOuter);

  const outerCipherTorus = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.47, 0.036, 10, 32)),
    burnishedGoldMat
  );
  sealRingOuter.add(outerCipherTorus);

  const cipherToothGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.12, 0.052));
  const cipherTeethInst = new THREE.InstancedMesh(cipherToothGeo, brassMat, 8);
  const cipherJewelGeo = trackGeo(new THREE.OctahedronGeometry(0.046, 0));
  const cipherJewelsInst = new THREE.InstancedMesh(cipherJewelGeo, emeraldGlassMat, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    initDummy.position.set(Math.sin(a) * 0.51, Math.cos(a) * 0.51, 0);
    initDummy.rotation.set(0, 0, -a);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    cipherTeethInst.setMatrixAt(i, initDummy.matrix);
    if (i % 2 === 0) {
      initDummy.position.set(Math.sin(a) * 0.47, Math.cos(a) * 0.47, 0.042);
      initDummy.rotation.set(0, 0, 0);
      initDummy.updateMatrix();
      cipherJewelsInst.setMatrixAt(i / 2, initDummy.matrix);
    }
  }
  cipherTeethInst.instanceMatrix.needsUpdate = true;
  cipherJewelsInst.instanceMatrix.needsUpdate = true;
  sealRingOuter.add(cipherTeethInst, cipherJewelsInst);

  // Ring 2: Mid Platinum-Gold Vernier Seal Ring with 4 Faceted Emerald Lock Prisms (batched!)
  const sealRingMid = new THREE.Group();
  sealRingMid.position.z = 0.43;
  lensHeadPivot.add(sealRingMid);

  const midVernierTorus = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.35, 0.024, 8, 28)),
    platinumMat
  );
  sealRingMid.add(midVernierTorus);

  const lockPrismGeo = trackGeo(new THREE.OctahedronGeometry(0.066, 0));
  const lockPrismsInst = new THREE.InstancedMesh(lockPrismGeo, emeraldGlassMat, 4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    initDummy.position.set(Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0.022);
    initDummy.rotation.set(0, 0, -a);
    initDummy.scale.set(0.75, 1.35, 0.75);
    initDummy.updateMatrix();
    lockPrismsInst.setMatrixAt(i, initDummy.matrix);
  }
  lockPrismsInst.instanceMatrix.needsUpdate = true;
  sealRingMid.add(lockPrismsInst);

  // Ring 3: Inner Actuating Merkle-Seal Stamp Press Die (telescopes along +Z to stamp seal!)
  const sealPressDie = new THREE.Group();
  sealPressDie.position.z = 0.52;
  lensHeadPivot.add(sealPressDie);

  const dieTorus = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.245, 0.024, 8, 24)),
    burnishedGoldMat
  );
  sealPressDie.add(dieTorus);

  const sealStampGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#10b981",
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const dieStampReticle = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.17, 0.23, 20)),
    sealStampGlowMat
  );
  dieStampReticle.position.z = 0.025;
  sealPressDie.add(dieStampReticle);

  const lensApertureMarker = new THREE.Object3D();
  lensApertureMarker.position.set(0, 0, 0.55);
  lensHeadPivot.add(lensApertureMarker);

  // Crisp Focused Swiss Jewel Emerald Optical Verification Beam (Aperture -> Active Path -> Root)
  const opticalBeamSheathMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#059669",
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const opticalBeamCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const opticalBeamSheath = new THREE.Mesh(unitBeamGeo, opticalBeamSheathMat);
  const opticalBeamCore = new THREE.Mesh(unitCoreBeamGeo, opticalBeamCoreMat);
  const opticalPathRelayBeam = new THREE.Mesh(unitCoreBeamGeo, opticalBeamCoreMat);
  group.add(opticalBeamSheath, opticalBeamCore, opticalPathRelayBeam);

  // 3 Concentric Holographic Focal Rings traveling from Lens Aperture to Active Path
  const focusRingGeo = trackGeo(new THREE.TorusGeometry(0.2, 0.018, 8, 20));
  const opticalFocusRings = [0, 0.33, 0.66].map((phaseOffset) => {
    const ring = new THREE.Mesh(focusRingGeo, sealStampGlowMat);
    group.add(ring);
    return { ring, phaseOffset };
  });

  const opticalTargetReticle = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.42, 0.026, 8, 24)),
    sealStampGlowMat
  );
  group.add(opticalTargetReticle);

  // =========================================================================
  // 2. ILLUMINATED GROTH16 / PLONK PROOF VERIFICATION CONSOLE
  // =========================================================================
  const consoleGroup = new THREE.Group();
  consoleGroup.position.copy(CONSOLE_POS);
  consoleGroup.rotation.y = 0.42;
  group.add(consoleGroup);

  const consoleBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.46, 0.58, 0.18, 8)),
    obsidianMetalMat
  );
  consoleBase.position.y = 0.09;
  consoleBase.castShadow = true;
  consoleBase.receiveShadow = true;
  consoleGroup.add(consoleBase);

  const consoleColumn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.92, 0.42)),
    obsidianMetalMat
  );
  consoleColumn.position.y = 0.62;
  consoleGroup.add(consoleColumn);

  const consoleTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.08, 0.48)),
    platinumMat
  );
  consoleTrim.position.y = 1.06;
  consoleGroup.add(consoleTrim);

  const consoleDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.12, 0.68)),
    obsidianMetalMat
  );
  consoleDeck.position.set(0, 1.14, 0.08);
  consoleDeck.rotation.x = 0.24;
  consoleGroup.add(consoleDeck);

  const consoleStatusStripMat = trackMat(new THREE.MeshBasicMaterial({ color: "#38bdf8" }));
  const consoleStatusStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.06, 0.032, 0.045)),
    consoleStatusStripMat
  );
  consoleStatusStrip.position.set(0, 1.14, 0.41);
  consoleGroup.add(consoleStatusStrip);

  const screenTextures: readonly THREE.CanvasTexture[] = [
    trackTex(createConsoleScreenTexture(0)),
    trackTex(createConsoleScreenTexture(1)),
    trackTex(createConsoleScreenTexture(2)),
    trackTex(createConsoleScreenTexture(3)),
  ];

  const screenBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.36, 0.88, 0.075)),
    platinumMat
  );
  screenBezel.position.set(0, 1.66, -0.08);
  screenBezel.rotation.x = -0.22;
  consoleGroup.add(screenBezel);

  const consoleScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: screenTextures[0],
      toneMapped: false,
    })
  );
  const consoleScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.26, 0.78)),
    consoleScreenMat
  );
  consoleScreenMesh.position.set(0, 1.66, -0.038);
  consoleScreenMesh.rotation.x = -0.22;
  consoleGroup.add(consoleScreenMesh);

  const consoleTransceiver = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 0.14, 8)),
    brassMat
  );
  consoleTransceiver.position.set(0, 2.13, -0.14);
  consoleGroup.add(consoleTransceiver);

  const consoleHoloRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const consoleHoloRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.018, 8, 28)),
    consoleHoloRingMat
  );
  consoleHoloRing.position.set(0, 2.34, -0.12);
  consoleGroup.add(consoleHoloRing);

  // =========================================================================
  // 3. ZERO-DATA-LEAK OPAQUE WITNESS CAPSULE & SEALED WITNESS ORBS
  // =========================================================================
  const capsuleStation = new THREE.Group();
  capsuleStation.position.copy(CAPSULE_POS);
  group.add(capsuleStation);

  const capsuleBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 0.26, 8)),
    obsidianMetalMat
  );
  capsuleBase.position.y = 0.13;
  capsuleBase.castShadow = true;
  capsuleBase.receiveShadow = true;
  capsuleStation.add(capsuleBase);

  const capsuleCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.7, 0.032, 8, 28)),
    brassMat
  );
  capsuleCollar.rotation.x = Math.PI / 2;
  capsuleCollar.position.y = 0.26;
  capsuleStation.add(capsuleCollar);

  const strutGeo = trackGeo(new THREE.BoxGeometry(0.11, 1.16, 0.14));
  const capsuleStrutsInst = new THREE.InstancedMesh(strutGeo, platinumMat, 3);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    initDummy.position.set(Math.sin(a) * 0.62, 0.78, Math.cos(a) * 0.62);
    initDummy.rotation.set(-0.18, a, 0);
    initDummy.scale.set(1, 1, 1);
    initDummy.updateMatrix();
    capsuleStrutsInst.setMatrixAt(i, initDummy.matrix);
  }
  capsuleStrutsInst.instanceMatrix.needsUpdate = true;
  capsuleStation.add(capsuleStrutsInst);

  const witnessCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#0f2c3f",
      emissive: "#0ea5e9",
      emissiveIntensity: 0.78,
      roughness: 0.18,
      metalness: 0.74,
    })
  );
  const witnessCore = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.52, 2)),
    witnessCoreMat
  );
  witnessCore.position.y = 1.48;
  capsuleStation.add(witnessCore);

  const witnessAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    })
  );
  const witnessWireShell = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.62, 1)),
    witnessAuraMat
  );
  witnessWireShell.position.y = 1.48;
  capsuleStation.add(witnessWireShell);

  const witnessGyroOuter = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.78, 0.032, 10, 40)),
    brassMat
  );
  witnessGyroOuter.position.y = 1.48;
  capsuleStation.add(witnessGyroOuter);

  const witnessGyroInnerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.78,
    })
  );
  const witnessGyroInner = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.66, 0.022, 8, 32)),
    witnessGyroInnerMat
  );
  witnessGyroInner.position.y = 1.48;
  witnessGyroInner.rotation.x = Math.PI / 2.6;
  capsuleStation.add(witnessGyroInner);

  const witnessOrbGeo = trackGeo(new THREE.SphereGeometry(0.15, 14, 10));
  const witnessOrbHaloGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.02, 6, 18));
  const witnessOrbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#7dd3fc",
      emissive: "#0284c7",
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.22,
    })
  );
  const witnessOrbHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const witnessOrbs = WITNESS_TARGET_LEAF_IDS.map((leafId, index) => {
    const orbGroup = new THREE.Group();
    const sphere = new THREE.Mesh(witnessOrbGeo, witnessOrbMat);
    const halo = new THREE.Mesh(witnessOrbHaloGeo, witnessOrbHaloMat);
    orbGroup.add(sphere, halo);
    group.add(orbGroup);
    return {
      leafId,
      phaseOffset: index * 0.25,
      orbGroup,
      halo,
    };
  });

  // =========================================================================
  // 4. SECONDARY NON-HUMAN ACTOR: TWO AUTONOMOUS WITNESS-PROOF PROVER DRONES
  //    (2 SLEEK FACETED EMERALD/GOLD CRYSTALLINE QUAD-RING DRONES — BATCHED!)
  // =========================================================================
  const droneCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.25, 0));
  const droneCowlTopGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.24, 0.11, 6));
  const droneCowlBotGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.09, 0.12, 6));
  const droneCrestGeo = trackGeo(new THREE.OctahedronGeometry(0.095, 0));
  const droneEqRingGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.016, 8, 24));
  const dronePylonGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.034, 0.36));
  const droneOuterRingGeo = trackGeo(new THREE.TorusGeometry(0.175, 0.018, 6, 18));
  const droneInnerRingGeo = trackGeo(new THREE.TorusGeometry(0.122, 0.014, 6, 14));
  const droneSpindleGeo = trackGeo(new THREE.OctahedronGeometry(0.048, 0));
  const leafBlindingHaloGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.028, 8, 22));

  const tamperArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const NACELLE_ANGLES = [
    Math.PI * 0.25,
    Math.PI * 0.75,
    Math.PI * 1.25,
    Math.PI * 1.75,
  ] as const;

  const buildProverDrone = (initialPos: THREE.Vector3): ProverDroneRig => {
    const root = new THREE.Group();
    root.position.copy(initialPos);
    group.add(root);

    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#10b981",
        emissive: "#059669",
        emissiveIntensity: 1.28,
        roughness: 0.14,
        metalness: 0.32,
      })
    );
    const coreCrystal = new THREE.Mesh(droneCoreGeo, coreMat);
    coreCrystal.scale.set(1.0, 1.38, 1.0);
    root.add(coreCrystal);

    const topCowl = new THREE.Mesh(droneCowlTopGeo, obsidianMetalMat);
    topCowl.position.y = 0.18;
    root.add(topCowl);

    const botCowl = new THREE.Mesh(droneCowlBotGeo, obsidianMetalMat);
    botCowl.position.y = -0.18;
    root.add(botCowl);

    const topCrest = new THREE.Mesh(droneCrestGeo, burnishedGoldMat);
    topCrest.position.y = 0.31;
    root.add(topCrest);

    const eqRing = new THREE.Mesh(droneEqRingGeo, burnishedGoldMat);
    eqRing.rotation.x = Math.PI / 2 + 0.18;
    root.add(eqRing);

    const ringEnergyMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: "#34d399",
        transparent: true,
        opacity: 0.92,
      })
    );

    // Batch 4 pylons, 4 gold shrouds, 4 emerald energy rings & 4 spindles into 4 InstancedMeshes!
    const pylonsInst = new THREE.InstancedMesh(dronePylonGeo, obsidianMetalMat, 4);
    const shroudsInst = new THREE.InstancedMesh(droneOuterRingGeo, burnishedGoldMat, 4);
    const innerRingsInst = new THREE.InstancedMesh(droneInnerRingGeo, ringEnergyMat, 4);
    const spindlesInst = new THREE.InstancedMesh(droneSpindleGeo, burnishedGoldMat, 4);

    for (let i = 0; i < 4; i++) {
      const a = NACELLE_ANGLES[i];
      const nx = Math.sin(a) * 0.49;
      const nz = Math.cos(a) * 0.49;

      initDummy.position.set(nx * 0.56, 0.02, nz * 0.56);
      initDummy.rotation.set(0, a, 0);
      initDummy.scale.set(1, 1, 1);
      initDummy.updateMatrix();
      pylonsInst.setMatrixAt(i, initDummy.matrix);

      initDummy.position.set(nx, 0.04, nz);
      initDummy.rotation.set(Math.PI / 2 + 0.14, a, 0);
      initDummy.updateMatrix();
      shroudsInst.setMatrixAt(i, initDummy.matrix);
      innerRingsInst.setMatrixAt(i, initDummy.matrix);

      initDummy.rotation.set(0, a, 0);
      initDummy.updateMatrix();
      spindlesInst.setMatrixAt(i, initDummy.matrix);
    }
    pylonsInst.instanceMatrix.needsUpdate = true;
    shroudsInst.instanceMatrix.needsUpdate = true;
    innerRingsInst.instanceMatrix.needsUpdate = true;
    spindlesInst.instanceMatrix.needsUpdate = true;
    root.add(pylonsInst, shroudsInst, innerRingsInst, spindlesInst);

    // Witness-Blinding / Proving Beam emitted from lower crystalline prism
    const blindingOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: "#34d399",
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const blindingCoreMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: "#67e8f9",
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const blindingOuter = new THREE.Mesh(unitBeamGeo, blindingOuterMat);
    const blindingCore = new THREE.Mesh(unitThinBeamGeo, blindingCoreMat);
    group.add(blindingOuter, blindingCore);

    const leafHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const leafHalo = new THREE.Mesh(leafBlindingHaloGeo, leafHaloMat);
    leafHalo.rotation.x = Math.PI / 2;
    group.add(leafHalo);

    // 3-segment jagged crimson tamper-interception plasma arc (active during 03 Tamper Trap)
    const tamperArcSegs = [0, 1, 2].map(() => {
      const seg = new THREE.Mesh(unitCoreBeamGeo, tamperArcMat);
      seg.visible = false;
      group.add(seg);
      return seg;
    });

    return {
      root,
      coreCrystal,
      coreMat,
      eqRing,
      ringEnergyMat,
      innerRingsInst,
      spindlesInst,
      blindingOuter,
      blindingCore,
      blindingOuterMat,
      blindingCoreMat,
      leafHalo,
      leafHaloMat,
      tamperArcSegs,
    };
  };

  const proverDroneAlpha = buildProverDrone(new THREE.Vector3(-2.6, 3.05, 3.4));
  const proverDroneBeta = buildProverDrone(new THREE.Vector3(2.85, 3.35, 1.95));
  const proverDrones: readonly ProverDroneRig[] = [proverDroneAlpha, proverDroneBeta];

  // Crimson Pincer Tether bridging Drone Alpha <-> Drone Beta during 03 Tamper Trap
  const dronePincerBridge = new THREE.Mesh(unitCoreBeamGeo, tamperArcMat);
  dronePincerBridge.visible = false;
  group.add(dronePincerBridge);

  // =========================================================================
  // 5. ANIMATED GOLDEN-CYAN SNARK PROOF BEAMS & RISING PULSES
  // =========================================================================
  const snarkBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const snarkCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fde68a",
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const snarkBeams = WITNESS_TARGET_LEAF_IDS.map((leafId) => {
    const outer = new THREE.Mesh(unitBeamGeo, snarkBeamMat);
    const inner = new THREE.Mesh(unitThinBeamGeo, snarkCoreMat);
    group.add(outer, inner);
    return { leafId, outer, inner };
  });

  const consoleRootBeam = new THREE.Mesh(unitThinBeamGeo, snarkCoreMat);
  group.add(consoleRootBeam);

  const snarkPulseGeo = trackGeo(new THREE.OctahedronGeometry(0.155, 0));
  const snarkPulseMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fde68a",
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const snarkPulseEmeraldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const snarkPulses = Array.from({ length: 8 }, (_, idx) => {
    const mesh = new THREE.Mesh(
      snarkPulseGeo,
      idx % 2 === 0 ? snarkPulseMat : snarkPulseEmeraldMat
    );
    group.add(mesh);
    return {
      leafIndex: idx % WITNESS_TARGET_LEAF_IDS.length,
      phaseOffset: (idx * 0.37) % 1,
      mesh,
    };
  });

  // =========================================================================
  // 6. TAMPER-ATTEMPT REJECTION SHIELD & MISMATCH CONE
  // =========================================================================
  const tamperGroup = new THREE.Group();
  tamperGroup.visible = false;
  group.add(tamperGroup);

  const tamperAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tamperLeafAura = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.62, 0)),
    tamperAuraMat
  );
  tamperLeafAura.position.y = 0.25;
  tamperGroup.add(tamperLeafAura);

  const shieldDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.4,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const shieldDome = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.12, 1)),
    shieldDomeMat
  );
  shieldDome.position.y = 0.28;
  tamperGroup.add(shieldDome);

  const shieldRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const shieldSweepRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.95, 0.042, 8, 28)),
    shieldRingMat
  );
  shieldSweepRing.rotation.x = Math.PI / 2;
  tamperGroup.add(shieldSweepRing);

  const laserConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const laserSweepCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.86, 1.95, 14, 1, true)),
    laserConeMat
  );
  laserSweepCone.position.y = 1.05;
  tamperGroup.add(laserSweepCone);

  const tamperAlertLinkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fb7185",
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tamperAlertLink = new THREE.Mesh(unitCoreBeamGeo, tamperAlertLinkMat);
  tamperAlertLink.visible = false;
  group.add(tamperAlertLink);

  // =========================================================================
  // 7. EMERALD MATHEMATICAL SOLVENCY CROWN (ABOVE SOVEREIGN ROOT)
  // =========================================================================
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 5.48, 0);
  group.add(crownGroup);

  const crownEmeraldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#10b981",
      emissive: "#059669",
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.94,
    })
  );
  const crownHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const crownBaseDiadem = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.92, 0.055, 10, 40)),
    burnishedGoldMat
  );
  crownBaseDiadem.rotation.x = Math.PI / 2;
  crownGroup.add(crownBaseDiadem);

  const crownUpperHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.028, 8, 40)),
    crownHaloMat
  );
  crownUpperHalo.rotation.x = Math.PI / 2;
  crownUpperHalo.position.y = 0.56;
  crownGroup.add(crownUpperHalo);

  // 8 Faceted Emerald Crown Spires batched into 1 InstancedMesh!
  const spireGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
  const crownSpiresInst = new THREE.InstancedMesh(spireGeo, crownEmeraldMat, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    initDummy.position.set(Math.sin(a) * 0.92, i % 2 === 0 ? 0.34 : 0.24, Math.cos(a) * 0.92);
    initDummy.rotation.set(0, 0, 0);
    initDummy.scale.set(0.68, i % 2 === 0 ? 2.45 : 1.75, 0.68);
    initDummy.updateMatrix();
    crownSpiresInst.setMatrixAt(i, initDummy.matrix);
  }
  crownSpiresInst.instanceMatrix.needsUpdate = true;
  crownGroup.add(crownSpiresInst);

  const crownCenterDiamond = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.32, 0)),
    crownEmeraldMat
  );
  crownCenterDiamond.scale.set(0.88, 1.35, 0.88);
  crownCenterDiamond.position.y = 0.58;
  crownGroup.add(crownCenterDiamond);

  const solvencyBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const solvencyToConsoleBeam = new THREE.Mesh(unitCoreBeamGeo, solvencyBeamMat);
  const solvencyToCapsuleBeam = new THREE.Mesh(unitCoreBeamGeo, solvencyBeamMat);
  group.add(solvencyToConsoleBeam, solvencyToCapsuleBeam);

  // Mark all machinery actors as Hero Subjects (never vault enclosure!) so LOS remains 1.0
  markHero(group);

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS (ZERO ALLOCATIONS IN ANIMATION LOOP!)
  // =========================================================================
  const _vStart = new THREE.Vector3();
  const _vEnd = new THREE.Vector3();
  const _vMid = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vTarget = new THREE.Vector3();
  const _vOpticalFocus = new THREE.Vector3();
  const _vSmoothFocus = new THREE.Vector3(0, 3.0, 0);
  const _vLensAperture = new THREE.Vector3();
  const _vDroneDesired = new THREE.Vector3();
  const _vDroneEmitter = new THREE.Vector3();
  const _vArcP0 = new THREE.Vector3();
  const _vArcP1 = new THREE.Vector3();
  const _vArcP2 = new THREE.Vector3();
  const _vArcP3 = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _vForwardZ = new THREE.Vector3(0, 0, 1);
  const _vConsoleDeck = new THREE.Vector3(CONSOLE_POS.x, CONSOLE_POS.y + 2.34, CONSOLE_POS.z - 0.12);
  const _vCapsuleCore = new THREE.Vector3(CAPSULE_POS.x, CAPSULE_POS.y + 1.48, CAPSULE_POS.z);
  const _vFallbackLeaf = new THREE.Vector3(1.31, 0.78, 3.93);
  const _vFallbackActiveLeaf = new THREE.Vector3(-3.93, 0.78, -3.93);
  const _quat = new THREE.Quaternion();
  const _loopDummy = new THREE.Object3D();

  let currentConsoleMode: 0 | 1 | 2 | 3 = 0;
  let smoothAzimuth = -1.5;
  let smoothArmElev = 0.45;
  let smoothStampDepth = 0.2;
  let sealRingPhase = 0;
  let initializedFocus = false;

  const orientCylinderBetween = (
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3,
    radiusScale = 1.0
  ) => {
    _vDir.subVectors(end, start);
    const len = _vDir.length();
    if (len < 0.001) {
      mesh.visible = false;
      return;
    }
    _vMid.addVectors(start, end).multiplyScalar(0.5);
    mesh.position.copy(_vMid);
    mesh.scale.set(radiusScale, len, radiusScale);
    _quat.setFromUnitVectors(_vUp, _vDir.divideScalar(len));
    mesh.quaternion.copy(_quat);
  };

  const shortestDeltaAngle = (from: number, to: number): number => {
    const twoPi = Math.PI * 2;
    let d = ((to - from) % twoPi + twoPi + Math.PI) % twoPi - Math.PI;
    if (d < -Math.PI) d += twoPi;
    return d;
  };

  const update = (
    simElapsed: number,
    dt: number,
    frame: ZkChoreographyFrame,
    leafPositions: ReadonlyMap<string, THREE.Vector3>,
    rootPosition: THREE.Vector3,
    activeLeafId: string = DEFAULT_ACTIVE_LEAF_ID,
    tamperLeafId: string = DEFAULT_TAMPER_LEAF_ID
  ) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const lerpAlpha = 1 - Math.exp(-6.5 * safeDt);
    const isTamper = frame.phase === "tamper_trap";

    // 1. Switch pre-baked Console Screen CanvasTexture cleanly when phase changes
    if (frame.consoleModeCode !== currentConsoleMode) {
      currentConsoleMode = frame.consoleModeCode;
      consoleScreenMat.map = screenTextures[currentConsoleMode];
      consoleScreenMat.needsUpdate = true;
    }

    const phaseHex =
      frame.phase === "witness_seal"
        ? "#38bdf8"
        : frame.phase === "snark_prove"
        ? "#f59e0b"
        : isTamper
        ? "#ef4444"
        : "#10b981";
    const opticalHex = isTamper ? "#ef4444" : "#059669";
    const opticalCoreHex = isTamper ? "#fca5a5" : "#34d399";

    consoleStatusStripMat.color.set(phaseHex);
    consoleHoloRingMat.color.set(phaseHex);
    daisGlowMat.color.set(isTamper ? "#ef4444" : "#10b981");
    turretEmeraldBandMat.color.set(isTamper ? "#ef4444" : "#34d399");
    opticalBeamSheathMat.color.set(opticalHex);
    opticalBeamCoreMat.color.set(opticalCoreHex);
    sealStampGlowMat.color.set(isTamper ? "#f59e0b" : "#10b981");
    lensCoreMat.color.set(isTamper ? "#fca5a5" : "#6ee7b7");
    emeraldGlassMat.color.set(isTamper ? "#ef4444" : "#10b981");
    emeraldGlassMat.emissive.set(isTamper ? "#b91c1c" : "#059669");
    emeraldConduitMat.color.set(isTamper ? "#fb7185" : "#34d399");
    emeraldConduitMat.emissive.set(isTamper ? "#dc2626" : "#10b981");

    // 2. Primary Actor: Articulated Groth16 Optical-Lens Verifier Arm & Rotating Merkle-Seal Press
    const activeLeafPos = leafPositions.get(activeLeafId) ?? _vFallbackActiveLeaf;
    const tamperTargetPos = leafPositions.get(tamperLeafId) ?? _vFallbackLeaf;

    if (isTamper) {
      _vOpticalFocus.set(tamperTargetPos.x, tamperTargetPos.y + 0.42, tamperTargetPos.z);
    } else if (frame.phase === "solvency_ok") {
      _vOpticalFocus.set(rootPosition.x, rootPosition.y + 0.16, rootPosition.z);
    } else {
      // Sweep cleanly along the live active Merkle inclusion path (L0 -> Root)
      _vStart.set(activeLeafPos.x, activeLeafPos.y + 0.36, activeLeafPos.z);
      _vEnd.set(rootPosition.x, rootPosition.y, rootPosition.z);
      _vOpticalFocus.lerpVectors(_vStart, _vEnd, frame.verifierArmPathT);
    }

    if (!initializedFocus) {
      _vSmoothFocus.copy(_vOpticalFocus);
      initializedFocus = true;
    } else {
      _vSmoothFocus.lerp(_vOpticalFocus, lerpAlpha);
    }

    const desiredAz = Math.atan2(
      _vSmoothFocus.x - VERIFIER_ARM_POS.x,
      _vSmoothFocus.z - VERIFIER_ARM_POS.z
    );
    smoothAzimuth += shortestDeltaAngle(smoothAzimuth, desiredAz) * lerpAlpha;
    armAzimuthPivot.rotation.y = smoothAzimuth;

    smoothArmElev += (frame.verifierArmElevation - smoothArmElev) * lerpAlpha;
    smoothStampDepth += (frame.sealStampDepth - smoothStampDepth) * lerpAlpha;

    const shoulderPitch = -0.42 + smoothArmElev * 0.22 + Math.sin(simElapsed * 1.4) * 0.014;
    shoulderPivot.rotation.x = shoulderPitch;
    elbowPivot.rotation.x = -shoulderPitch + (0.2 - smoothArmElev * 0.46);

    sealRingPhase += safeDt * frame.sealPressRingSpeed;
    escapementWheel.rotation.x = sealRingPhase * 2.2;
    sealRingOuter.rotation.z = sealRingPhase * 0.95;
    sealRingMid.rotation.z = -sealRingPhase * 1.45;
    sealPressDie.rotation.z = sealRingPhase * 1.9;
    sealPressDie.position.z = 0.49 + smoothStampDepth * 0.24;
    sealRingMid.position.z = 0.42 + smoothStampDepth * 0.09;

    // Minimal targeted matrix update ONLY along the 4-node kinematic chain of the verifier arm
    verifierArmStation.updateMatrix();
    armAzimuthPivot.updateMatrix();
    shoulderPivot.updateMatrix();
    elbowPivot.updateMatrix();
    verifierArmStation.updateMatrixWorld(true);
    lensHeadPivot.lookAt(_vSmoothFocus);
    lensHeadPivot.updateMatrixWorld(true);
    lensApertureMarker.getWorldPosition(_vLensAperture);

    const showOptBeam = frame.opticalBeamIntensity > 0.05;
    opticalBeamSheath.visible = showOptBeam;
    opticalBeamCore.visible = showOptBeam;
    opticalTargetReticle.visible = showOptBeam;

    const beamPulse = 0.86 + 0.14 * Math.sin(simElapsed * 7.2);
    opticalBeamSheathMat.opacity = frame.opticalBeamIntensity * 0.4 * beamPulse;
    opticalBeamCoreMat.opacity = frame.opticalBeamIntensity * 0.96;
    sealStampGlowMat.opacity = 0.46 + frame.opticalBeamIntensity * 0.44 * beamPulse;

    if (showOptBeam) {
      orientCylinderBetween(
        opticalBeamSheath,
        _vLensAperture,
        _vSmoothFocus,
        0.74 + 0.3 * frame.opticalBeamIntensity
      );
      orientCylinderBetween(
        opticalBeamCore,
        _vLensAperture,
        _vSmoothFocus,
        0.84 + 0.24 * beamPulse
      );

      _vDir.subVectors(_vSmoothFocus, _vLensAperture);
      const beamLen = _vDir.length();
      if (beamLen > 0.01) {
        _quat.setFromUnitVectors(_vForwardZ, _vDir.divideScalar(beamLen));
      }
      for (let i = 0; i < opticalFocusRings.length; i++) {
        const item = opticalFocusRings[i];
        item.ring.visible = true;
        const t = (simElapsed * 0.55 + item.phaseOffset) % 1;
        item.ring.position.lerpVectors(_vLensAperture, _vSmoothFocus, t);
        item.ring.quaternion.copy(_quat);
        item.ring.scale.setScalar(0.55 + 0.72 * (1 - t));
      }

      opticalTargetReticle.position.copy(_vSmoothFocus);
      opticalTargetReticle.quaternion.copy(_quat);
      opticalTargetReticle.rotation.z += simElapsed * 2.2;
      opticalTargetReticle.scale.setScalar(0.82 + 0.24 * Math.sin(simElapsed * 4.8));

      const distToRoot = _vSmoothFocus.distanceTo(rootPosition);
      if (!isTamper && distToRoot > 0.45) {
        opticalPathRelayBeam.visible = true;
        orientCylinderBetween(opticalPathRelayBeam, _vSmoothFocus, rootPosition, 0.75);
      } else {
        opticalPathRelayBeam.visible = false;
      }
    } else {
      opticalPathRelayBeam.visible = false;
      for (let i = 0; i < opticalFocusRings.length; i++) {
        opticalFocusRings[i].ring.visible = false;
      }
    }

    consoleHoloRing.position.y = 2.34 + Math.sin(simElapsed * 2.4) * 0.05;
    consoleHoloRing.rotation.x = Math.PI / 2.2 + Math.sin(simElapsed * 1.5) * 0.22;
    consoleHoloRing.rotation.z = simElapsed * (isTamper ? -3.4 : 1.4);

    // 3. Opaque Witness Capsule & Sealed Witness Orbs entering Merkle Leaves
    witnessCore.rotation.y = simElapsed * 0.65;
    witnessCore.rotation.x = Math.sin(simElapsed * 0.5) * 0.25;
    witnessWireShell.rotation.y = -simElapsed * 0.48;
    witnessGyroOuter.rotation.y = simElapsed * 0.95;
    witnessGyroOuter.rotation.x = Math.sin(simElapsed * 0.8) * 0.42;
    witnessGyroInner.rotation.z = -simElapsed * 1.35;
    witnessCoreMat.emissiveIntensity = 0.55 + frame.witnessFlowIntensity * 0.75;

    const showWitnessOrbs = frame.witnessFlowIntensity > 0.08;
    witnessOrbHaloMat.opacity = 0.22 + frame.witnessFlowIntensity * 0.55;
    for (let i = 0; i < witnessOrbs.length; i++) {
      const item = witnessOrbs[i];
      item.orbGroup.visible = showWitnessOrbs;
      if (!showWitnessOrbs) continue;
      const targetPos = leafPositions.get(item.leafId) ?? _vFallbackLeaf;
      const t = (simElapsed * 0.42 + item.phaseOffset) % 1;
      const arcLift = Math.sin(t * Math.PI) * 1.65;
      _vStart.copy(_vCapsuleCore);
      _vEnd.set(targetPos.x, targetPos.y + 0.35, targetPos.z);
      item.orbGroup.position.lerpVectors(_vStart, _vEnd, t);
      item.orbGroup.position.y += arcLift;
      const scalePulse =
        (0.75 + 0.4 * Math.sin(t * Math.PI)) * (0.55 + 0.45 * frame.witnessFlowIntensity);
      item.orbGroup.scale.setScalar(scalePulse);
      item.halo.rotation.x = simElapsed * 2.4 + i;
      item.halo.rotation.y = simElapsed * 1.8;
    }

    // 4. Secondary Actor: Two Autonomous Crystalline Quad-Ring Witness-Proof Prover Drones
    const droneLeafCycleIdx = Math.floor(simElapsed * 0.45) % 3;
    const showTamperArcs = frame.tamperArcIntensity > 0.08;
    const tamperStrobe = 0.72 + 0.28 * Math.sin(simElapsed * 13.5);
    tamperArcMat.opacity = frame.tamperArcIntensity * 0.94 * tamperStrobe;

    for (let d = 0; d < proverDrones.length; d++) {
      const drone = proverDrones[d];
      const isAlpha = d === 0;
      const phaseSign = isAlpha ? 1 : -1;
      const angularOff = isAlpha ? 0.55 : Math.PI + 0.75;

      if (isTamper) {
        drone.coreMat.color.set("#ef4444");
        drone.coreMat.emissive.set("#dc2626");
        drone.ringEnergyMat.color.set("#f87171");
      } else if (frame.phase === "snark_prove") {
        drone.coreMat.color.set("#10b981");
        drone.coreMat.emissive.set("#059669");
        drone.ringEnergyMat.color.set("#fbbf24");
      } else {
        drone.coreMat.color.set("#10b981");
        drone.coreMat.emissive.set("#059669");
        drone.ringEnergyMat.color.set("#34d399");
      }

      let targetLeafPos: THREE.Vector3 = _vFallbackLeaf;
      if (frame.droneMode === "blind_leaves") {
        const targetId = isAlpha
          ? DRONE_ALPHA_LEAVES[droneLeafCycleIdx]
          : DRONE_BETA_LEAVES[droneLeafCycleIdx];
        targetLeafPos = leafPositions.get(targetId) ?? _vFallbackLeaf;
        const orbitAngle = simElapsed * 0.55 + (isAlpha ? 2.15 : 0.48);
        const orbitR = isAlpha ? 3.55 : 3.25;
        _vDroneDesired.set(
          Math.cos(orbitAngle) * orbitR * 0.55 + targetLeafPos.x * 0.58,
          (isAlpha ? 3.05 : 3.35) + Math.sin(simElapsed * 2.1 + d * 1.9) * 0.16,
          Math.sin(orbitAngle) * orbitR * 0.55 + targetLeafPos.z * 0.58
        );
      } else if (frame.droneMode === "trace_snark") {
        const helixAngle = simElapsed * 0.82 + angularOff;
        const helixR = isAlpha ? 3.05 : 2.68;
        _vDroneDesired.set(
          Math.cos(helixAngle) * helixR,
          (isAlpha ? 3.15 : 3.52) + Math.sin(simElapsed * 2.2 + d * 2.4) * 0.18,
          Math.sin(helixAngle) * helixR
        );
      } else if (frame.droneMode === "intercept_tamper") {
        const flankAngle = simElapsed * 1.45 + (isAlpha ? 0.35 : Math.PI + 0.35);
        _vDroneDesired.set(
          tamperTargetPos.x + Math.cos(flankAngle) * 1.42,
          tamperTargetPos.y + 2.18 + Math.sin(simElapsed * 4.4 + d * 1.7) * 0.08,
          tamperTargetPos.z + Math.sin(flankAngle) * 1.42
        );
      } else {
        const escortAngle = simElapsed * 0.78 + (isAlpha ? 0 : Math.PI);
        _vDroneDesired.set(
          rootPosition.x + Math.cos(escortAngle) * 2.38,
          rootPosition.y + 1.24 + Math.sin(simElapsed * 2.0 + d * Math.PI) * 0.16,
          rootPosition.z + Math.sin(escortAngle) * 2.38
        );
      }

      drone.root.position.lerp(_vDroneDesired, Math.min(1, lerpAlpha * 1.2));
      drone.root.rotation.y = simElapsed * 0.65 * phaseSign + d * 1.4;
      drone.root.rotation.z = Math.sin(simElapsed * 1.8 + d) * 0.09;
      drone.coreCrystal.rotation.y = -simElapsed * 1.6 * phaseSign;
      drone.eqRing.rotation.z = simElapsed * 1.4 * phaseSign;

      // Update batched counter-rotating quad-ring nacelles (zero allocations!)
      for (let r = 0; r < 4; r++) {
        const a = NACELLE_ANGLES[r];
        const dir = r % 2 === 0 ? 1 : -1;
        const nx = Math.sin(a) * 0.49;
        const nz = Math.cos(a) * 0.49;
        _loopDummy.position.set(nx, 0.04, nz);
        _loopDummy.scale.set(1, 1, 1);
        _loopDummy.rotation.set(Math.PI / 2 + 0.14, a, simElapsed * 5.2 * dir);
        _loopDummy.updateMatrix();
        drone.innerRingsInst.setMatrixAt(r, _loopDummy.matrix);

        _loopDummy.rotation.set(0, simElapsed * 6.5 * dir + a, 0);
        _loopDummy.updateMatrix();
        drone.spindlesInst.setMatrixAt(r, _loopDummy.matrix);
      }
      drone.innerRingsInst.instanceMatrix.needsUpdate = true;
      drone.spindlesInst.instanceMatrix.needsUpdate = true;

      _vDroneEmitter.set(
        drone.root.position.x,
        drone.root.position.y - 0.24,
        drone.root.position.z
      );

      if (showTamperArcs) {
        drone.blindingOuter.visible = false;
        drone.blindingCore.visible = false;
        drone.leafHalo.visible = false;

        _vArcP0.copy(_vDroneEmitter);
        _vArcP3.set(tamperTargetPos.x, tamperTargetPos.y + 0.32, tamperTargetPos.z);

        const jitterA = Math.sin(simElapsed * 24.0 + d * 3.1) * 0.22;
        const jitterB = Math.cos(simElapsed * 29.0 + d * 2.3) * 0.24;
        _vArcP1.lerpVectors(_vArcP0, _vArcP3, 0.34);
        _vArcP1.x += jitterA;
        _vArcP1.y += 0.28 + Math.abs(jitterB) * 0.4;
        _vArcP1.z -= jitterB;

        _vArcP2.lerpVectors(_vArcP0, _vArcP3, 0.68);
        _vArcP2.x -= jitterB * 0.85;
        _vArcP2.y += 0.14;
        _vArcP2.z += jitterA * 0.85;

        drone.tamperArcSegs[0].visible = true;
        drone.tamperArcSegs[1].visible = true;
        drone.tamperArcSegs[2].visible = true;
        orientCylinderBetween(drone.tamperArcSegs[0], _vArcP0, _vArcP1, 1.05 + 0.28 * tamperStrobe);
        orientCylinderBetween(drone.tamperArcSegs[1], _vArcP1, _vArcP2, 0.95 + 0.25 * tamperStrobe);
        orientCylinderBetween(drone.tamperArcSegs[2], _vArcP2, _vArcP3, 1.05 + 0.28 * tamperStrobe);
      } else {
        for (let s = 0; s < drone.tamperArcSegs.length; s++) {
          drone.tamperArcSegs[s].visible = false;
        }

        const beamStrength =
          frame.droneMode === "blind_leaves"
            ? frame.droneBlindingIntensity
            : frame.droneMode === "trace_snark"
            ? frame.snarkBeamIntensity * 0.8
            : frame.solvencyCrownIntensity * 0.78;
        const showBeam = beamStrength > 0.08;
        drone.blindingOuter.visible = showBeam;
        drone.blindingCore.visible = showBeam;
        drone.leafHalo.visible = showBeam && frame.droneMode === "blind_leaves";

        if (showBeam) {
          if (frame.droneMode === "blind_leaves") {
            drone.blindingOuterMat.color.set("#34d399");
            drone.blindingCoreMat.color.set("#67e8f9");
            _vTarget.set(targetLeafPos.x, targetLeafPos.y + 0.26, targetLeafPos.z);
            drone.leafHalo.position.set(targetLeafPos.x, targetLeafPos.y + 0.16, targetLeafPos.z);
            drone.leafHalo.scale.setScalar(0.88 + 0.18 * Math.sin(simElapsed * 5.2 + d * 2));
            drone.leafHaloMat.opacity = beamStrength * 0.72;
          } else if (frame.droneMode === "trace_snark") {
            drone.blindingOuterMat.color.set("#f59e0b");
            drone.blindingCoreMat.color.set("#6ee7b7");
            _vTarget.set(rootPosition.x, rootPosition.y, rootPosition.z);
          } else {
            drone.blindingOuterMat.color.set("#10b981");
            drone.blindingCoreMat.color.set("#fde68a");
            _vTarget.set(rootPosition.x, rootPosition.y + 0.24, rootPosition.z);
          }
          drone.blindingOuterMat.opacity = beamStrength * 0.24;
          drone.blindingCoreMat.opacity = beamStrength * 0.8;
          orientCylinderBetween(drone.blindingOuter, _vDroneEmitter, _vTarget, 0.65);
          orientCylinderBetween(drone.blindingCore, _vDroneEmitter, _vTarget, 0.85);
        }
      }
    }

    dronePincerBridge.visible = showTamperArcs;
    if (showTamperArcs) {
      orientCylinderBetween(
        dronePincerBridge,
        proverDroneAlpha.root.position,
        proverDroneBeta.root.position,
        0.92 + 0.22 * tamperStrobe
      );
    }

    // 5. Golden-Cyan SNARK Proof Beams climbing Merkle Tree to Sovereign Root (refined thickness)
    const showSnark = frame.snarkBeamIntensity > 0.05;
    snarkBeamMat.opacity = frame.snarkBeamIntensity * 0.28;
    snarkCoreMat.opacity = frame.snarkBeamIntensity * 0.72;
    snarkPulseMat.opacity = frame.snarkBeamIntensity * 0.94;
    snarkPulseEmeraldMat.opacity = frame.snarkBeamIntensity * 0.94;

    for (let i = 0; i < snarkBeams.length; i++) {
      const b = snarkBeams[i];
      b.outer.visible = showSnark;
      b.inner.visible = showSnark;
      if (!showSnark) continue;
      const lp = leafPositions.get(b.leafId) ?? _vFallbackLeaf;
      _vStart.set(lp.x, lp.y + 0.2, lp.z);
      const pulseThick = 0.62 + 0.24 * Math.sin(simElapsed * 5.2 + i * 1.3);
      orientCylinderBetween(
        b.outer,
        _vStart,
        rootPosition,
        pulseThick * (0.55 + 0.32 * frame.snarkBeamIntensity)
      );
      orientCylinderBetween(b.inner, _vStart, rootPosition, 0.78 + 0.2 * frame.snarkBeamIntensity);
    }

    consoleRootBeam.visible = showSnark;
    if (showSnark) {
      orientCylinderBetween(consoleRootBeam, _vConsoleDeck, rootPosition, 0.85);
    }

    for (let i = 0; i < snarkPulses.length; i++) {
      const p = snarkPulses[i];
      p.mesh.visible = showSnark;
      if (!showSnark) continue;
      const leafId = WITNESS_TARGET_LEAF_IDS[p.leafIndex];
      const lp = leafPositions.get(leafId) ?? _vFallbackLeaf;
      const prog = (simElapsed * 0.68 + p.phaseOffset) % 1;
      _vStart.set(lp.x, lp.y + 0.25, lp.z);
      p.mesh.position.lerpVectors(_vStart, rootPosition, prog);
      p.mesh.rotation.y = simElapsed * 4.2 + i;
      p.mesh.scale.setScalar(0.72 + 0.48 * Math.sin(prog * Math.PI));
    }

    // 6. Tamper-Attempt Rejection Shield & Mismatch Alert Telemetry
    const showTamper = frame.tamperAlertIntensity > 0.05;
    tamperGroup.visible = showTamper;
    tamperAlertLink.visible = showTamper;

    if (showTamper) {
      const strobe = 0.72 + 0.28 * Math.sin(simElapsed * 11.5);
      tamperGroup.position.set(tamperTargetPos.x, tamperTargetPos.y, tamperTargetPos.z);
      tamperAuraMat.opacity = frame.tamperAlertIntensity * 0.56 * strobe;
      tamperLeafAura.rotation.y = simElapsed * 3.2;
      tamperLeafAura.scale.setScalar(0.95 + 0.16 * strobe);

      shieldDomeMat.opacity = frame.tamperAlertIntensity * 0.42;
      shieldDome.rotation.y = -simElapsed * 1.4;
      shieldDome.rotation.x = Math.sin(simElapsed * 2.0) * 0.2;

      const sweepY = 0.05 + (0.5 + 0.5 * Math.sin(simElapsed * 6.4)) * 1.45;
      shieldSweepRing.position.y = sweepY;
      shieldRingMat.opacity = frame.tamperAlertIntensity * 0.92;

      laserConeMat.opacity = frame.tamperAlertIntensity * 0.34 * strobe;
      laserSweepCone.rotation.y = simElapsed * 4.5;

      _vTarget.set(tamperTargetPos.x, tamperTargetPos.y + 0.85, tamperTargetPos.z);
      orientCylinderBetween(tamperAlertLink, _vTarget, _vConsoleDeck, 1.0 + 0.3 * strobe);
    }

    // 7. Emerald Mathematical Solvency Crown above Sovereign Root
    const crownVis = frame.solvencyCrownIntensity > 0.04;
    crownGroup.visible = crownVis;
    const crownScale = 0.45 + 0.62 * frame.solvencyCrownIntensity;
    crownGroup.position.set(
      rootPosition.x,
      rootPosition.y + 0.86 + Math.sin(simElapsed * 1.8) * 0.08,
      rootPosition.z
    );
    crownGroup.scale.setScalar(crownScale);
    crownGroup.rotation.y = simElapsed * 0.62;
    crownCenterDiamond.rotation.y = -simElapsed * 1.85;
    crownEmeraldMat.opacity = Math.min(1, 0.28 + frame.solvencyCrownIntensity * 0.72);
    crownEmeraldMat.emissiveIntensity = 0.65 + frame.solvencyCrownIntensity * 1.25;
    crownHaloMat.opacity = frame.solvencyCrownIntensity * 0.72;

    const showSolvencyBeams = frame.solvencyCrownIntensity > 0.45;
    solvencyToConsoleBeam.visible = showSolvencyBeams;
    solvencyToCapsuleBeam.visible = showSolvencyBeams;
    solvencyBeamMat.opacity = Math.max(0, (frame.solvencyCrownIntensity - 0.4) * 1.15);
    if (showSolvencyBeams) {
      _vStart.set(rootPosition.x, rootPosition.y + 1.25, rootPosition.z);
      orientCylinderBetween(solvencyToConsoleBeam, _vStart, _vConsoleDeck, 1.1);
      orientCylinderBetween(solvencyToCapsuleBeam, _vStart, _vCapsuleCore, 1.1);
    }
  };

  const setLightingMode = (mode: VaultLightingMode) => {
    const isDay = mode === "daylight";
    obsidianMetalMat.color.set(isDay ? "#334155" : "#1b2434");
    darkAnodizedMat.color.set(isDay ? "#1e293b" : "#111827");
    brassMat.emissiveIntensity = isDay ? 0.16 : 0.28;
    burnishedGoldMat.emissiveIntensity = isDay ? 0.14 : 0.25;
  };

  const dispose = () => {
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
    for (let i = 0; i < textures.length; i++) {
      textures[i].dispose();
    }
  };

  return {
    group,
    update,
    setLightingMode,
    dispose,
  };
}
