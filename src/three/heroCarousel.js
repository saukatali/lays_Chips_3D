import * as THREE from 'three';
import { FLAVORS } from '../data/flavors.js';
import { createBagFactory } from './bag.js';
import { getStoryEntryPose } from './storyScene.js';
import { sceneState } from './sceneState.js';

/**
 * Shortest signed circular distance in [-N/2, N/2]
 */
function wrapOffset(diff, total) {
  let d = ((diff % total) + total) % total;
  if (d > total / 2) d -= total;
  return d;
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createHeroCarousel(packTextures, bumpMap) {
  const root = new THREE.Group();
  const bagFactory = createBagFactory(bumpMap);
  const count = FLAVORS.length;

  const bags = FLAVORS.map((flavor, idx) => {
    const tex = packTextures[idx];
    const bagObj = bagFactory.createBagMesh(tex, {
      withShadow: true,
      flavorIndex: idx,
    });

    // Dramatic 3D sweep vector per bag for Phase D staggered arc entrance
    const rel = wrapOffset(idx - sceneState.activeFlavorIndex, count);
    const absRel = Math.abs(rel);
    const isCenterInit = absRel < 0.35;
    const entryOffset = isCenterInit
      ? new THREE.Vector3(0, -0.35, -3.4)
      : new THREE.Vector3(
          rel * 0.45,
          -0.65 - absRel * 0.25,
          -3.6 - absRel * 0.85
        );
    const entryRot = isCenterInit
      ? new THREE.Euler(0.18, 0, 0)
      : new THREE.Euler(
          0.22 + (idx % 2 === 0 ? -0.14 : 0.14),
          rel * -0.52,
          rel * -0.32
        );

    bagObj.group.visible = false;
    root.add(bagObj.group);

    return {
      ...bagObj,
      index: idx,
      flavor,
      entryOffset,
      entryRot,
      pos: new THREE.Vector3(0, -3, -2),
      rot: new THREE.Euler(0, 0, 0),
      scale: 0.001,
      lastOffset: 0,
    };
  });

  let zoomAmount = 0;

  function computeArcPose(offset, aspect, elapsed, isCenter, reducedMotion) {
    const isNarrow = aspect < 0.85;
    const isTablet = aspect >= 0.85 && aspect < 1.15;
    const motion = reducedMotion ? 0 : 1;

    const arcRadiusX = isNarrow
      ? 2.85
      : isTablet
      ? 3.75
      : THREE.MathUtils.clamp(aspect * 2.85, 3.8, 4.75);

    const stepAngle = isNarrow ? 0.56 : 0.43;
    const theta = offset * stepAngle;
    const absOff = Math.abs(offset);

    let x = Math.sin(theta) * arcRadiusX;
    let y = (isNarrow ? 0.22 : 0.24) - Math.pow(absOff, 1.2) * (isNarrow ? 0.11 : 0.14);
    let z = (isNarrow ? 0.25 : 0.45) - Math.pow(absOff, 1.28) * (isNarrow ? 0.92 : 0.68);

    let rotZ = -offset * (isNarrow ? 0.055 : 0.068);
    let rotY = -offset * 0.16;
    let rotX = 0;

    const centerScale = isNarrow ? 0.96 : isTablet ? 1.04 : 1.12;
    let targetScale = Math.max(0.46, centerScale - absOff * (isNarrow ? 0.21 : 0.17));

    if (motion > 0) {
      y += Math.sin(elapsed * 1.45 + offset * 0.9) * 0.035;
      rotY += Math.sin(elapsed * 0.9 + offset) * 0.03;
    }

    if (isCenter) {
      const pointerTiltY = sceneState.pointerSmoothX * 0.22 * motion;
      const pointerTiltX = -sceneState.pointerSmoothY * 0.12 * motion;

      if (zoomAmount > 0.01) {
        x = THREE.MathUtils.lerp(x, 0, zoomAmount);
        y = THREE.MathUtils.lerp(y, isNarrow ? 0.14 : 0.08, zoomAmount);
        z = THREE.MathUtils.lerp(z, isNarrow ? 1.7 : 2.1, zoomAmount);
        targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 1.18 : 1.38, zoomAmount);
        rotZ = THREE.MathUtils.lerp(rotZ, 0, zoomAmount);
        rotY = THREE.MathUtils.lerp(rotY, sceneState.zoomSpinY + pointerTiltY, zoomAmount);
        rotX = THREE.MathUtils.lerp(rotX, sceneState.zoomSpinX + pointerTiltX, zoomAmount);
      } else {
        rotY += pointerTiltY;
        rotX += pointerTiltX;
      }
    } else if (zoomAmount > 0.01) {
      z -= zoomAmount * 1.5;
      targetScale *= 1 - zoomAmount * 0.18;
    }

    return { x, y, z, rotX, rotY, rotZ, scale: targetScale, absOff };
  }

  function update(dt, elapsed) {
    const {
      preloaderPhase,
      heroBagEnter,
      heroHandoffProgress,
      stormWeight,
      isReducedMotion,
    } = sceneState;

    const handoffDone = heroHandoffProgress >= 0.92 || stormWeight > 0.02;
    const canShow =
      (preloaderPhase === 'reveal' || preloaderPhase === 'done') && !handoffDone;

    if (!canShow || heroBagEnter <= 0.01) {
      root.visible = false;
      return;
    }

    root.visible = true;

    const zoomTarget = sceneState.isHeroZoomed && heroHandoffProgress < 0.08 ? 1 : 0;
    const zoomDamp = isReducedMotion ? 1 : 1 - Math.exp(-7 * dt);
    zoomAmount += (zoomTarget - zoomAmount) * zoomDamp;

    const aspect = sceneState.viewportWidth / Math.max(sceneState.viewportHeight, 1);
    const storyPose = getStoryEntryPose(aspect);
    const activeFloat = sceneState.activeFlavorIndex + sceneState.carouselDragOffset;
    const poseDamp = isReducedMotion ? 1 : 1 - Math.exp(-11 * dt);

    if (heroHandoffProgress > 0.05 && sceneState.carouselDragOffset !== 0) {
      sceneState.carouselDragOffset = 0;
    }

    // Continuous Hero -> Inside scroll curves:
    // Flanking bags exit across p=[0..0.58]; active bag glides smoothly to Inside Ch 01 across p=[0.06..0.92]
    const handoffP = THREE.MathUtils.clamp(heroHandoffProgress, 0, 1);
    const sideExit = smoothstep(0.0, 0.56, handoffP);
    const centerGlide = smoothstep(0.06, 0.92, handoffP);

    for (let i = 0; i < bags.length; i++) {
      const b = bags[i];
      const offset = wrapOffset(i - activeFloat, count);
      const absOff = Math.abs(offset);

      const maxVisibleOffset = aspect < 0.85 ? 2.6 : 3.55;
      if (absOff > maxVisibleOffset) {
        b.group.visible = false;
        b.pos.set(Math.sign(offset || 1) * 5.2, -0.4, -3.5);
        b.scale = 0.001;
        continue;
      }

      const isCenterBag = i === sceneState.activeFlavorIndex;
      const isCenterFocused =
        isCenterBag && Math.abs(sceneState.carouselDragOffset) < 0.35;

      // Phase D Staggered Timing: Active flavor enters first (delay=0), flanking pairs follow
      let localEnter = 1;
      if (preloaderPhase === 'reveal') {
        const staggerDelay = isReducedMotion
          ? 0
          : isCenterBag
          ? 0
          : Math.min(0.42, absOff * 0.12);
        localEnter = THREE.MathUtils.clamp(
          (heroBagEnter - staggerDelay) / Math.max(0.18, 1 - staggerDelay),
          0,
          1
        );
      }

      if (localEnter <= 0.01) {
        b.group.visible = false;
        continue;
      }

      b.group.visible = true;

      const enterEased = 1 - Math.pow(1 - localEnter, 3);
      const scatterAmount = 1 - enterEased;
      const prominencePop =
        preloaderPhase === 'reveal' && isCenterBag && !isReducedMotion
          ? 1 + Math.sin(localEnter * Math.PI) * 0.065
          : 1;

      const target = computeArcPose(
        offset,
        aspect,
        elapsed,
        isCenterFocused,
        isReducedMotion
      );

      let goalX = target.x + b.entryOffset.x * scatterAmount;
      let goalY = target.y + b.entryOffset.y * scatterAmount;
      let goalZ = target.z + b.entryOffset.z * scatterAmount;
      let goalRotX = target.rotX + b.entryRot.x * scatterAmount;
      let goalRotY = target.rotY + b.entryRot.y * scatterAmount;
      let goalRotZ = target.rotZ + b.entryRot.z * scatterAmount;
      let goalScale = target.scale * (0.3 + 0.7 * enterEased) * prominencePop;
      let shadowAlpha = (1 - absOff * 0.42) * 0.72 * enterEased * (1 - zoomAmount * 0.5);

      if (handoffP > 0.005) {
        if (isCenterBag) {
          // Active packet smoothly glides directly into Inside Story Ch 01 pose with 0 scale drop
          goalX = THREE.MathUtils.lerp(goalX, storyPose.x, centerGlide);
          goalY = THREE.MathUtils.lerp(goalY, storyPose.y, centerGlide);
          goalZ = THREE.MathUtils.lerp(goalZ, storyPose.z, centerGlide);
          goalRotX = THREE.MathUtils.lerp(goalRotX, storyPose.rotX, centerGlide);
          goalRotY = THREE.MathUtils.lerp(goalRotY, storyPose.rotY, centerGlide);
          goalRotZ = THREE.MathUtils.lerp(goalRotZ, storyPose.rotZ, centerGlide);
          goalScale = THREE.MathUtils.lerp(goalScale, storyPose.scale, centerGlide);
          shadowAlpha *= 1 - centerGlide;
        } else {
          // Flanking bags peel gracefully outward & back into depth
          const dir = Math.sign(offset || 1);
          goalX += dir * sideExit * 1.55;
          goalY += sideExit * 0.45;
          goalZ -= sideExit * 2.55;
          goalRotY -= dir * sideExit * 0.35;
          goalScale *= Math.max(0.001, 1 - sideExit * 0.92);
          shadowAlpha *= Math.max(0, 1 - sideExit * 1.35);
          if (sideExit >= 0.97) {
            b.group.visible = false;
          }
        }
      }

      if (preloaderPhase === 'reveal' || handoffP > 0.01) {
        // Direct synchronized placement during Phase D intro and scroll handoff
        b.pos.set(goalX, goalY, goalZ);
        b.rot.set(goalRotX, goalRotY, goalRotZ);
        b.scale = goalScale;
      } else {
        b.pos.x += (goalX - b.pos.x) * poseDamp;
        b.pos.y += (goalY - b.pos.y) * poseDamp;
        b.pos.z += (goalZ - b.pos.z) * poseDamp;
        b.rot.x += (goalRotX - b.rot.x) * poseDamp;
        b.rot.y += (goalRotY - b.rot.y) * poseDamp;
        b.rot.z += (goalRotZ - b.rot.z) * poseDamp;
        b.scale += (goalScale - b.scale) * poseDamp;
      }

      b.group.position.copy(b.pos);
      b.group.rotation.copy(b.rot);
      b.group.scale.setScalar(Math.max(0.001, b.scale));

      if (b.shadowMesh) {
        b.shadowMesh.material.opacity = Math.max(0, shadowAlpha);
      }

      b.lastOffset = offset;
    }
  }

  function getInteractiveMeshes() {
    return bags.filter((b) => b.group.visible).map((b) => b.mesh);
  }

  function resetIntro() {
    zoomAmount = 0;
  }

  function dispose() {
    bags.forEach((b) => b.dispose());
    bagFactory.dispose();
  }

  return {
    root,
    bags,
    update,
    getInteractiveMeshes,
    resetIntro,
    dispose,
  };
}
