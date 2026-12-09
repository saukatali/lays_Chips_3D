import * as THREE from 'three';

/**
 * Builds a realistic pillow-shaped chip bag geometry with:
 * - Inflated front & back air-cushion surfaces
 * - Slightly irregular waist contour & natural foil micro-crinkles
 * - Flat heat-sealed top & bottom crimps with vertical serrated crimp waves
 * - Dual-panel UV atlas (Front: U 0..0.5, Back: U 0.5..1.0)
 */
export function createPillowBagGeometry(widthSegs = 40, heightSegs = 56) {
  const geometry = new THREE.BufferGeometry();

  const cols = widthSegs + 1;
  const rows = heightSegs + 1;
  const totalSideVerts = cols * rows;

  const positions = new Float32Array(totalSideVerts * 2 * 3);
  const uvs = new Float32Array(totalSideVerts * 2 * 2);
  const indices = [];

  const halfWidthBase = 0.72;
  const halfHeightBase = 1.06;
  const maxPillowDepth = 0.27;
  const crimpZone = 0.88;

  function computeBagPoint(uNorm, vNorm, isFront) {
    const absV = Math.abs(vNorm);

    // Slightly irregular silhouette rather than rigid rectangle
    const waistCurve =
      1.0 -
      0.04 * Math.cos(vNorm * Math.PI * 0.9) +
      0.015 * Math.sin(vNorm * 3.1);
    const x = uNorm * halfWidthBase * waistCurve;
    const y = vNorm * halfHeightBase;

    let vEnvelope = 0;
    if (absV < crimpZone) {
      const t = absV / crimpZone;
      vEnvelope = Math.pow(Math.cos(t * Math.PI * 0.5), 0.72);
    }

    const hEnvelope = Math.pow(Math.max(0, 1 - uNorm * uNorm), 0.62);

    const crinkle =
      0.0085 *
      Math.sin(uNorm * 9.0 + vNorm * 6.5) *
      vEnvelope *
      (1 - hEnvelope * 0.45);

    const crimpWave =
      absV >= crimpZone ? Math.sin(uNorm * 82.0) * 0.0065 : 0;

    const backFin =
      !isFront && absV < crimpZone && Math.abs(uNorm) < 0.045
        ? -0.016 * (1 - Math.abs(uNorm) / 0.045) * vEnvelope
        : 0;

    const baseThickness = 0.004;
    const cushion = vEnvelope * hEnvelope * maxPillowDepth;
    const zSign = isFront ? 1 : -1;
    const z = zSign * (baseThickness + cushion + crinkle) + crimpWave + backFin;

    return { x, y, z };
  }

  for (let side = 0; side < 2; side++) {
    const isFront = side === 0;
    const vertOffset = side * totalSideVerts;

    for (let r = 0; r <= heightSegs; r++) {
      const v01 = r / heightSegs;
      const vNorm = v01 * 2 - 1;

      for (let c = 0; c <= widthSegs; c++) {
        const u01 = c / widthSegs;
        const uNorm = u01 * 2 - 1;

        const pt = computeBagPoint(uNorm, vNorm, isFront);
        const vIdx = vertOffset + r * cols + c;

        positions[vIdx * 3] = pt.x;
        positions[vIdx * 3 + 1] = pt.y;
        positions[vIdx * 3 + 2] = pt.z;

        const texU = isFront ? u01 * 0.5 : 0.5 + (1 - u01) * 0.5;
        uvs[vIdx * 2] = texU;
        uvs[vIdx * 2 + 1] = v01;
      }
    }
  }

  for (let r = 0; r < heightSegs; r++) {
    for (let c = 0; c < widthSegs; c++) {
      const f0 = r * cols + c;
      const f1 = f0 + 1;
      const f2 = f0 + cols;
      const f3 = f2 + 1;
      indices.push(f0, f1, f2);
      indices.push(f1, f3, f2);

      const b0 = totalSideVerts + f0;
      const b1 = totalSideVerts + f1;
      const b2 = totalSideVerts + f2;
      const b3 = totalSideVerts + f3;
      indices.push(b0, b2, b1);
      indices.push(b1, b2, b3);
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

function createSoftShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 2, 5, 0.58)');
  grad.addColorStop(0.55, 'rgba(18, 2, 5, 0.24)');
  grad.addColorStop(1, 'rgba(18, 2, 5, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Reusable 3D bag factory sharing geometry and shadow texture across all 9 flavors.
 */
export function createBagFactory(bumpMap) {
  const sharedGeometry = createPillowBagGeometry();
  const shadowGeometry = new THREE.PlaneGeometry(1.56, 0.46);
  const shadowTexture = createSoftShadowTexture();

  function createBagMesh(packTexture, { withShadow = true, flavorIndex = 0 } = {}) {
    const group = new THREE.Group();

    const material = new THREE.MeshPhysicalMaterial({
      map: packTexture,
      bumpMap,
      bumpScale: 0.012,
      roughness: 0.34,
      metalness: 0.22,
      clearcoat: 0.38,
      clearcoatRoughness: 0.26,
      envMapIntensity: 1.15,
    });

    const mesh = new THREE.Mesh(sharedGeometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.flavorIndex = flavorIndex;
    group.add(mesh);

    let shadowMesh = null;
    if (withShadow) {
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      });
      shadowMesh = new THREE.Mesh(shadowGeometry, shadowMat);
      shadowMesh.rotation.x = -Math.PI * 0.5;
      shadowMesh.position.set(0, -1.28, 0);
      group.add(shadowMesh);
    }

    return {
      group,
      mesh,
      material,
      shadowMesh,
      dispose() {
        material.dispose();
        shadowMesh?.material?.dispose();
      },
    };
  }

  return {
    createBagMesh,
    dispose() {
      sharedGeometry.dispose();
      shadowGeometry.dispose();
      shadowTexture.dispose();
    },
  };
}

