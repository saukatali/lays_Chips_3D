import * as THREE from 'three';

/**
 * Generates realistic procedural golden potato chip textures:
 * - albedoMap: warm toasted golden potato surface with subtle edge browning & speckles
 * - bumpMap: delicate ridged wave + crisp potato grain
 * - roughnessMap: satin oil sheen on ridges, slightly drier edge
 */
export function createChipTextures() {
  const size = 512;

  // 1. Albedo Canvas
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  // Warm golden potato gradient from center to lightly toasted edge
  const radial = ctx.createRadialGradient(
    size * 0.48,
    size * 0.48,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.52
  );
  radial.addColorStop(0, '#f5d26b');
  radial.addColorStop(0.58, '#eac050');
  radial.addColorStop(0.84, '#d8a234');
  radial.addColorStop(1, '#b9781f');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, size, size);

  // Subtle fine ridge shading lines
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin((y / size) * Math.PI * 36) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 240, 178, ${wave * 0.09})`;
    ctx.fillRect(0, y, size, 1.5);
  }

  // Organic potato flecks and salt crystals
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.4;
    const isBlister = rand() > 0.72;
    ctx.fillStyle = isBlister
      ? `rgba(176, 108, 28, ${0.1 + rand() * 0.16})`
      : `rgba(255, 246, 204, ${0.12 + rand() * 0.18})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Bump / Ridge Map Canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ridge = Math.sin((y / size) * Math.PI * 44);
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const micro =
        Math.sin(x * 0.18 + y * 0.07) * 0.35 +
        Math.cos(x * 0.09 - y * 0.14) * 0.35;
      const val = Math.max(0, Math.min(255, Math.round(128 + ridge * 58 + micro * 28)));
      bImg.data[idx] = val;
      bImg.data[idx + 1] = val;
      bImg.data[idx + 2] = val;
      bImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);

  // 3. Roughness Map Canvas
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rGrad = rCtx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.1,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  rGrad.addColorStop(0, '#6e6e6e'); // lightly oiled sheen center
  rGrad.addColorStop(0.75, '#8c8c8c');
  rGrad.addColorStop(1, '#b5b5b5'); // crisper drier edge
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { albedoMap, bumpMap, roughnessMap };
}

/**
 * Builds an organic, saddle-warped, finely ridged 3D potato chip geometry.
 * Unlike a flat disc, vertices are shaped into a natural potato slice contour
 * with hyperbolic paraboloid curvature and subtle asymmetric edge curl.
 */
export function createPotatoChipGeometry(radialSegments = 28, ringSegments = 18) {
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  // Center vertex
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= ringSegments; r++) {
    const t = r / ringSegments;
    for (let a = 0; a <= radialSegments; a++) {
      const theta = (a / radialSegments) * Math.PI * 2;

      // Natural slightly irregular potato slice contour
      const contour =
        1 +
        0.075 * Math.cos(theta * 2 + 0.4) +
        0.045 * Math.sin(theta * 3 - 0.8) +
        0.025 * Math.cos(theta * 5 + 1.1);

      const x = Math.cos(theta) * t * 0.56 * contour;
      const y = Math.sin(theta) * t * 0.46 * contour;

      // Classic saddle warp (hyperbolic paraboloid) + subtle edge curl + micro ridges
      const saddle = 0.72 * (x * x) - 0.58 * (y * y);
      const edgeCurl = Math.pow(t, 2.4) * 0.055 * Math.sin(theta * 2.0 + 0.5);
      const ripple = Math.sin(y * 38.0) * 0.0085 * (0.4 + 0.6 * t);
      const z = saddle + edgeCurl + ripple;

      positions.push(x, y, z);
      uvs.push(x + 0.5, y + 0.5);
    }
  }

  const stride = radialSegments + 1;

  // Inner fan
  for (let a = 0; a < radialSegments; a++) {
    indices.push(0, 1 + a, 1 + a + 1);
  }

  // Outer rings
  for (let r = 1; r < ringSegments; r++) {
    const rowStart = 1 + (r - 1) * stride;
    const nextRowStart = 1 + r * stride;
    for (let a = 0; a < radialSegments; a++) {
      const i0 = rowStart + a;
      const i1 = rowStart + a + 1;
      const i2 = nextRowStart + a;
      const i3 = nextRowStart + a + 1;

      indices.push(i0, i2, i1);
      indices.push(i1, i2, i3);
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

export function createPotatoChipMaterial(textures) {
  return new THREE.MeshPhysicalMaterial({
    map: textures.albedoMap,
    bumpMap: textures.bumpMap,
    bumpScale: 0.018,
    roughnessMap: textures.roughnessMap,
    roughness: 0.56,
    metalness: 0.03,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });
}

