import * as THREE from 'three';
import { FLAVORS } from '../data/flavors.js';
import { createBagBumpTexture, createFlavorPackTexture } from './textures.js';

/**
 * Generates a studio softbox environment texture via PMREMGenerator so
 * 3D chips and pillow bags receive crisp metallic highlights without external .hdr dependencies.
 */
function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#200508');

  const keyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff4dc').multiplyScalar(2.6),
      side: THREE.DoubleSide,
    })
  );
  keyPanel.position.set(2.5, 5.5, 4);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 8),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe09e').multiplyScalar(2.2),
      side: THREE.DoubleSide,
    })
  );
  rimPanel.position.set(-5.5, 1.5, -2.5);
  rimPanel.lookAt(0, 0, 0);
  envScene.add(rimPanel);

  const bouncePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#9c1226').multiplyScalar(1.4),
      side: THREE.DoubleSide,
    })
  );
  bouncePanel.position.set(0, -5, 1);
  bouncePanel.lookAt(0, 0, 0);
  envScene.add(bouncePanel);

  const renderTarget = pmrem.fromScene(envScene, 0.04);

  envScene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  pmrem.dispose();

  return renderTarget;
}

/**
 * Loads fonts, PMREM environment, and all 9 Lay's flavor pack textures in parallel
 * while updating real asset progress cleanly during the preloader chip storm.
 */
export async function loadFoundationAssets(renderer, scene, camera, onProgress, isCancelled) {
  const manager = new THREE.LoadingManager();
  manager.onError = (url) => {
    console.warn(`[CrunchLab] Optional asset fallback used for: ${url}`);
  };

  const totalUnits = 3 + FLAVORS.length;
  let completedUnits = 0;

  const advance = (label) => {
    if (isCancelled?.()) return;
    completedUnits += 1;
    const pct = Math.min(100, Math.round((completedUnits / totalUnits) * 100));
    onProgress?.(pct, label);
  };

  onProgress?.(8, 'SLICING POTATOES');

  // 1. Typography readiness
  const fontPromise = (async () => {
    if (typeof document !== 'undefined' && document.fonts) {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);
      } catch {
        // Safe fallback
      }
    }
    advance('CALIBRATING STUDIO LIGHTING');
  })();

  // 2. Studio PMREM environment
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (isCancelled?.()) return null;
  const envTarget = createStudioEnvironment(renderer);
  advance('PREPARING PACKAGING ART');

  // 3. Shared foil bump + all 9 flavor pack textures in parallel
  const bagBumpMap = createBagBumpTexture();
  const packTextures = await Promise.all(
    FLAVORS.map(async (flavor, idx) => {
      await new Promise((resolve) => setTimeout(resolve, idx * 24));
      const tex = await createFlavorPackTexture(flavor);
      advance(idx < 5 ? 'SEASONING THE BATCH' : 'SEALING THE BAG');
      return tex;
    })
  );

  await fontPromise;

  if (isCancelled?.()) {
    envTarget.dispose();
    bagBumpMap.dispose();
    packTextures.forEach((t) => t.dispose());
    return null;
  }

  // 4. Shader pre-compilation
  try {
    scene.environment = envTarget.texture;
    renderer.compile(scene, camera);
  } catch {
    // Non-fatal
  }
  advance('CRUNCH READY');

  return {
    manager,
    envTarget,
    bagBumpMap,
    packTextures,
    dispose() {
      envTarget.dispose();
      bagBumpMap.dispose();
      packTextures.forEach((t) => t.dispose());
    },
  };
}
