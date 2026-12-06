import * as THREE from "three";
import type { ZkChoreographyFrame } from "../engines/zkActivityDirector";
import type { VaultLightingMode } from "../components/zkStageMaterials";

export interface LivingZkAuditorActorsHandle {
  readonly group: THREE.Group;
  update(
    simElapsed: number,
    dt: number,
    frame: ZkChoreographyFrame,
    leafPositions: ReadonlyMap<string, THREE.Vector3>,
    rootPosition: THREE.Vector3
  ): void;
  setLightingMode(mode: VaultLightingMode): void;
  dispose(): void;
}

const AUDITOR_POS = new THREE.Vector3(5.56, 0.2, -0.35);
const CONSOLE_POS = new THREE.Vector3(5.14, 0.2, 0.86);
const CAPSULE_POS = new THREE.Vector3(-2.3, 0.2, 4.98);
const DEFAULT_TAMPER_LEAF_ID = "L0-14";
const WITNESS_TARGET_LEAF_IDS = ["L0-11", "L0-14", "L0-15", "L0-13"] as const;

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
        ? { bg: "#0c141d", accent: "#f59e0b", secondary: "#22d3ee", badge: "02 // SNARK PROVE" }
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

    // Outer frame border
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 300);

    // Header bar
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
    ctx.fillText("GROTH16 / PLONK", 484, 44);
    ctx.textAlign = "left";

    // Headline telemetry
    const headline =
      mode === 0
        ? "PEDERSEN BLINDING ACTIVE"
        : mode === 1
        ? "BN254 PAIRING PROVER: 192 B"
        : mode === 2
        ? "MERKLE MISMATCH CAUGHT <2MS"
        : "RESERVES >= LIABILITIES OK";
    const subline =
      mode === 0
        ? "CLIENT BALANCES: SEALED (0 DATA LEAK)"
        : mode === 1
        ? "R1CS CONSTRAINTS: 240G POSEIDON2 VERIFIED"
        : mode === 2
        ? "FORGED LEAF L0-14 QUARANTINED BY SHIELD"
        : "SOVEREIGN ROOT LOCKED · 100.0% SOLVENT";

    ctx.font = "bold 24px Consolas, monospace";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(headline, 28, 102);

    ctx.font = "15px Consolas, monospace";
    ctx.fillStyle = palette.secondary;
    ctx.fillText(subline, 28, 128);

    // Graphic bars / circuit visualization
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
        mode === 2 && (i === 2 || i === 4) ? "#ef4444" : i % 2 === 0 ? palette.accent : palette.secondary;
      ctx.fillRect(bx, by, 38, bh);

      ctx.strokeStyle = "rgba(248, 250, 252, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, 154, 38, 96);
    }

    // Footer status strip
    ctx.fillStyle = palette.accent;
    ctx.fillRect(28, 268, 456, 26);
    ctx.font = "bold 15px Consolas, monospace";
    ctx.fillStyle = mode === 2 ? "#ffffff" : "#051018";
    const footerText =
      mode === 0
        ? "WITNESS COMMITMENT HASH: 0x9A4F..E21C  |  ZERO KNOWLEDGE"
        : mode === 1
        ? "e(A,B) = e(alpha,beta) * e(L,gamma) * e(C,delta)  |  PASS"
        : mode === 2
        ? "TRAP STATUS: REJECTED  |  AMBER SWEEP LOCKED ON L0-14"
        : "MATHEMATICAL PROOF CROWN SEALED  |  0 BYTES EXPOSED";
    ctx.fillText(footerText, 38, 286);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createLivingZkAuditorActors(): LivingZkAuditorActorsHandle {
  const group = new THREE.Group();
  group.name = "LivingZkAuditorActors";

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

  // Shared Architectural Materials (ZERO PointLights — PBR + emissive accents)
  const platinumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.26,
      metalness: 0.86,
    })
  );
  const obsidianMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f5c85c",
      emissive: "#925e09",
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.92,
    })
  );

  // =========================================================================
  // 1. SCULPTED 3D ZERO-KNOWLEDGE CRYPTOGRAPHY AUDITOR
  // =========================================================================
  const auditorStation = new THREE.Group();
  auditorStation.position.copy(AUDITOR_POS);
  group.add(auditorStation);

  // Grounded Audit Dais (seated 100% inside the circular stone plinth rim r <= 6.55)
  const daisBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.76, 0.86, 0.24, 8)),
    obsidianMetalMat
  );
  daisBase.position.y = 0.12;
  daisBase.castShadow = true;
  daisBase.receiveShadow = true;
  auditorStation.add(daisBase);

  const daisRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.78, 0.028, 10, 32)),
    goldMat
  );
  daisRim.rotation.x = Math.PI / 2;
  daisRim.position.y = 0.238;
  auditorStation.add(daisRim);

  const daisGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const daisGlowRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.88, 0.99, 32)),
    daisGlowMat
  );
  daisGlowRing.rotation.x = -Math.PI / 2;
  daisGlowRing.position.y = 0.015;
  auditorStation.add(daisGlowRing);

  // Auditor character root standing squarely on dais top (y = 0.24)
  const auditorRoot = new THREE.Group();
  auditorRoot.position.y = 0.24;
  // Turn 3/4 toward front-camera & console so open smiling face is clearly lit & readable!
  auditorRoot.rotation.y = 0.28;
  auditorStation.add(auditorRoot);

  const coatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#1e4444",
      emissive: "#0b2222",
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.12,
    })
  );
  const lapelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#2b5e5c",
      roughness: 0.42,
      metalness: 0.18,
    })
  );
  const ivoryShirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f8f4ea",
      emissive: "#3b352a",
      emissiveIntensity: 0.14,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const tieMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#0f766e",
      emissive: "#064e3b",
      emissiveIntensity: 0.2,
      roughness: 0.4,
      metalness: 0.16,
    })
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#2a374b",
      emissive: "#0f172a",
      emissiveIntensity: 0.16,
      roughness: 0.58,
      metalness: 0.08,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#141a26",
      roughness: 0.28,
      metalness: 0.24,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f4c6a4",
      emissive: "#4a2414",
      emissiveIntensity: 0.16,
      roughness: 0.54,
      metalness: 0.02,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#241b17",
      roughness: 0.65,
      metalness: 0.06,
    })
  );
  const scleraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      emissive: "#e2e8f0",
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.0,
    })
  );
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#1d4ed8",
      emissive: "#1e3a8a",
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.1,
    })
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({ color: "#050811" })
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: "#ffffff" })
  );
  const smileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#c86b60",
      emissive: "#5c211b",
      emissiveIntensity: 0.22,
      roughness: 0.45,
    })
  );

  // Legs & polished shoes grounded cleanly at y=0
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.145, 0.09, 0.27));
  const calfGeo = trackGeo(new THREE.CylinderGeometry(0.084, 0.072, 0.46, 12));
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.106, 0.088, 0.44, 12));

  for (const side of [-1, 1] as const) {
    const legX = side * 0.125;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(legX, 0.045, 0.045);
    shoe.castShadow = true;
    auditorRoot.add(shoe);

    const calf = new THREE.Mesh(calfGeo, trouserMat);
    calf.position.set(legX, 0.31, 0);
    calf.castShadow = true;
    auditorRoot.add(calf);

    const thigh = new THREE.Mesh(thighGeo, trouserMat);
    thigh.position.set(legX, 0.72, 0);
    thigh.castShadow = true;
    auditorRoot.add(thigh);
  }

  // Upper body breathing group
  const upperBody = new THREE.Group();
  upperBody.position.y = 0.94;
  auditorRoot.add(upperBody);

  // Tailored slate-emerald coat skirt + torso
  const coatSkirt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.27, 0.34, 16)),
    coatMat
  );
  coatSkirt.scale.set(1.05, 1, 0.72);
  coatSkirt.position.y = -0.02;
  coatSkirt.castShadow = true;
  upperBody.add(coatSkirt);

  const coatTorso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.215, 0.64, 18)),
    coatMat
  );
  coatTorso.scale.set(1.06, 1, 0.68);
  coatTorso.position.y = 0.38;
  coatTorso.castShadow = true;
  upperBody.add(coatTorso);

  // Crisp ivory shirt front V-insert + collar + emerald tie + gold tie bar
  const shirtFront = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.115, 0.075, 0.38, 12)),
    ivoryShirtMat
  );
  shirtFront.scale.set(1.0, 1, 0.45);
  shirtFront.position.set(0, 0.49, 0.142);
  upperBody.add(shirtFront);

  const shirtCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.095, 0.024, 8, 18)),
    ivoryShirtMat
  );
  shirtCollar.rotation.x = Math.PI / 2;
  shirtCollar.position.set(0, 0.695, 0.01);
  upperBody.add(shirtCollar);

  const tieMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.056, 0.32, 0.024)),
    tieMat
  );
  tieMesh.position.set(0, 0.48, 0.185);
  upperBody.add(tieMesh);

  const tieClip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.018, 0.032)),
    goldMat
  );
  tieClip.position.set(0, 0.47, 0.192);
  upperBody.add(tieClip);

  // Tailored satin lapels + brushed gold ZK audit badge
  const lapelGeo = trackGeo(new THREE.BoxGeometry(0.082, 0.36, 0.038));
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(lapelGeo, lapelMat);
    lapel.position.set(side * 0.112, 0.49, 0.17);
    lapel.rotation.z = side * 0.24;
    lapel.rotation.y = side * -0.18;
    upperBody.add(lapel);
  }

  const badgePin = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.036, 0)),
    goldMat
  );
  badgePin.scale.set(1, 1, 0.35);
  badgePin.position.set(0.16, 0.54, 0.195);
  upperBody.add(badgePin);

  // Shoulders
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.105, 14, 12));
  const leftShoulderCap = new THREE.Mesh(shoulderGeo, coatMat);
  leftShoulderCap.position.set(-0.305, 0.62, 0);
  const rightShoulderCap = new THREE.Mesh(shoulderGeo, coatMat);
  rightShoulderCap.position.set(0.305, 0.62, 0);
  upperBody.add(leftShoulderCap, rightShoulderCap);

  // Articulated Left Arm (inspecting / gesturing toward SNARK Console)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 0.62, 0);
  upperBody.add(leftArmPivot);

  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.062, 0.34, 12));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.048, 0.32, 12));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.056, 12, 10));

  const leftUpperArm = new THREE.Mesh(upperArmGeo, coatMat);
  leftUpperArm.position.set(0, -0.16, 0.02);
  leftUpperArm.rotation.x = -0.35;
  leftUpperArm.rotation.z = -0.16;
  leftUpperArm.castShadow = true;
  leftArmPivot.add(leftUpperArm);

  const leftForearmPivot = new THREE.Group();
  leftForearmPivot.position.set(-0.04, -0.31, 0.11);
  leftArmPivot.add(leftForearmPivot);

  const leftForearm = new THREE.Mesh(forearmGeo, coatMat);
  leftForearm.position.set(0.02, -0.04, 0.14);
  leftForearm.rotation.x = Math.PI / 2 - 0.28;
  leftForearm.castShadow = true;
  leftForearmPivot.add(leftForearm);

  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.scale.set(0.92, 0.72, 1.15);
  leftHand.position.set(0.03, -0.07, 0.30);
  leftForearmPivot.add(leftHand);

  // Articulated Right Arm holding the Glowing Cryptographic Verification Key!
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 0.62, 0);
  upperBody.add(rightArmPivot);

  const rightUpperArm = new THREE.Mesh(upperArmGeo, coatMat);
  rightUpperArm.position.set(0, -0.16, 0.04);
  rightUpperArm.rotation.x = -0.42;
  rightUpperArm.rotation.z = 0.14;
  rightUpperArm.castShadow = true;
  rightArmPivot.add(rightUpperArm);

  const rightForearmPivot = new THREE.Group();
  rightForearmPivot.position.set(0.04, -0.31, 0.13);
  rightArmPivot.add(rightForearmPivot);

  const rightForearm = new THREE.Mesh(forearmGeo, coatMat);
  rightForearm.position.set(-0.01, 0.04, 0.14);
  rightForearm.rotation.x = Math.PI / 2 + 0.32;
  rightForearm.castShadow = true;
  rightForearmPivot.add(rightForearm);

  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.scale.set(0.92, 0.75, 1.12);
  rightHand.position.set(-0.02, 0.10, 0.29);
  rightForearmPivot.add(rightHand);

  // Glowing Cryptographic Verification Key held in Auditor's right hand
  const keyGroup = new THREE.Group();
  keyGroup.position.set(-0.02, 0.14, 0.33);
  keyGroup.rotation.x = 0.28;
  rightForearmPivot.add(keyGroup);

  const keyShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.28, 8)),
    goldMat
  );
  keyShaft.position.y = 0.08;
  keyGroup.add(keyShaft);

  const keyRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.068, 0.014, 10, 20)),
    goldMat
  );
  keyRing.position.y = -0.08;
  keyGroup.add(keyRing);

  const keyCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#22d3ee",
      emissiveIntensity: 1.4,
      roughness: 0.12,
      metalness: 0.2,
    })
  );
  const keyCrystal = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.095, 0)),
    keyCrystalMat
  );
  keyCrystal.scale.set(0.82, 1.45, 0.82);
  keyCrystal.position.y = 0.28;
  keyGroup.add(keyCrystal);

  const keyHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#67e8f9",
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const keyHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.145, 0.016, 8, 24)),
    keyHaloMat
  );
  keyHalo.position.y = 0.28;
  keyGroup.add(keyHalo);

  // Sculpted Neck & Expressive Open Smiling 3D Head (HAIR STRICTLY BACK-TILTED!)
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.072, 0.082, 0.16, 12)),
    skinMat
  );
  neck.position.set(0, 0.74, 0);
  upperBody.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0.01);
  upperBody.add(headPivot);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.205, 24, 18)),
    skinMat
  );
  cranium.scale.set(0.95, 1.08, 0.98);
  cranium.castShadow = true;
  headPivot.add(cranium);

  // Ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.032, 10, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.15, 0.72);
    ear.position.set(side * 0.186, -0.01, -0.015);
    headPivot.add(ear);
  }

  // Hair cap STRICTLY back-tilted (thetaLength <= 0.46*PI, rotation.x = -0.58, z = -0.062)
  // Guarantees 100% open forehead, brows, eyes, specs, nose, and smiling mouth at +Z!
  const hairCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.216, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)),
    hairMat
  );
  hairCap.scale.set(0.97, 1.04, 1.0);
  hairCap.position.set(0, 0.036, -0.062);
  hairCap.rotation.x = -0.58;
  headPivot.add(hairCap);

  const hairBackVolume = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.184, 16, 12)),
    hairMat
  );
  hairBackVolume.scale.set(0.96, 1.02, 0.85);
  hairBackVolume.position.set(0, -0.025, -0.095);
  headPivot.add(hairBackVolume);

  const sideLockGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 8));
  for (const side of [-1, 1] as const) {
    const sideLock = new THREE.Mesh(sideLockGeo, hairMat);
    sideLock.scale.set(0.65, 1.55, 0.95);
    sideLock.position.set(side * 0.172, 0.02, -0.055);
    headPivot.add(sideLock);
  }

  // Distinct 3D Eyes (White Sclera + Deep Iris + Pupil + Bright Catchlight + Blinking Eyelid)
  const scleraGeo = trackGeo(new THREE.SphereGeometry(0.032, 14, 10));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.019, 12, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.011, 10, 8));
  const catchGeo = trackGeo(new THREE.SphereGeometry(0.0068, 8, 6));
  const lidGeo = trackGeo(new THREE.SphereGeometry(0.0345, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48));
  const browGeo = trackGeo(new THREE.TorusGeometry(0.038, 0.0085, 8, 14, Math.PI * 0.72));
  const specRimGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.0055, 10, 24));
  const specArmGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.21, 6));

  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const ex = side * 0.068;
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, 0.022, 0.176);
    headPivot.add(eyeGroup);

    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.05, 0.95, 0.78);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.position.set(0, 0, 0.019);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1.0, 1.0, 0.55);
    pupil.position.set(0, 0, 0.025);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(0.009, 0.01, 0.029);
    eyeGroup.add(catchlight);

    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.scale.set(1.06, 0.22, 0.86);
    lid.position.set(0, 0.012, 0.002);
    eyeGroup.add(lid);
    eyelids.push(lid);

    // Arched expressive eyebrow
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, 0.062, 0.184);
    brow.rotation.z = Math.PI * 0.14 + side * -0.08;
    headPivot.add(brow);

    // Brushed-gold spectacle open rim + temple arm
    const specRim = new THREE.Mesh(specRimGeo, goldMat);
    specRim.position.set(ex, 0.022, 0.205);
    headPivot.add(specRim);

    const specArm = new THREE.Mesh(specArmGeo, goldMat);
    specArm.rotation.x = Math.PI / 2;
    specArm.position.set(side * 0.125, 0.024, 0.105);
    headPivot.add(specArm);
  }

  // Spectacle nose bridge
  const specBridge = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.036, 6)),
    goldMat
  );
  specBridge.rotation.z = Math.PI / 2;
  specBridge.position.set(0, 0.028, 0.208);
  headPivot.add(specBridge);

  // Sculpted nose
  const nose = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.022, 0.056, 8)),
    skinMat
  );
  nose.position.set(0, -0.014, 0.204);
  nose.rotation.x = Math.PI * 0.42;
  headPivot.add(nose);

  // Warm open smiling mouth (curved UPWARD)
  const smileArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.044, 0.0105, 8, 18, Math.PI * 0.78)),
    smileMat
  );
  smileArc.position.set(0, -0.062, 0.180);
  smileArc.rotation.z = Math.PI + Math.PI * 0.11;
  headPivot.add(smileArc);

  const smileHighlight = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.036, 0.005, 6, 14, Math.PI * 0.62)),
    ivoryShirtMat
  );
  smileHighlight.position.set(0, -0.062, 0.174);
  smileHighlight.rotation.z = Math.PI + Math.PI * 0.19;
  headPivot.add(smileHighlight);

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
  consoleColumn.castShadow = true;
  consoleGroup.add(consoleColumn);

  const consoleTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.08, 0.48)),
    platinumMat
  );
  consoleTrim.position.y = 1.06;
  consoleGroup.add(consoleTrim);

  // Ergonomic angled deck + glowing key dock
  const consoleDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.12, 0.68)),
    obsidianMetalMat
  );
  consoleDeck.position.set(0, 1.14, 0.08);
  consoleDeck.rotation.x = 0.24;
  consoleDeck.castShadow = true;
  consoleGroup.add(consoleDeck);

  const consoleStatusStripMat = trackMat(
    new THREE.MeshBasicMaterial({ color: "#38bdf8" })
  );
  const consoleStatusStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.06, 0.032, 0.045)),
    consoleStatusStripMat
  );
  consoleStatusStrip.position.set(0, 1.14, 0.41);
  consoleGroup.add(consoleStatusStrip);

  // Illuminated angled holographic screen frame + 4 pre-baked CanvasTextures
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
  screenBezel.castShadow = true;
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

  // Floating holographic BN254 pairing ring + top optical transceiver above the console
  const consoleTransceiver = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 0.14, 10)),
    goldMat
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
    trackGeo(new THREE.TorusGeometry(0.32, 0.018, 10, 32)),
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
    trackGeo(new THREE.TorusGeometry(0.7, 0.032, 10, 32)),
    goldMat
  );
  capsuleCollar.rotation.x = Math.PI / 2;
  capsuleCollar.position.y = 0.26;
  capsuleStation.add(capsuleCollar);

  // 3 sculpted brushed-platinum containment struts cradling the floating witness sphere
  const strutGeo = trackGeo(new THREE.BoxGeometry(0.11, 1.16, 0.14));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    const strut = new THREE.Mesh(strutGeo, platinumMat);
    strut.position.set(Math.sin(a) * 0.62, 0.78, Math.cos(a) * 0.62);
    strut.rotation.y = a;
    strut.rotation.x = -0.18;
    strut.castShadow = true;
    capsuleStation.add(strut);
  }

  // Opaque Sealed Witness Sphere (zero balance data leaked!)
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
  witnessCore.castShadow = true;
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
    trackGeo(new THREE.TorusGeometry(0.78, 0.032, 12, 48)),
    goldMat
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
    trackGeo(new THREE.TorusGeometry(0.66, 0.022, 10, 40)),
    witnessGyroInnerMat
  );
  witnessGyroInner.position.y = 1.48;
  witnessGyroInner.rotation.x = Math.PI / 2.6;
  capsuleStation.add(witnessGyroInner);

  // 4 Animated Sealed Witness Orbs arcing from Witness Capsule into Merkle Leaves
  const witnessOrbGeo = trackGeo(new THREE.SphereGeometry(0.15, 16, 12));
  const witnessOrbHaloGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.02, 8, 20));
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
  // 4. ANIMATED CYAN-GOLD SNARK PROOF BEAMS & RISING PULSES
  // =========================================================================
  const unitBeamGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.088, 1, 12, 1, true));
  const snarkBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const snarkCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#22d3ee",
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const unitCoreBeamGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.036, 1, 8, 1));

  const snarkBeams = WITNESS_TARGET_LEAF_IDS.map((leafId) => {
    const outer = new THREE.Mesh(unitBeamGeo, snarkBeamMat);
    const inner = new THREE.Mesh(unitCoreBeamGeo, snarkCoreMat);
    group.add(outer, inner);
    return { leafId, outer, inner };
  });

  // Console-to-Root SNARK verification telemetry beam
  const consoleRootBeam = new THREE.Mesh(unitBeamGeo, snarkCoreMat);
  group.add(consoleRootBeam);

  // 8 Rising Golden-Cyan SNARK Proof Pulses climbing cleanly to Root
  const snarkPulseGeo = trackGeo(new THREE.OctahedronGeometry(0.17, 0));
  const snarkPulseMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fde68a",
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const snarkPulseCyanMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#22d3ee",
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const snarkPulses = Array.from({ length: 8 }, (_, idx) => {
    const mesh = new THREE.Mesh(
      snarkPulseGeo,
      idx % 2 === 0 ? snarkPulseMat : snarkPulseCyanMat
    );
    group.add(mesh);
    return {
      leafIndex: idx % WITNESS_TARGET_LEAF_IDS.length,
      phaseOffset: (idx * 0.37) % 1,
      mesh,
    };
  });

  // =========================================================================
  // 5. TAMPER-ATTEMPT REJECTION SHIELD, AUTONOMOUS AUDIT DRONE & AMBER LASER
  // =========================================================================
  const tamperGroup = new THREE.Group();
  tamperGroup.visible = false;
  group.add(tamperGroup);

  // Crimson forged-leaf warning crystal aura
  const tamperAuraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.45,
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

  // Octagonal Tamper-Attempt Rejection Shield dome
  const shieldDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.36,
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
    trackGeo(new THREE.TorusGeometry(0.95, 0.042, 10, 32)),
    shieldRingMat
  );
  shieldSweepRing.rotation.x = Math.PI / 2;
  tamperGroup.add(shieldSweepRing);

  // Amber Merkle-Mismatch Laser Sweep Cone descending from Drone onto Tampered Leaf
  const laserConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#f59e0b",
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const laserSweepCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.86, 1.95, 16, 1, true)),
    laserConeMat
  );
  laserSweepCone.position.y = 1.05;
  tamperGroup.add(laserSweepCone);

  // Amber Alert Link from Tampered Leaf back to Auditor's Console
  const tamperAlertLinkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: "#fb923c",
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const tamperAlertLink = new THREE.Mesh(unitCoreBeamGeo, tamperAlertLinkMat);
  tamperAlertLink.visible = false;
  group.add(tamperAlertLink);

  // Autonomous Zurich Hexagonal Audit Verifier Drone
  const droneGroup = new THREE.Group();
  droneGroup.position.set(-1.5, 3.1, 4.2);
  group.add(droneGroup);

  const droneHull = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.26, 0.14, 6)),
    obsidianMetalMat
  );
  droneHull.castShadow = true;
  droneGroup.add(droneHull);

  const droneCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.26, 0.09, 6)),
    goldMat
  );
  droneCap.position.y = 0.10;
  droneGroup.add(droneCap);

  const droneEyeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: "#38bdf8" })
  );
  const droneEye = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.11, 12, 10)),
    droneEyeMat
  );
  droneEye.position.y = -0.09;
  droneGroup.add(droneEye);

  const rotorGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.014, 0.045));
  const rotorArmGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6));
  const rotorRingGeo = trackGeo(new THREE.TorusGeometry(0.17, 0.014, 6, 16));
  const droneRotors: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const ax = Math.sin(a) * 0.44;
    const az = Math.cos(a) * 0.44;

    const arm = new THREE.Mesh(rotorArmGeo, platinumMat);
    arm.position.set(ax * 0.55, 0.02, az * 0.55);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = Math.atan2(ax, az) + Math.PI / 2;
    droneGroup.add(arm);

    const guard = new THREE.Mesh(rotorRingGeo, platinumMat);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(ax, 0.04, az);
    droneGroup.add(guard);

    const blade = new THREE.Mesh(rotorGeo, goldMat);
    blade.position.set(ax, 0.055, az);
    droneGroup.add(blade);
    droneRotors.push(blade);
  }

  // =========================================================================
  // 6. EMERALD MATHEMATICAL SOLVENCY CROWN (ABOVE SOVEREIGN ROOT)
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
    trackGeo(new THREE.TorusGeometry(0.92, 0.055, 12, 48)),
    goldMat
  );
  crownBaseDiadem.rotation.x = Math.PI / 2;
  crownGroup.add(crownBaseDiadem);

  const crownUpperHalo = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.028, 10, 48)),
    crownHaloMat
  );
  crownUpperHalo.rotation.x = Math.PI / 2;
  crownUpperHalo.position.y = 0.56;
  crownGroup.add(crownUpperHalo);

  // 8 Faceted Emerald Crown Spires
  const spireGeo = trackGeo(new THREE.OctahedronGeometry(0.16, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spire = new THREE.Mesh(spireGeo, crownEmeraldMat);
    spire.scale.set(0.68, i % 2 === 0 ? 2.45 : 1.75, 0.68);
    spire.position.set(Math.sin(a) * 0.92, i % 2 === 0 ? 0.34 : 0.24, Math.cos(a) * 0.92);
    crownGroup.add(spire);
  }

  // Central Floating Mathematical Q.E.D. Solvency Diamond
  const crownCenterDiamond = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.32, 0)),
    crownEmeraldMat
  );
  crownCenterDiamond.scale.set(0.88, 1.35, 0.88);
  crownCenterDiamond.position.y = 0.58;
  crownGroup.add(crownCenterDiamond);

  // Twin Emerald Solvency Confirmation Beams linking Crown to Console & Witness Capsule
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

  // Mark all actors as Hero Subjects (never vault enclosure!) so LOS remains 1.0
  markHero(group);

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS (ZERO ALLOCATIONS IN ANIMATION LOOP!)
  // =========================================================================
  const _vStart = new THREE.Vector3();
  const _vEnd = new THREE.Vector3();
  const _vMid = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vTarget = new THREE.Vector3();
  const _vDroneDesired = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _vConsoleDeck = new THREE.Vector3(CONSOLE_POS.x, CONSOLE_POS.y + 2.34, CONSOLE_POS.z - 0.12);
  const _vCapsuleCore = new THREE.Vector3(CAPSULE_POS.x, CAPSULE_POS.y + 1.48, CAPSULE_POS.z);
  const _vFallbackLeaf = new THREE.Vector3(1.31, 0.78, 3.93);
  const _quat = new THREE.Quaternion();

  let currentConsoleMode: 0 | 1 | 2 | 3 = 0;
  let smoothHeadYaw = 0;
  let smoothKeyLift = 0.3;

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

  const update = (
    simElapsed: number,
    dt: number,
    frame: ZkChoreographyFrame,
    leafPositions: ReadonlyMap<string, THREE.Vector3>,
    rootPosition: THREE.Vector3
  ) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const lerpAlpha = 1 - Math.exp(-6.5 * safeDt);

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
        : frame.phase === "tamper_trap"
        ? "#ef4444"
        : "#10b981";
    consoleStatusStripMat.color.set(phaseHex);
    consoleHoloRingMat.color.set(phaseHex);
    daisGlowMat.color.set(phaseHex);
    keyCrystalMat.color.set(phaseHex);
    keyCrystalMat.emissive.set(phaseHex);
    keyHaloMat.color.set(phaseHex);
    droneEyeMat.color.set(phaseHex);

    // 2. Smooth Organic Auditor Breathing, Blinking, Head Turn & Verification Key Motion
    const breath = Math.sin(simElapsed * 2.15);
    upperBody.position.y = 0.94 + breath * 0.014;
    upperBody.rotation.z = Math.sin(simElapsed * 1.1) * 0.018;

    smoothHeadYaw += (frame.auditorHeadYawTarget - smoothHeadYaw) * lerpAlpha;
    headPivot.rotation.y = smoothHeadYaw + Math.sin(simElapsed * 1.35) * 0.06;
    headPivot.rotation.x =
      (frame.phase === "witness_seal" ? 0.08 : frame.phase === "solvency_ok" ? -0.1 : -0.02) +
      Math.sin(simElapsed * 1.9) * 0.035;

    // Periodic natural blink (~4.2s cycle)
    const blinkCycle = simElapsed % 4.2;
    const blinkScale =
      blinkCycle > 4.02 ? 0.22 + 0.95 * Math.sin(((blinkCycle - 4.02) / 0.18) * Math.PI) : 0.22;
    for (let i = 0; i < eyelids.length; i++) {
      eyelids[i].scale.y = blinkScale;
    }

    // Left arm gently operates illuminated SNARK console
    leftArmPivot.rotation.x = -0.18 + Math.sin(simElapsed * 3.4) * 0.06;
    leftForearmPivot.rotation.x = -0.06 + Math.sin(simElapsed * 4.8) * 0.05;

    // Right arm lifts the Glowing Cryptographic Verification Key according to choreography
    smoothKeyLift += (frame.auditorKeyLift - smoothKeyLift) * lerpAlpha;
    rightArmPivot.rotation.x = -0.15 - smoothKeyLift * 0.62;
    rightArmPivot.rotation.z = 0.08 + smoothKeyLift * 0.12;
    rightForearmPivot.rotation.x = -0.12 - smoothKeyLift * 0.28;

    keyCrystal.rotation.y = simElapsed * 2.2;
    keyHalo.rotation.z = -simElapsed * 1.9;
    keyHalo.rotation.x = Math.PI / 2 + Math.sin(simElapsed * 2.6) * 0.35;
    keyCrystalMat.emissiveIntensity = 1.05 + smoothKeyLift * 0.95;

    // Console floating holographic pairing ring
    consoleHoloRing.position.y = 2.34 + Math.sin(simElapsed * 2.4) * 0.05;
    consoleHoloRing.rotation.x = Math.PI / 2.2 + Math.sin(simElapsed * 1.5) * 0.22;
    consoleHoloRing.rotation.z = simElapsed * (frame.phase === "tamper_trap" ? -3.4 : 1.4);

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
      const scalePulse = (0.75 + 0.4 * Math.sin(t * Math.PI)) * (0.55 + 0.45 * frame.witnessFlowIntensity);
      item.orbGroup.scale.setScalar(scalePulse);
      item.halo.rotation.x = simElapsed * 2.4 + i;
      item.halo.rotation.y = simElapsed * 1.8;
    }

    // 4. Golden-Cyan SNARK Proof Beams climbing Merkle Tree to Sovereign Root
    const showSnark = frame.snarkBeamIntensity > 0.05;
    snarkBeamMat.opacity = frame.snarkBeamIntensity * 0.38;
    snarkCoreMat.opacity = frame.snarkBeamIntensity * 0.82;
    snarkPulseMat.opacity = frame.snarkBeamIntensity * 0.96;
    snarkPulseCyanMat.opacity = frame.snarkBeamIntensity * 0.96;

    for (let i = 0; i < snarkBeams.length; i++) {
      const b = snarkBeams[i];
      b.outer.visible = showSnark;
      b.inner.visible = showSnark;
      if (!showSnark) continue;
      const lp = leafPositions.get(b.leafId) ?? _vFallbackLeaf;
      _vStart.set(lp.x, lp.y + 0.2, lp.z);
      const pulseThick = 0.75 + 0.35 * Math.sin(simElapsed * 5.2 + i * 1.3);
      orientCylinderBetween(b.outer, _vStart, rootPosition, pulseThick * (0.65 + 0.45 * frame.snarkBeamIntensity));
      orientCylinderBetween(b.inner, _vStart, rootPosition, 0.85 + 0.3 * frame.snarkBeamIntensity);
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
      p.mesh.scale.setScalar(0.72 + 0.52 * Math.sin(prog * Math.PI));
    }

    // 5. Tamper-Attempt Rejection Shield, Amber Merkle-Mismatch Laser & Autonomous Drone
    const tamperTargetPos = leafPositions.get(DEFAULT_TAMPER_LEAF_ID) ?? _vFallbackLeaf;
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

    // Autonomous Audit Drone smooth navigation between phases
    if (frame.droneMode === "orbit_capsule") {
      _vDroneDesired.set(
        CAPSULE_POS.x + Math.cos(simElapsed * 0.9) * 1.35,
        2.95 + Math.sin(simElapsed * 2.1) * 0.18,
        CAPSULE_POS.z + Math.sin(simElapsed * 0.9) * 1.35
      );
    } else if (frame.droneMode === "trace_snark") {
      _vDroneDesired.set(
        Math.cos(simElapsed * 1.05) * 2.6,
        3.95 + Math.sin(simElapsed * 2.3) * 0.25,
        Math.sin(simElapsed * 1.05) * 2.6
      );
    } else if (frame.droneMode === "lock_tamper") {
      _vDroneDesired.set(
        tamperTargetPos.x,
        tamperTargetPos.y + 2.12 + Math.sin(simElapsed * 4.5) * 0.06,
        tamperTargetPos.z
      );
    } else {
      _vDroneDesired.set(
        Math.cos(simElapsed * 0.85) * 2.15,
        rootPosition.y + 1.42 + Math.sin(simElapsed * 2.0) * 0.16,
        Math.sin(simElapsed * 0.85) * 2.15
      );
    }
    droneGroup.position.lerp(_vDroneDesired, Math.min(1, lerpAlpha * 1.15));
    droneGroup.rotation.y = simElapsed * 0.9;
    for (let i = 0; i < droneRotors.length; i++) {
      droneRotors[i].rotation.y = simElapsed * (i % 2 === 0 ? 22 : -22);
    }

    // 6. Emerald Mathematical Solvency Crown above Sovereign Root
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
    obsidianMetalMat.color.set(isDay ? "#334155" : "#1e293b");
    coatMat.emissiveIntensity = isDay ? 0.08 : 0.24;
    skinMat.emissiveIntensity = isDay ? 0.06 : 0.16;
    ivoryShirtMat.emissiveIntensity = isDay ? 0.05 : 0.14;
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
