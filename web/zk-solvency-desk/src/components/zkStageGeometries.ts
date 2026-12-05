import * as THREE from "three";
import { normalizeGeometryBoxUvs } from "./zkStageMaterials";

export function createChamferedSquareTerraceGeometry(
  halfSpan: number,
  chamfer: number,
  tubeRadius: number,
  tubularSegments = 64,
  radialSegments = 16
): THREE.BufferGeometry {
  const s = halfSpan;
  const k = Math.max(0.08, s - chamfer);
  const pts = [
    new THREE.Vector3(-k, 0, s),
    new THREE.Vector3(k, 0, s),
    new THREE.Vector3(s, 0, k),
    new THREE.Vector3(s, 0, -k),
    new THREE.Vector3(k, 0, -s),
    new THREE.Vector3(-k, 0, -s),
    new THREE.Vector3(-s, 0, -k),
    new THREE.Vector3(-s, 0, k),
  ];
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < pts.length; i++) {
    path.add(new THREE.LineCurve3(pts[i], pts[(i + 1) % pts.length]));
  }
  return normalizeGeometryBoxUvs(
    new THREE.TubeGeometry(path, tubularSegments, tubeRadius, radialSegments, true),
    0.55
  );
}

/**
 * Builds an 8-sided 48-facet Emerald-Cut Cryptographic Crystal Polyhedron
 * with razor-sharp flat planar facet normals and edge-bounded [0..1] UVs
 * (392 triangles = 1,176 vertices per crystal, zero spherical smoothing).
 */
export function createFacetedEmeraldCrystalGeometry(): THREE.BufferGeometry {
  const sides = 8;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const pScratchA = new THREE.Vector3();
  const pScratchB = new THREE.Vector3();
  const pScratchC = new THREE.Vector3();
  const pScratchD = new THREE.Vector3();

  const pushVertex = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => {
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, v);
  };

  const emitPlanarQuad = (
    a0: THREE.Vector3,
    a1: THREE.Vector3,
    b0: THREE.Vector3,
    b1: THREE.Vector3,
    nx: number,
    ny: number
  ) => {
    e1.subVectors(a1, a0);
    e2.subVectors(b0, a0);
    fn.crossVectors(e1, e2).normalize();

    const evalQuad = (out: THREE.Vector3, u: number, v: number) => {
      const lx = a0.x + (a1.x - a0.x) * u;
      const ly = a0.y + (a1.y - a0.y) * u;
      const lz = a0.z + (a1.z - a0.z) * u;
      const ux = b0.x + (b1.x - b0.x) * u;
      const uy = b0.y + (b1.y - b0.y) * u;
      const uz = b0.z + (b1.z - b0.z) * u;
      return out.set(lx + (ux - lx) * v, ly + (uy - ly) * v, lz + (uz - lz) * v);
    };

    for (let iy = 0; iy < ny; iy++) {
      const v0 = iy / ny;
      const v1 = (iy + 1) / ny;
      for (let ix = 0; ix < nx; ix++) {
        const u0 = ix / nx;
        const u1 = (ix + 1) / nx;
        evalQuad(pScratchA, u0, v0);
        evalQuad(pScratchB, u1, v0);
        evalQuad(pScratchC, u1, v1);
        evalQuad(pScratchD, u0, v1);

        pushVertex(pScratchA, fn, u0, v0);
        pushVertex(pScratchB, fn, u1, v0);
        pushVertex(pScratchC, fn, u1, v1);

        pushVertex(pScratchA, fn, u0, v0);
        pushVertex(pScratchC, fn, u1, v1);
        pushVertex(pScratchD, fn, u0, v1);
      }
    }
  };

  const emitPlanarTri = (
    apex: THREE.Vector3,
    baseLeft: THREE.Vector3,
    baseRight: THREE.Vector3,
    subdiv: number
  ) => {
    e1.subVectors(baseLeft, apex);
    e2.subVectors(baseRight, apex);
    fn.crossVectors(e1, e2).normalize();

    const evalTri = (out: THREE.Vector3, r: number, c: number) => {
      const tr = r / subdiv;
      const tc = c / subdiv;
      return out.set(
        apex.x + (baseLeft.x - apex.x) * tr + (baseRight.x - baseLeft.x) * tc,
        apex.y + (baseLeft.y - apex.y) * tr + (baseRight.y - baseLeft.y) * tc,
        apex.z + (baseLeft.z - apex.z) * tr + (baseRight.z - baseLeft.z) * tc
      );
    };

    const triUv = (r: number, c: number): [number, number] => [
      r === 0 ? 0.5 : c / r,
      1 - r / subdiv,
    ];

    for (let r = 0; r < subdiv; r++) {
      for (let c = 0; c <= r; c++) {
        evalTri(pScratchA, r, c);
        evalTri(pScratchB, r + 1, c);
        evalTri(pScratchC, r + 1, c + 1);
        const [ua, va] = triUv(r, c);
        const [ub, vb] = triUv(r + 1, c);
        const [uc, vc] = triUv(r + 1, c + 1);
        pushVertex(pScratchA, fn, ua, va);
        pushVertex(pScratchB, fn, ub, vb);
        pushVertex(pScratchC, fn, uc, vc);

        if (c < r) {
          evalTri(pScratchD, r, c + 1);
          const [ud, vd] = triUv(r, c + 1);
          pushVertex(pScratchA, fn, ua, va);
          pushVertex(pScratchC, fn, uc, vc);
          pushVertex(pScratchD, fn, ud, vd);
        }
      }
    }
  };

  const ringPoint = (r: number, y: number, idx: number) => {
    const angle = (idx / sides) * Math.PI * 2 + Math.PI / sides;
    return new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
  };

  const botTip = new THREE.Vector3(0, -1.0, 0);
  const topTip = new THREE.Vector3(0, 1.0, 0);

  for (let i = 0; i < sides; i++) {
    const r1a = ringPoint(0.70, -0.54, i);
    const r1b = ringPoint(0.70, -0.54, i + 1);
    const r2a = ringPoint(1.0, -0.16, i);
    const r2b = ringPoint(1.0, -0.16, i + 1);
    const r3a = ringPoint(1.0, 0.22, i);
    const r3b = ringPoint(1.0, 0.22, i + 1);
    const r4a = ringPoint(0.68, 0.64, i);
    const r4b = ringPoint(0.68, 0.64, i + 1);
    const r5a = ringPoint(0.30, 0.88, i);
    const r5b = ringPoint(0.30, 0.88, i + 1);

    emitPlanarTri(botTip, r1b, r1a, 3);
    emitPlanarQuad(r1a, r1b, r2a, r2b, 3, 2);
    emitPlanarQuad(r2a, r2b, r3a, r3b, 2, 2);
    emitPlanarQuad(r3a, r3b, r4a, r4b, 3, 2);
    emitPlanarQuad(r4a, r4b, r5a, r5b, 2, 1);
    emitPlanarTri(topTip, r5a, r5b, 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}
