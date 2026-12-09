import * as THREE from 'three';
import { STORY_CHAPTERS } from '../data/storyChapters.js';
import { createBagFactory } from './bag.js';
import { sceneState } from './sceneState.js';

const _projVec = new THREE.Vector3();
const _centerVec = new THREE.Vector3();

/**
 * Chapter poses designed so:
 * - Ch 01, 03, 04 keep the front branding squarely readable (subtle <= 20 deg tilt)
 * - Ch 02 turns briskly during the chapter transition to present the back-of-pack story/facts
 * - Extreme edge-on ~90 deg stalling is avoided using plateau + brisk-transition curves
 */
export function getStoryEntryPose(aspect) {
  const isMobile = aspect < 0.85;
  const isTallPhone = aspect < 0.65;
  const isCompactDesktop = aspect >= 0.85 && aspect < 1.38;
  const desktopX = isCompactDesktop ? 1.02 : 1.38;
  const mobileY = isTallPhone ? 0.72 : 0.6;
  const mobileScale = isTallPhone ? 0.76 : 0.84;
  return {
    x: isMobile ? 0 : desktopX,
    y: isMobile ? mobileY : 0.02,
    z: isMobile ? 0.42 : 0.58,
    rotX: 0.04,
    rotY: -0.2,
    rotZ: -0.18,
    scale: isMobile ? mobileScale : isCompactDesktop ? 1.04 : 1.22,
    camZ: isMobile ? 7.25 : 6.9,
  };
}

function getChapterKeyframes(isMobile, isCompactDesktop, isTallPhone) {
  const desktopX = isCompactDesktop ? 1.02 : 1.38;
  const desktopScale = isCompactDesktop ? 1.04 : 1.22;
  const mobileY = isTallPhone ? 0.72 : 0.6;
  const mobileScale = isTallPhone ? 0.76 : 0.84;
  const mobileCamZ = 7.25;
  return [
    // Ch 01: THE BAG — subtle front-left 3/4 view
    {
      x: isMobile ? 0 : desktopX,
      y: isMobile ? mobileY : 0.02,
      z: isMobile ? 0.42 : 0.58,
      rotX: 0.04,
      rotY: -0.2,
      rotZ: -0.18,
      scale: isMobile ? mobileScale : desktopScale,
      camZ: isMobile ? mobileCamZ : 6.9,
    },
    // Ch 02: THE POTATO — crisp back-of-pack showcase (168 deg; never edge-on)
    {
      x: isMobile ? 0 : desktopX - 0.04,
      y: isMobile ? mobileY : 0.02,
      z: isMobile ? 0.4 : 0.56,
      rotX: -0.03,
      rotY: Math.PI - 0.18,
      rotZ: 0.1,
      scale: isMobile ? mobileScale : desktopScale - 0.02,
      camZ: isMobile ? 7.1 : 6.65,
    },
    // Ch 03: THE CRUNCH — subtle front-right oblique showing pillow volume & front art
    {
      x: isMobile ? 0 : desktopX,
      y: isMobile ? mobileY - 0.01 : 0.0,
      z: isMobile ? 0.48 : 0.68,
      rotX: 0.12,
      rotY: -0.32,
      rotZ: 0.1,
      scale: isMobile ? mobileScale + 0.02 : desktopScale + 0.02,
      camZ: isMobile ? 7.05 : 6.5,
    },
    // Ch 04: THE FLAVOR — front-facing proud showcase
    {
      x: isMobile ? 0 : desktopX,
      y: isMobile ? mobileY : 0.02,
      z: isMobile ? 0.46 : 0.65,
      rotX: -0.04,
      rotY: 0.16,
      rotZ: -0.08,
      scale: isMobile ? mobileScale + 0.01 : desktopScale + 0.01,
      camZ: isMobile ? 7.15 : 6.68,
    },
  ];
}

/**
 * Plateau interpolation: keeps each chapter steady on its readable pose across
 * most of the chapter scroll slice and performs a brisk smooth transition
 * across the boundary so the bag never dwells at an edge-on angle.
 */
function sampleChapterPlateau(keyframes, progress) {
  const clamped = THREE.MathUtils.clamp(progress, 0, 1);
  const segments = keyframes.length; // 4 chapters -> slices [0..0.25..0.5..0.75..1]
  const slice = 1 / segments;
  const chIdx = Math.min(segments - 1, Math.floor(clamped * segments));
  const local = (clamped - chIdx * slice) / slice; // 0..1 within current chapter

  // Transition happens only in the last 24% of chapters 0, 1, 2
  const transitionStart = 0.76;
  let nextIdx = chIdx;
  let blend = 0;

  if (chIdx < segments - 1 && local > transitionStart) {
    nextIdx = chIdx + 1;
    const raw = (local - transitionStart) / (1 - transitionStart);
    // Quintic smoothstep for brisk, silky turn past 90 deg
    blend = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
  }

  const a = keyframes[chIdx];
  const b = keyframes[nextIdx];

  return {
    x: THREE.MathUtils.lerp(a.x, b.x, blend),
    y: THREE.MathUtils.lerp(a.y, b.y, blend),
    z: THREE.MathUtils.lerp(a.z, b.z, blend),
    rotX: THREE.MathUtils.lerp(a.rotX, b.rotX, blend),
    rotY: THREE.MathUtils.lerp(a.rotY, b.rotY, blend),
    rotZ: THREE.MathUtils.lerp(a.rotZ, b.rotZ, blend),
    scale: THREE.MathUtils.lerp(a.scale, b.scale, blend),
    camZ: THREE.MathUtils.lerp(a.camZ, b.camZ, blend),
  };
}

export function createStoryScene(packTextures, bumpMap) {
  const root = new THREE.Group();
  const bagFactory = createBagFactory(bumpMap);
  const initialTex = packTextures[sceneState.activeFlavorIndex] || packTextures[0];
  const bag = bagFactory.createBagMesh(initialTex, { withShadow: false });
  root.add(bag.group);

  let currentFlavorIdx = sceneState.activeFlavorIndex;
  let hotspotRefs = [];
  let reticleRef = null;
  let lastCamZ = 7.2;

  const smoothPose = {
    x: 1.54,
    y: 0.02,
    z: 0.58,
    rotX: 0.04,
    rotY: -0.2,
    rotZ: -0.18,
    scale: 1.24,
  };

  function registerDomElements({ hotspots, reticle }) {
    hotspotRefs = hotspots || [];
    reticleRef = reticle || null;
  }

  function update(dt, elapsed, camera) {
    const insideW = sceneState.insideWeight;
    const stormW = sceneState.stormWeight;
    const handoffDone = sceneState.heroHandoffProgress >= 0.92;
    const activeInStory = handoffDone || stormW > 0.02;

    const aspect = sceneState.viewportWidth / Math.max(sceneState.viewportHeight, 1);
    const isMobile = aspect < 0.85;
    const isTallPhone = aspect < 0.65;
    const isCompactDesktop = aspect >= 0.85 && aspect < 1.38;

    // Keep smoothPose synchronized with Ch 01 entry pose before handoff finishes so switchover is pixel-exact
    if (!activeInStory || sceneState.preloaderPhase !== 'done') {
      const entry = getStoryEntryPose(aspect);
      smoothPose.x = entry.x;
      smoothPose.y = entry.y;
      smoothPose.z = entry.z;
      smoothPose.rotX = entry.rotX;
      smoothPose.rotY = entry.rotY;
      smoothPose.rotZ = entry.rotZ;
      smoothPose.scale = entry.scale;
      lastCamZ = entry.camZ;
      root.visible = false;
      if (reticleRef) reticleRef.style.opacity = '0';
      hotspotRefs.forEach((el) => {
        if (el) el.style.opacity = '0';
      });
      return { camZ: entry.camZ };
    }

    const totalWeight = Math.max(insideW, stormW * (1 - sceneState.stormProgress * 0.92));
    if (totalWeight < 0.02) {
      root.visible = false;
      lastCamZ = 7.2;
      return { camZ: 7.2 };
    }

    root.visible = true;

    if (sceneState.activeFlavorIndex !== currentFlavorIdx) {
      currentFlavorIdx = sceneState.activeFlavorIndex;
      const nextTex = packTextures[currentFlavorIdx];
      if (nextTex) {
        bag.material.map = nextTex;
        bag.material.needsUpdate = true;
      }
    }

    const motion = sceneState.isReducedMotion ? 0 : 1;

    const keyframes = getChapterKeyframes(isMobile, isCompactDesktop, isTallPhone);
    const storyTarget = sampleChapterPlateau(keyframes, sceneState.insideProgress);

    // During Chip Storm transition, bring front-facing bag smoothly center and float away cleanly
    const stormT = sceneState.stormProgress;
    const targetX = THREE.MathUtils.lerp(storyTarget.x, 0, stormW);
    const targetY = THREE.MathUtils.lerp(
      storyTarget.y,
      Math.sin(stormT * Math.PI) * 0.14 - stormT * 0.5,
      stormW
    );
    const targetZ = THREE.MathUtils.lerp(storyTarget.z, 0.15 - stormT * 3.0, stormW);
    const targetRotY = THREE.MathUtils.lerp(
      storyTarget.rotY,
      Math.sin(stormT * Math.PI) * 0.34,
      stormW
    );
    const targetRotZ = THREE.MathUtils.lerp(
      storyTarget.rotZ,
      -0.06 + Math.sin(stormT * 2.6) * 0.1,
      stormW
    );
    const targetScale =
      stormW > 0.01
        ? THREE.MathUtils.lerp(
            storyTarget.scale,
            (isMobile ? 0.82 : 1.08) * Math.max(0.01, 1 - stormT * 0.96),
            stormW
          ) * THREE.MathUtils.clamp(totalWeight, 0.01, 1)
        : storyTarget.scale;

    const damp = sceneState.isReducedMotion ? 1 : 1 - Math.exp(-9 * dt);
    smoothPose.x += (targetX - smoothPose.x) * damp;
    smoothPose.y += (targetY - smoothPose.y) * damp;
    smoothPose.z += (targetZ - smoothPose.z) * damp;
    smoothPose.rotX += (storyTarget.rotX - smoothPose.rotX) * damp;
    smoothPose.rotY += (targetRotY - smoothPose.rotY) * damp;
    smoothPose.rotZ += (targetRotZ - smoothPose.rotZ) * damp;
    smoothPose.scale += (targetScale - smoothPose.scale) * damp;

    const floatY = Math.sin(elapsed * 1.5) * 0.045 * motion;
    const pointerRotY = sceneState.pointerSmoothX * 0.12 * motion;
    const pointerRotX = -sceneState.pointerSmoothY * 0.08 * motion;

    bag.group.position.set(smoothPose.x, smoothPose.y + floatY, smoothPose.z);
    bag.group.rotation.set(
      smoothPose.rotX + pointerRotX,
      smoothPose.rotY + pointerRotY,
      smoothPose.rotZ
    );
    bag.group.scale.setScalar(Math.max(0.001, smoothPose.scale));
    bag.group.updateMatrixWorld(true);

    // Project 3D hotspot anchors directly onto DOM elements (zero React re-renders)
    const activeChapter =
      STORY_CHAPTERS[sceneState.activeStoryChapter] || STORY_CHAPTERS[0];
    const vw = sceneState.viewportWidth;
    const vh = sceneState.viewportHeight;

    if (insideW > 0.25 && camera) {
      if (reticleRef) {
        _centerVec.set(0, 0.04, 0.1).applyMatrix4(bag.group.matrixWorld).project(camera);
        const rx = (_centerVec.x * 0.5 + 0.5) * vw;
        const ry = (-_centerVec.y * 0.5 + 0.5) * vh;
        reticleRef.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0) translate(-50%, -50%)`;
        reticleRef.style.opacity = String(
          THREE.MathUtils.clamp((insideW - 0.25) * 1.4 * (1 - stormW), 0, 1)
        );
      }

      hotspotRefs.forEach((el, idx) => {
        if (!el) return;
        const hotspot = activeChapter.hotspots[idx];
        if (!hotspot || isMobile) {
          el.style.opacity = '0';
          return;
        }
        _projVec
          .set(hotspot.anchor[0], hotspot.anchor[1], hotspot.anchor[2])
          .applyMatrix4(bag.group.matrixWorld)
          .project(camera);

        const px = (_projVec.x * 0.5 + 0.5) * vw;
        const py = (-_projVec.y * 0.5 + 0.5) * vh;
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
        el.style.opacity = String(
          THREE.MathUtils.clamp((insideW - 0.3) * 1.5 * (1 - stormW * 1.6), 0, 1)
        );
      });
    } else {
      if (reticleRef) reticleRef.style.opacity = '0';
      hotspotRefs.forEach((el) => {
        if (el) el.style.opacity = '0';
      });
    }

    const stormCamZ = 7.2 - Math.sin(stormT * Math.PI) * 0.85;
    const targetCamZ = THREE.MathUtils.lerp(storyTarget.camZ, stormCamZ, stormW);
    lastCamZ += (targetCamZ - lastCamZ) * damp;

    return { camZ: lastCamZ };
  }

  function dispose() {
    bag.dispose();
    bagFactory.dispose();
  }

  return {
    root,
    registerDomElements,
    update,
    dispose,
  };
}
