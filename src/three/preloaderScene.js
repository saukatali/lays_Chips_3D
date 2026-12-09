import * as THREE from 'three';
import { createPotatoChipGeometry, createPotatoChipMaterial } from './chipGeometry.js';
import { sceneState } from './sceneState.js';

function createHeroShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(24, 2, 6, 0.55)');
  grad.addColorStop(0.55, 'rgba(24, 2, 6, 0.2)');
  grad.addColorStop(1, 'rgba(24, 2, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpeedGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 110, 0.65)');
  grad.addColorStop(0.45, 'rgba(255, 194, 45, 0.24)');
  grad.addColorStop(1, 'rgba(255, 168, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Cinematic 3D Intro Preloader Scene:
 * - Phase A: Layered golden ridged chips drifting across foreground, mid & deep Z planes
 * - Phase B: Camera push & curved hero chip approach with subtle optical speed glow while outer chips clear
 * - Phase C: Seamless dissolve into centered golden orb -> uniform yellow Lay's logo backdrop
 */
export function createPreloaderScene(chipTextures, isMobile) {
  const root = new THREE.Group();
  const stormGroup = new THREE.Group();
  root.add(stormGroup);

  const chipGeom = createPotatoChipGeometry(28, 18);
  const chipMat = createPotatoChipMaterial(chipTextures);

  const chipCount = isMobile ? 28 : 42;
  const outerChips = [];

  for (let i = 0; i < chipCount; i++) {
    const mesh = new THREE.Mesh(chipGeom, chipMat);
    // Golden-angle angular distribution keeps framing balanced around center without clumping
    const angle = i * 2.3999632 + (i % 3) * 0.14;
    const band = i % 3; // 0 = background deep, 1 = mid framing, 2 = foreground corridor

    let radius = 1.65 + ((i * 0.37) % 1) * 1.45;
    let baseZ = -4.8 + ((i * 0.618) % 1) * 3.8;
    let baseScale = 0.36 + (i % 4) * 0.08;
    let zDirection = -0.65;

    if (band === 0) {
      radius = 1.35 + ((i * 0.29) % 1) * 1.7;
      baseZ = -6.8 + ((i * 0.43) % 1) * 2.6;
      baseScale = 0.24 + (i % 4) * 0.06;
      zDirection = -0.55;
    } else if (band === 2) {
      radius = 2.05 + ((i * 0.41) % 1) * 1.35;
      baseZ = -1.1 + ((i * 0.71) % 1) * 2.4;
      baseScale = 0.42 + (i % 3) * 0.09;
      zDirection = 0.95; // glides gently past foreground edges toward camera
    }

    mesh.position.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius * 0.7,
      baseZ
    );
    mesh.scale.setScalar(baseScale);
    mesh.rotation.set(
      (i * 1.3) % 6.28,
      (i * 2.1) % 6.28,
      (i * 0.7) % 6.28
    );

    stormGroup.add(mesh);
    outerChips.push({
      mesh,
      angle,
      band,
      radius,
      baseZ,
      zDirection,
      baseScale,
      driftX: Math.cos(angle) * (0.26 + (i % 4) * 0.11),
      driftY: Math.sin(angle) * (0.22 + (i % 3) * 0.09),
      orbitSpeed: (0.16 + (i % 5) * 0.05) * (i % 2 === 0 ? 1 : -1),
      tiltInclination: ((i % 5) - 2) * 0.16,
      spinX: ((i % 7) - 3) * 0.36,
      spinY: ((i % 5) - 2) * 0.42,
      spinZ: ((i % 4) - 1.5) * 0.28,
      phase: i * 0.85,
    });
  }

  // Subtle single-quad additive halo for Phase B camera-rush glow (zero render-target cost)
  const speedGlowGeo = new THREE.PlaneGeometry(3.4, 3.4);
  const speedGlowTex = createSpeedGlowTexture();
  const speedGlowMat = new THREE.MeshBasicMaterial({
    map: speedGlowTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const speedGlow = new THREE.Mesh(speedGlowGeo, speedGlowMat);
  speedGlow.position.set(0, 0, -0.35);
  root.add(speedGlow);

  // Prominent Center Hero Potato Chip
  const heroChip = new THREE.Mesh(chipGeom, chipMat);
  heroChip.castShadow = false;
  heroChip.receiveShadow = false;
  heroChip.position.set(0, 0.06, -0.55);
  heroChip.rotation.set(0.22, -0.26, 1.52);
  root.add(heroChip);

  const shadowGeo = new THREE.PlaneGeometry(2.2, 0.68);
  const shadowTex = createHeroShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const heroShadow = new THREE.Mesh(shadowGeo, shadowMat);
  heroShadow.rotation.x = -Math.PI * 0.5;
  heroShadow.position.set(0, -1.62, 0.35);
  root.add(heroShadow);

  let elapsed = 0;

  function update(dt) {
    elapsed += dt;
    const {
      preloaderPhase,
      outerChipsDisperse,
      heroChipZoom,
      heroChipFade,
      pointerSmoothX,
      pointerSmoothY,
      isReducedMotion,
      viewportWidth,
      viewportHeight,
    } = sceneState;

    if (
      preloaderPhase === 'reveal' ||
      preloaderPhase === 'done' ||
      heroChipFade <= 0.01
    ) {
      root.visible = false;
      return;
    }
    root.visible = true;

    const aspect = viewportWidth / Math.max(viewportHeight, 1);
    const xFit = THREE.MathUtils.clamp(aspect * 0.82, 0.42, 1.0);
    const yFit = aspect < 0.8 ? 1.12 : 0.76;
    const motion = isReducedMotion ? 0.16 : 1;

    // Smooth deceleration/acceleration curve for Phase B dispersion
    const disperseCurve = Math.pow(THREE.MathUtils.clamp(outerChipsDisperse, 0, 1), 1.35);

    // 1. Layered outer potato chips (orbital float -> accelerated clear during camera rush)
    for (let i = 0; i < outerChips.length; i++) {
      const c = outerChips[i];
      const angle = c.angle + elapsed * c.orbitSpeed * motion;
      const expand = 1 + disperseCurve * (c.band === 2 ? 2.15 : 1.75);

      const x =
        (Math.cos(angle) * c.radius * expand + c.driftX * elapsed * 0.28 * motion) *
          xFit +
        pointerSmoothX * 0.18 * motion * (1 - disperseCurve);
      const y =
        Math.sin(angle) * c.radius * yFit * expand +
        Math.sin(elapsed * 1.15 + c.phase) * 0.15 * motion +
        c.driftY * elapsed * 0.22 * motion +
        Math.cos(angle) * c.tiltInclination +
        pointerSmoothY * 0.12 * motion * (1 - disperseCurve);
      const z =
        c.baseZ +
        elapsed * c.zDirection * 0.42 * motion +
        (c.band === 2 ? disperseCurve * 3.4 : -disperseCurve * 3.1);

      c.mesh.position.set(
        THREE.MathUtils.clamp(x, -4.6 * xFit * (1 + disperseCurve * 0.55), 4.6 * xFit * (1 + disperseCurve * 0.55)),
        THREE.MathUtils.clamp(y, -3.4 * (1 + disperseCurve * 0.4), 3.4 * (1 + disperseCurve * 0.4)),
        z
      );
      c.mesh.rotation.x += c.spinX * dt * (1 + disperseCurve * 0.5) * motion;
      c.mesh.rotation.y += c.spinY * dt * (1 + disperseCurve * 0.5) * motion;
      c.mesh.rotation.z += c.spinZ * dt * motion;

      const bandFade = Math.max(0.001, (1 - disperseCurve * 1.05) * heroChipFade);
      const scale = c.baseScale * (aspect < 0.8 ? 0.82 : 1) * bandFade;
      c.mesh.scale.setScalar(scale);
      c.mesh.visible = bandFade > 0.02;
    }

    // 2. Hero Center Golden Potato Chip (curved approach + camera rush perspective)
    const zoom = THREE.MathUtils.clamp(heroChipZoom, 0, 1);
    const baseHeroScale = aspect < 0.8 ? 0.76 : 0.94;
    const zoomTargetScale = aspect < 0.8 ? 2.45 : 2.95;
    const approachArc = Math.sin(zoom * Math.PI);

    const currentHeroScale =
      THREE.MathUtils.lerp(baseHeroScale, zoomTargetScale, zoom) *
      Math.max(0.001, heroChipFade);

    heroChip.scale.setScalar(currentHeroScale);
    heroChip.position.set(
      pointerSmoothX * 0.12 * (1 - zoom) * motion + approachArc * 0.08 * motion,
      THREE.MathUtils.lerp(0.06, 0.0, zoom) +
        Math.sin(elapsed * 1.8) * 0.04 * (1 - zoom) * motion +
        approachArc * 0.05,
      THREE.MathUtils.lerp(-0.55, 1.55, zoom)
    );

    heroChip.rotation.set(
      THREE.MathUtils.lerp(0.24, 0.06, zoom) +
        approachArc * 0.12 * motion +
        Math.sin(elapsed * 0.9) * 0.07 * motion,
      THREE.MathUtils.lerp(-0.28, 0.02, zoom) -
        approachArc * 0.24 * motion +
        Math.sin(elapsed * 0.7) * 0.12 * (1 - zoom) * motion,
      THREE.MathUtils.lerp(1.52, Math.PI * 0.5, zoom) + approachArc * 0.06 * motion
    );

    // Subtle peak-velocity speed glow behind hero chip during Phase B approach
    const velocityBell = approachArc * approachArc;
    speedGlow.position.set(heroChip.position.x, heroChip.position.y, heroChip.position.z - 0.35);
    speedGlow.scale.setScalar(THREE.MathUtils.lerp(0.9, 2.35, zoom));
    speedGlowMat.opacity = isReducedMotion ? 0 : velocityBell * 0.42 * heroChipFade;

    heroShadow.position.x = heroChip.position.x;
    heroShadow.scale.setScalar(THREE.MathUtils.lerp(0.85, 1.45, zoom));
    shadowMat.opacity = Math.max(0, 0.4 * (1 - zoom * 0.88) * heroChipFade);
  }

  function reset() {
    elapsed = 0;
    speedGlowMat.opacity = 0;
    for (let i = 0; i < outerChips.length; i++) {
      outerChips[i].mesh.visible = true;
    }
  }

  function dispose() {
    chipGeom.dispose();
    chipMat.dispose();
    speedGlowGeo.dispose();
    speedGlowMat.dispose();
    speedGlowTex.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
  }

  return {
    root,
    update,
    reset,
    dispose,
  };
}
