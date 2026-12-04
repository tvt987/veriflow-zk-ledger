import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  InclusionProof,
  MerkleSumNode,
  MerkleSumTreeSnapshot,
  VerificationReport,
  collectPathNodeIds,
  formatCompactUsd,
  shortHash,
} from "../engines/zkLedgerEngine";
import { Dictionary } from "../i18n/translations";
import {
  FpsTelemetryAccumulator,
  clampFrameDelta,
  disposeThreeSceneResources,
  expDampAlpha,
} from "../utils/studioMotion";

export type VaultCameraMode = "PYRAMID" | "AUDIT PATH" | "TOP";

const CAMERA_PRESETS: Record<VaultCameraMode, { radius: number; y: number; lookY: number }> = {
  PYRAMID: { radius: 14.5, y: 8.4, lookY: 3.0 },
  "AUDIT PATH": { radius: 11.4, y: 6.2, lookY: 3.2 },
  TOP: { radius: 0.8, y: 17.5, lookY: 2.2 },
};

interface MerkleVault3DProps {
  tree: MerkleSumTreeSnapshot;
  proof: InclusionProof;
  verification: VerificationReport;
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  cameraMode: VaultCameraMode;
  onCameraModeChange: (mode: VaultCameraMode) => void;
  compromisedNodeIds: readonly string[];
  activeAttackLabel: string | null;
  t: Dictionary;
  isPaused?: boolean;
  onTogglePause?: () => void;
  cameraResetSeq?: number;
  onResetCamera?: () => void;
  locale?: "en" | "vi";
}

interface NodePosition3D {
  node: MerkleSumNode;
  pos: THREE.Vector3;
}

function computePyramidPositions(tree: MerkleSumTreeSnapshot): Map<string, NodePosition3D> {
  const map = new Map<string, NodePosition3D>();
  const spacing = 2.65;
  const levelHeight = 1.48;

  const leaves = tree.levels[0];
  const gridDim = Math.round(Math.sqrt(leaves.length));
  const isSquare = gridDim * gridDim === leaves.length;

  leaves.forEach((leaf, idx) => {
    let x = 0;
    let z = 0;
    if (isSquare && leaves.length === 16) {
      // Exact 2D Morton Z-order so every binary pair is spatially adjacent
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
    map.set(leaf.id, { node: leaf, pos: new THREE.Vector3(x, 0.45, z) });
  });

  for (let lvl = 1; lvl < tree.levels.length; lvl++) {
    const levelNodes = tree.levels[lvl];
    levelNodes.forEach((node, idx) => {
      const leftPos = map.get(`L${lvl - 1}-${idx * 2}`)?.pos ?? new THREE.Vector3();
      const rightPos = map.get(`L${lvl - 1}-${idx * 2 + 1}`)?.pos ?? new THREE.Vector3();
      const mid = new THREE.Vector3()
        .addVectors(leftPos, rightPos)
        .multiplyScalar(0.5);
      mid.y = 0.45 + lvl * levelHeight;
      map.set(node.id, { node, pos: mid });
    });
  }

  return map;
}

function checkWebGLSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export const MerkleVault3D: React.FC<MerkleVault3DProps> = ({
  tree,
  proof,
  verification,
  selectedUserId,
  onSelectUser,
  cameraMode,
  onCameraModeChange,
  compromisedNodeIds,
  activeAttackLabel,
  t,
  isPaused = false,
  onTogglePause,
  cameraResetSeq = 0,
  onResetCamera,
  locale = "en",
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const syncLoopRef = useRef<(() => void) | null>(null);
  const resetOrbitRef = useRef<(() => void) | null>(null);
  const [webglOk, setWebglOk] = useState<boolean>(() => checkWebGLSupport());
  const [hoveredInfo, setHoveredInfo] = useState<{
    userId: string;
    label: string;
    balance: string;
    hash: string;
  } | null>(null);

  const onSelectRef = useRef(onSelectUser);
  onSelectRef.current = onSelectUser;

  const cameraModeRef = useRef<VaultCameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;

  const isPausedRef = useRef<boolean>(isPaused);
  isPausedRef.current = isPaused;

  useEffect(() => {
    syncLoopRef.current?.();
  }, [isPaused]);

  useEffect(() => {
    if (cameraResetSeq > 0) {
      resetOrbitRef.current?.();
    }
  }, [cameraResetSeq]);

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

  const activeLeafAzimuth = useMemo(() => {
    const positions = computePyramidPositions(tree);
    const leafPos = positions.get(`L0-${proof.leafIndex}`)?.pos;
    if (!leafPos) return 0.78;
    return Math.atan2(leafPos.x, leafPos.z);
  }, [tree, proof.leafIndex]);

  const activeAzimuthRef = useRef(activeLeafAzimuth);
  activeAzimuthRef.current = activeLeafAzimuth;

  useEffect(() => {
    if (!webglOk) return;
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      setWebglOk(false);
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5f2eb);
    scene.fog = new THREE.Fog(0xf5f2eb, 18, 36);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(9.8, 8.6, 10.6);

    // Architectural daylight illumination
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe7dfd1, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.15);
    keyLight.position.set(10, 16, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9ece5, 0.55);
    rimLight.position.set(-10, 9, -8);
    scene.add(rimLight);

    // Architectural floor drafting grid & brass plinth rings
    const gridHelper = new THREE.GridHelper(18, 18, 0xcbc4b7, 0xe2ddd3);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    const plinthGeo = new THREE.BoxGeometry(10.8, 0.16, 10.8);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xebe6dc,
      roughness: 0.85,
      metalness: 0.05,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.y = -0.08;
    scene.add(plinthMesh);

    const plinthEdgeGeo = new THREE.EdgesGeometry(plinthGeo);
    const plinthEdgeMat = new THREE.LineBasicMaterial({ color: 0xc2bab0 });
    const plinthWire = new THREE.LineSegments(plinthEdgeGeo, plinthEdgeMat);
    plinthWire.position.y = -0.08;
    scene.add(plinthWire);

    const positions = computePyramidPositions(tree);
    const maxBalance = Math.max(
      1,
      ...tree.accounts.map((a) => Math.abs(a.balanceCents))
    );

    const clickableMeshes: THREE.Mesh[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [plinthGeo, plinthEdgeGeo];
    const disposableMaterials: THREE.Material[] = [plinthMat, plinthEdgeMat];
    const pulsingMeshes: { mesh: THREE.Mesh; baseScale: number }[] = [];

    const accountMap = new Map(tree.accounts.map((a) => [a.userId, a]));

    // Build all tier nodes
    const rootNodeId = `L${tree.depth}-0`;
    let rootWorldPos = new THREE.Vector3(0, 6.4, 0);

    positions.forEach(({ node, pos }) => {
      const isRoot = node.id === rootNodeId;
      const isOnPath = pathNodeSet.has(node.id);
      const isSibling = siblingNodeSet.has(node.id);
      const isCompromised = node.isTampered || compromisedSet.has(node.id);

      let colorHex = 0xa9a399;
      let emissiveHex = 0x000000;
      let emissiveIntensity = 0;

      if (isBreach && (isCompromised || isOnPath || isRoot)) {
        colorHex = 0xbe123c;
        emissiveHex = 0x9f1239;
        emissiveIntensity = isRoot || node.level === 0 ? 0.45 : 0.32;
      } else if (isOnPath) {
        colorHex = isRoot ? 0x0f4c3a : 0x146c53;
        emissiveHex = 0x0f4c3a;
        emissiveIntensity = isRoot ? 0.35 : 0.25;
      } else if (isSibling) {
        colorHex = 0xb45309;
        emissiveHex = 0x92400e;
        emissiveIntensity = 0.22;
      } else if (node.level === 0) {
        colorHex = 0xdad5cb;
      } else {
        colorHex = 0xc5bfb3;
      }

      let geo: THREE.BufferGeometry;
      if (isRoot) {
        geo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
        rootWorldPos = pos.clone();
      } else if (node.level === 0) {
        const heightScale = 0.36 + 0.56 * (Math.abs(node.sumCents) / maxBalance);
        geo = new THREE.BoxGeometry(0.95, heightScale, 0.95);
      } else {
        const size = 0.44 + node.level * 0.1;
        geo = new THREE.OctahedronGeometry(size, 0);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity,
        roughness: isRoot ? 0.24 : 0.38,
        metalness: isRoot ? 0.32 : 0.14,
      });

      const mesh = new THREE.Mesh(geo, mat);
      if (node.level === 0) {
        const h = (geo as THREE.BoxGeometry).parameters.height;
        mesh.position.set(pos.x, h / 2 + 0.02, pos.z);
      } else {
        mesh.position.copy(pos);
      }

      // Crisp architectural outline edges
      const edgeGeo = new THREE.EdgesGeometry(geo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: isBreach && (isCompromised || isOnPath)
          ? 0x7f1d1d
          : isOnPath
          ? 0x063628
          : isSibling
          ? 0x78350f
          : 0x878177,
        transparent: true,
        opacity: isOnPath || isSibling || isRoot ? 0.9 : 0.42,
      });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      mesh.add(edges);

      if (node.level === 0 && node.userId) {
        mesh.userData = {
          userId: node.userId,
          nodeId: node.id,
          sumCents: node.sumCents,
          hash: node.hash,
          institutionName: accountMap.get(node.userId)?.institutionName ?? node.userId,
        };
        clickableMeshes.push(mesh);
      }

      if (isBreach && (isCompromised || isOnPath)) {
        pulsingMeshes.push({ mesh, baseScale: 1 });
      } else if (isOnPath && node.level === 0) {
        pulsingMeshes.push({ mesh, baseScale: 1 });
      }

      scene.add(mesh);
      disposableGeometries.push(geo, edgeGeo);
      disposableMaterials.push(mat, edgeMat);
    });

    // Sovereign Root Cube Gyroscopic Brass Rings
    const ringGeo1 = new THREE.TorusGeometry(1.18, 0.028, 12, 64);
    const ringGeo2 = new THREE.TorusGeometry(1.42, 0.02, 12, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: isBreach ? 0xbe123c : 0xb45309,
      emissive: isBreach ? 0x9f1239 : 0x78350f,
      emissiveIntensity: isBreach ? 0.45 : 0.18,
      metalness: 0.65,
      roughness: 0.28,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat);
    ring1.position.copy(rootWorldPos);
    const ring2 = new THREE.Mesh(ringGeo2, ringMat);
    ring2.position.copy(rootWorldPos);
    ring2.rotation.x = Math.PI / 2;
    scene.add(ring1, ring2);
    disposableGeometries.push(ringGeo1, ringGeo2);
    disposableMaterials.push(ringMat);

    // Tree edges & glowing verification path tubes
    const beamSegments: { start: THREE.Vector3; end: THREE.Vector3 }[] = [];
    for (let lvl = 1; lvl < tree.levels.length; lvl++) {
      const levelNodes = tree.levels[lvl];
      levelNodes.forEach((parent, idx) => {
        const pPos = positions.get(parent.id)!.pos;
        const leftId = `L${lvl - 1}-${idx * 2}`;
        const rightId = `L${lvl - 1}-${idx * 2 + 1}`;
        [leftId, rightId].forEach((childId) => {
          const cPos = positions.get(childId)!.pos;
          const bothOnPath = pathNodeSet.has(parent.id) && pathNodeSet.has(childId);
          const isSiblingEdge = pathNodeSet.has(parent.id) && siblingNodeSet.has(childId);

          if (bothOnPath) {
            const curve = new THREE.LineCurve3(cPos, pPos);
            const tubeGeo = new THREE.TubeGeometry(curve, 1, 0.068, 8, false);
            const tubeMat = new THREE.MeshStandardMaterial({
              color: isBreach ? 0xbe123c : 0x0f765a,
              emissive: isBreach ? 0xbe123c : 0x0f4c3a,
              emissiveIntensity: 0.65,
              roughness: 0.25,
            });
            scene.add(new THREE.Mesh(tubeGeo, tubeMat));
            disposableGeometries.push(tubeGeo);
            disposableMaterials.push(tubeMat);
            beamSegments.push({ start: cPos.clone(), end: pPos.clone() });
          } else if (isSiblingEdge) {
            const curve = new THREE.LineCurve3(cPos, pPos);
            const tubeGeo = new THREE.TubeGeometry(curve, 1, 0.032, 6, false);
            const tubeMat = new THREE.MeshStandardMaterial({
              color: 0xb45309,
              emissive: 0x92400e,
              emissiveIntensity: 0.25,
              transparent: true,
              opacity: 0.85,
            });
            scene.add(new THREE.Mesh(tubeGeo, tubeMat));
            disposableGeometries.push(tubeGeo);
            disposableMaterials.push(tubeMat);
          } else {
            const lineGeo = new THREE.BufferGeometry().setFromPoints([cPos, pPos]);
            const lineMat = new THREE.LineBasicMaterial({
              color: 0xc2bbb0,
              transparent: true,
              opacity: 0.45,
            });
            scene.add(new THREE.Line(lineGeo, lineMat));
            disposableGeometries.push(lineGeo);
            disposableMaterials.push(lineMat);
          }
        });
      });
    }

    // Animated verification pulse spheres climbing Leaf -> Root along beamSegments
    const pulseGeo = new THREE.SphereGeometry(0.14, 16, 16);
    const pulseMat = new THREE.MeshStandardMaterial({
      color: isBreach ? 0xff2e63 : 0x10b981,
      emissive: isBreach ? 0xbe123c : 0x059669,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    const pulseOrbs = [0, 0.33, 0.66].map((phase) => {
      const orb = new THREE.Mesh(pulseGeo, pulseMat);
      scene.add(orb);
      return { orb, phase };
    });
    disposableGeometries.push(pulseGeo);
    disposableMaterials.push(pulseMat);

    // Interactive orbit drag + raycast picking
    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let userYawOffset = 0;
    let userPitchOffset = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const updateNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (isDragging) {
        const dx = ev.clientX - pointerDownX;
        const dy = ev.clientY - pointerDownY;
        userYawOffset -= dx * 0.007;
        userPitchOffset = Math.max(-0.42, Math.min(0.42, userPitchOffset + dy * 0.005));
        pointerDownX = ev.clientX;
        pointerDownY = ev.clientY;
        return;
      }

      updateNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        renderer.domElement.style.cursor = "pointer";
        setHoveredInfo({
          userId: data.userId,
          label: data.institutionName,
          balance: formatCompactUsd(data.sumCents),
          hash: shortHash(data.hash, 8, 6),
        });
      } else {
        renderer.domElement.style.cursor = "grab";
        setHoveredInfo(null);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
      isDragging = false;
      if (moved < 5) {
        updateNdc(ev);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0) {
          const pickedUserId = hits[0].object.userData.userId as string | undefined;
          if (pickedUserId) {
            onSelectRef.current(pickedUserId);
          }
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(240, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const targetLook = new THREE.Vector3(0, 3.1, 0);
    const desiredLook = new THREE.Vector3(0, 3.0, 0);
    const desiredCamPos = new THREE.Vector3();
    let frameId = 0;
    let lastFrameTime = 0;
    let simElapsed = 0;
    let isTabVisible = typeof document !== "undefined" ? !document.hidden : true;
    let isInViewport = true;
    const fpsTracker = new FpsTelemetryAccumulator(500);

    const reducedMotionMq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReduced = reducedMotionMq?.matches ?? false;

    const setFpsLabel = (text: string) => {
      if (fpsPillRef.current && fpsPillRef.current.textContent !== text) {
        fpsPillRef.current.textContent = text;
      }
    };

    const shouldRun = () => isTabVisible && isInViewport && !isPausedRef.current;

    const stopLoop = () => {
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
      lastFrameTime = 0;
      fpsTracker.reset(0);
      setFpsLabel(isPausedRef.current ? "PAUSED | 0.0 ms" : "IDLE | 0.0 ms");
    };

    const animate = (now: number) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }
      frameId = requestAnimationFrame(animate);
      const dt = lastFrameTime > 0 ? Math.min(clampFrameDelta(now, lastFrameTime, 0.05), 0.05) : 0;
      lastFrameTime = now;

      const sample = fpsTracker.recordFrame(now);
      if (sample) {
        setFpsLabel(prefersReduced ? `REDUCED | ${sample.frameMs.toFixed(1)} ms` : sample.label);
      }

      if (!prefersReduced) {
        simElapsed += dt;
      }
      const elapsedSec = simElapsed;

      ring1.rotation.y = elapsedSec * 0.6;
      ring1.rotation.x = Math.sin(elapsedSec * 0.45) * 0.35;
      ring2.rotation.z = -elapsedSec * 0.45;
      ring2.rotation.y = elapsedSec * 0.22;

      const pulseFactor = prefersReduced
        ? 1
        : isBreach
        ? 1 + Math.sin(elapsedSec * 7.5) * 0.08
        : 1 + Math.sin(elapsedSec * 3.0) * 0.035;
      for (const item of pulsingMeshes) {
        item.mesh.scale.setScalar(item.baseScale * pulseFactor);
      }

      if (beamSegments.length > 0) {
        const speed = isBreach ? 0.95 : 0.48;
        pulseOrbs.forEach(({ orb, phase }) => {
          const progress = (((elapsedSec * speed + phase) % 1) + 1) % 1;
          const scaled = progress * beamSegments.length;
          const segIdx = Math.max(0, Math.min(beamSegments.length - 1, Math.floor(scaled)));
          const localT = Math.max(0, Math.min(1, scaled - segIdx));
          const seg = beamSegments[segIdx];
          if (seg) {
            orb.position.lerpVectors(seg.start, seg.end, localT);
          }
        });
      }

      const mode = cameraModeRef.current;
      const preset = CAMERA_PRESETS[mode];
      const camAlpha = dt > 0 ? expDampAlpha(6.0, dt) : 0.1;

      if (mode === "TOP") {
        const yaw = userYawOffset;
        desiredCamPos.set(Math.sin(yaw) * preset.radius, preset.y, Math.cos(yaw) * preset.radius);
        desiredLook.set(0, preset.lookY, 0);
      } else if (mode === "AUDIT PATH") {
        const angle = activeAzimuthRef.current + 0.42 + userYawOffset;
        const y = preset.y + userPitchOffset * 5;
        desiredCamPos.set(Math.sin(angle) * preset.radius, y, Math.cos(angle) * preset.radius);
        desiredLook.set(0, preset.lookY, 0);
      } else {
        const autoYaw =
          0.72 + (prefersReduced ? 0 : Math.sin(elapsedSec * 0.18) * 0.22) + userYawOffset;
        const y = preset.y + userPitchOffset * 6;
        desiredCamPos.set(Math.sin(autoYaw) * preset.radius, y, Math.cos(autoYaw) * preset.radius);
        desiredLook.set(0, preset.lookY, 0);
      }

      targetLook.lerp(desiredLook, camAlpha);
      camera.position.lerp(desiredCamPos, camAlpha);
      camera.lookAt(targetLook);
      renderer.render(scene, camera);
    };

    const startLoop = () => {
      if (frameId !== 0 || !shouldRun()) return;
      lastFrameTime = 0;
      fpsTracker.reset(0);
      frameId = requestAnimationFrame(animate);
    };

    syncLoopRef.current = () => {
      if (shouldRun()) {
        startLoop();
      } else {
        stopLoop();
        renderer.render(scene, camera);
      }
    };

    resetOrbitRef.current = () => {
      userYawOffset = 0;
      userPitchOffset = 0;
      if (!shouldRun()) {
        const preset = CAMERA_PRESETS[cameraModeRef.current];
        camera.position.set(Math.sin(0.72) * preset.radius, preset.y, Math.cos(0.72) * preset.radius);
        targetLook.set(0, preset.lookY, 0);
        camera.lookAt(targetLook);
        renderer.render(scene, camera);
      }
    };

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) {
        startLoop();
      } else {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
    };
    reducedMotionMq?.addEventListener?.("change", onReducedMotionChange);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries.some(
                (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.05
              );
              isInViewport = visible;
              if (visible) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    // Render immediate first frame and kick off visibility/viewport-guarded rAF loop
    camera.lookAt(targetLook);
    renderer.render(scene, camera);
    if (shouldRun()) {
      startLoop();
    } else {
      stopLoop();
    }

    return () => {
      syncLoopRef.current = null;
      resetOrbitRef.current = null;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reducedMotionMq?.removeEventListener?.("change", onReducedMotionChange);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      disposeThreeSceneResources(scene);
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [webglOk, tree, proof, isBreach, pathNodeSet, siblingNodeSet, compromisedSet]);

  return (
    <div className="vault-viewport-wrap">
      {webglOk ? (
        <div
          ref={hostRef}
          className="vault-canvas-host"
          aria-label="Interactive 3D Merkle Sum Tree Solvency Vault"
        />
      ) : (
        <FallbackSvgPyramid
          tree={tree}
          pathNodeSet={pathNodeSet}
          siblingNodeSet={siblingNodeSet}
          isBreach={isBreach}
          onSelectUser={onSelectUser}
        />
      )}

      <div className="vault-overlay-top">
        <div className="vault-hud-box vault-hud-info">
          <div className="card-kicker">{t.vaultKicker}</div>
          <div className="mono" style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>
            {t.vaultActivePath}: {selectedUserId} &rarr; ROOT ({tree.depth} {t.hopsUnit})
          </div>
          <div className="mono vault-hud-hint" style={{ fontSize: 10, color: "var(--ink-muted)", marginTop: 2 }}>
            {hoveredInfo
              ? `${t.vaultInspectPrefix} ${hoveredInfo.userId} | ${hoveredInfo.label} | ${hoveredInfo.balance} | ${hoveredInfo.hash}`
              : t.vaultHint}
          </div>
        </div>

        <div className="vault-hud-box vault-hud-cam">
          <div className="btn-row">
            <span
              className={`fps-telemetry-pill mono ${isPaused ? "paused" : ""}`}
              title={locale === "vi" ? "Tần số khung hình 3D trực tiếp" : "Live 3D Frame Telemetry"}
            >
              <span className="fps-dot" aria-hidden="true" />
              <span ref={fpsPillRef}>{isPaused ? "PAUSED | 0.0 ms" : "60 FPS | 16.7 ms"}</span>
            </span>
            {(["PYRAMID", "AUDIT PATH", "TOP"] as VaultCameraMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm ${cameraMode === mode ? "active" : ""}`}
                onClick={() => onCameraModeChange(mode)}
              >
                {mode}
              </button>
            ))}
            {onTogglePause && (
              <button
                type="button"
                className={`btn btn-sm ${isPaused ? "btn-brass" : ""}`}
                onClick={onTogglePause}
                title="Space"
                aria-pressed={isPaused}
              >
                {isPaused ? (locale === "vi" ? "CHẠY" : "PLAY") : locale === "vi" ? "DỪNG" : "PAUSE"}
              </button>
            )}
            {onResetCamera && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={onResetCamera}
                title="R"
              >
                {locale === "vi" ? "ĐẶT LẠI" : "RESET"}
              </button>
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

      <div className="vault-overlay-bottom">
        <div className="vault-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: isBreach ? "#be123c" : "#0f4c3a" }} />
            {isBreach ? t.vaultLegendCompromised : t.vaultLegendBeam}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#b45309" }} />
            {t.vaultLegendSiblings(proof.siblings.length)}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "#d6d3cd" }} />
            {t.vaultLegendOpaque}
          </span>
        </div>

        <div className="vault-hud-box vault-root-pill mono" style={{ fontSize: 10, padding: "5px 10px" }}>
          ROOT: {shortHash(tree.rootHash, 10, 6)}
        </div>
      </div>
    </div>
  );
};

interface FallbackProps {
  tree: MerkleSumTreeSnapshot;
  pathNodeSet: Set<string>;
  siblingNodeSet: Set<string>;
  isBreach: boolean;
  onSelectUser: (userId: string) => void;
}

const FallbackSvgPyramid: React.FC<FallbackProps> = ({
  tree,
  pathNodeSet,
  siblingNodeSet,
  isBreach,
  onSelectUser,
}) => {
  const width = 820;
  const height = 430;
  const levelGap = 76;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: "100%", height: "100%", display: "block", background: "#f5f2eb" }}
      aria-label="2D Fallback Merkle Sum Pyramid"
    >
      {tree.levels.map((nodes, lvl) => {
        const y = height - 54 - lvl * levelGap;
        const stepX = (width - 80) / nodes.length;
        return nodes.map((node, idx) => {
          const cx = 40 + stepX * (idx + 0.5);
          const onPath = pathNodeSet.has(node.id);
          const isSib = siblingNodeSet.has(node.id);
          const fill =
            isBreach && (onPath || node.isTampered)
              ? "#be123c"
              : onPath
              ? "#0f4c3a"
              : isSib
              ? "#b45309"
              : "#c7c1b6";
          return (
            <g
              key={node.id}
              style={{ cursor: node.userId ? "pointer" : "default" }}
              onClick={() => node.userId && onSelectUser(node.userId)}
            >
              <rect
                x={cx - (lvl === tree.depth ? 18 : 11)}
                y={y - 11}
                width={lvl === tree.depth ? 36 : 22}
                height={22}
                fill={fill}
                stroke="#141917"
                strokeWidth={0.8}
              />
              {lvl === 0 && (
                <text
                  x={cx}
                  y={y + 24}
                  textAnchor="middle"
                  fontSize={8}
                  fontFamily="JetBrains Mono, monospace"
                  fill="#434b47"
                >
                  {idx + 1}
                </text>
              )}
            </g>
          );
        });
      })}
    </svg>
  );
};

export default MerkleVault3D;
