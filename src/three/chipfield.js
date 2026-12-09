import * as THREE from 'three';

function posMod(n, m) {
  return ((n % m) + m) % m;
}

/**
 * High-performance instanced 3D chip particle field (`THREE.InstancedMesh`).
 * Balanced particle density, natural chip proportions across depth bands,
 * continuous bidirectional scroll motion, and clear UI/header framing.
 */
export function createChipField(chipGeom, chipMat, isMobile) {
  const maxCount = isMobile ? 76 : 124;
  const storySubsetCount = isMobile ? 10 : 16;

  const instancedMesh = new THREE.InstancedMesh(chipGeom, chipMat, maxCount);
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instancedMesh.frustumCulled = false;
  instancedMesh.visible = false;

  const dummy = new THREE.Object3D();
  const seeds = [];

  for (let i = 0; i < maxCount; i++) {
    const phi = (i * 2.3999632) % (Math.PI * 2); // golden-angle distribution
    const rNorm = Math.sqrt((i + 0.5) / maxCount);

    // Stratify depth bands keeping all chips comfortably away from the camera lens (z >= 6.35)
    const layerPick = (i % 20) / 20;
    let zMin = -8.5;
    let zSpan = 5.0;
    let baseScale = 0.16 + (i % 5) * 0.03; // 0.16 .. 0.28

    if (layerPick >= 0.55 && layerPick < 0.9) {
      zMin = -3.5;
      zSpan = 3.0; // -3.5 .. -0.5
      baseScale = 0.22 + (i % 5) * 0.03; // 0.22 .. 0.34
    } else if (layerPick >= 0.9) {
      zMin = -0.5;
      zSpan = 0.95; // max z = +0.45 (>= 5.9 units from camera; no oversized close-up chips)
      baseScale = 0.26 + (i % 4) * 0.028; // 0.26 .. 0.344
    }

    const randA = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const randB = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;

    seeds.push({
      phi,
      rNorm,
      layer: layerPick >= 0.9 ? 'fg' : layerPick >= 0.55 ? 'mid' : 'bg',
      zMin,
      zSpan,
      baseX: randA,
      baseY: randB,
      depthOffset: i / maxCount,
      scale: baseScale,
      fallSpeed: 0.24 + (i % 5) * 0.08,
      orbitSpeed: (0.16 + (i % 6) * 0.045) * (i % 2 === 0 ? 1 : -1),
      spinX: ((i % 7) - 3) * 0.3,
      spinY: ((i % 5) - 2) * 0.34,
      spinZ: ((i % 4) - 1.5) * 0.24,
      phase: i * 0.71,
    });
  }

  function update(
    dt,
    elapsed,
    insideWeight,
    stormWeight,
    stormProgress,
    aspect,
    pointerX,
    pointerY,
    reducedMotion
  ) {
    const activity = Math.max(insideWeight, stormWeight);
    if (activity < 0.02) {
      instancedMesh.visible = false;
      return;
    }

    instancedMesh.visible = true;
    const motion = reducedMotion ? 0 : 1;
    const isNarrow = aspect < 0.85;
    const xSpread = isNarrow ? 3.0 : THREE.MathUtils.clamp(aspect * 3.5, 4.0, 6.6);
    const ySpread = isNarrow ? 4.6 : 3.8;

    for (let i = 0; i < maxCount; i++) {
      const s = seeds[i];

      if (i >= storySubsetCount && stormWeight < 0.03) {
        dummy.position.set(0, 0, -50);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        instancedMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      // 1. Inside ambient floating chips (keep away from left headline and top header)
      const storyAngle = s.phi + elapsed * 0.11 * s.orbitSpeed * motion;
      const storyRadius = (2.15 + s.rNorm * 2.9) * (isNarrow ? 0.68 : 1);
      const storyX = Math.cos(storyAngle) * storyRadius + pointerX * 0.16 * motion;
      const storyRawY =
        posMod(s.baseY * 7.4 + elapsed * 0.17 * s.fallSpeed * motion + 3.7, 7.4) -
        3.7 +
        pointerY * 0.1 * motion;
      const storyY = Math.min(storyRawY, 1.8);
      const storyZ = -3.9 + s.depthOffset * 2.6;

      // 2. Refined Chip Storm: wide viewport dispersion & natural continuous fall
      const swirlAngle =
        s.phi + elapsed * s.orbitSpeed * 0.55 * motion + stormProgress * 2.2;
      const minR = s.layer === 'fg' ? 2.15 : 0.85;
      const radius = (minR + s.rNorm * xSpread) * (0.92 + Math.sin(stormProgress * Math.PI) * 0.18);

      const fallSpan = 9.2;
      const wrappedY =
        posMod(
          s.baseY * fallSpan - elapsed * s.fallSpeed * 0.9 * motion - stormProgress * 4.0,
          fallSpan
        ) -
        fallSpan * 0.5;

      const stormX =
        Math.cos(swirlAngle) * radius +
        Math.sin(elapsed * 0.42 + s.phase) * 0.2 * motion +
        pointerX * 0.22 * motion;
      let stormY =
        wrappedY * (ySpread / 4.2) + Math.sin(swirlAngle * 1.2) * 0.32;

      // Keep foreground chips clear of the top header band and center AIR DROP HUD
      if (s.layer === 'fg') {
        if (stormY > 1.28) stormY = 1.28 - (stormY - 1.28);
        if (stormY < -1.75) stormY = -1.75 + (-1.75 - stormY);
      }

      const zCycle = posMod(s.baseX + stormProgress * 0.65 + elapsed * 0.04 * motion, 1);
      const stormZ = s.zMin + zCycle * s.zSpan;

      dummy.position.set(
        THREE.MathUtils.lerp(storyX, stormX, stormWeight),
        THREE.MathUtils.lerp(storyY, stormY, stormWeight),
        THREE.MathUtils.lerp(storyZ, stormZ, stormWeight)
      );

      const spinTime = elapsed * (0.48 + stormWeight * 0.8) * motion + s.phase;
      dummy.rotation.set(
        spinTime * s.spinX,
        spinTime * s.spinY,
        spinTime * s.spinZ
      );

      // Gentle entrance and bell modulation without any threshold snap
      const bell = Math.sin(THREE.MathUtils.clamp(stormProgress, 0, 1) * Math.PI) * 0.4 + 0.6;
      const stormEdgeFade = THREE.MathUtils.lerp(
        1,
        bell,
        THREE.MathUtils.smoothstep(stormWeight, 0, 0.4)
      );
      const activeScale =
        i < storySubsetCount
          ? Math.max(insideWeight * 0.72, stormWeight * stormEdgeFade)
          : stormWeight * stormEdgeFade;

      const finalScale = Math.max(
        0.0001,
        s.scale * activeScale * (isNarrow ? 0.78 : 1)
      );
      dummy.scale.setScalar(finalScale);
      dummy.updateMatrix();
      instancedMesh.setMatrixAt(i, dummy.matrix);
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    instancedMesh.dispose();
  }

  return {
    root: instancedMesh,
    update,
    dispose,
  };
}
