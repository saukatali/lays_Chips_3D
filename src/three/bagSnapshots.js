import * as THREE from 'three';
import { createBagFactory } from './bag.js';

/**
 * Renders transparent studio cut-outs of all 9 real 3D pillow chip bags
 * using the existing persistent WebGLRenderer so Shop cards match the Hero
 * and Inside bags 1:1 without creating a second WebGL context.
 */
export function renderShopBagSnapshots(renderer, envTexture, packTextures, bumpMap) {
  if (!renderer || !packTextures?.length) return [];

  // Supersampled capture resolution downsampled onto 390x540 PNG matching 3D bag aspect
  const capW = 520;
  const capH = 720;
  const outW = 390;
  const outH = 540;

  const prevTarget = renderer.getRenderTarget();
  const prevClearAlpha = renderer.getClearAlpha();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);

  const rt = new THREE.WebGLRenderTarget(capW, capH, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    colorSpace: THREE.SRGBColorSpace,
    samples: 0,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const offScene = new THREE.Scene();
  offScene.environment = envTexture || null;
  offScene.environmentIntensity = 0.55;

  const offCam = new THREE.PerspectiveCamera(32, capW / capH, 0.1, 20);
  offCam.position.set(0, 0.01, 4.15);
  offCam.lookAt(0, 0, 0);

  const hemi = new THREE.HemisphereLight('#fffdf8', '#462c22', 1.35);
  const key = new THREE.DirectionalLight('#fffaf0', 1.45);
  key.position.set(2.8, 4.2, 5.2);
  const fill = new THREE.DirectionalLight('#fffaf2', 0.95);
  fill.position.set(-1.8, -1.8, 4.6);
  const rim = new THREE.DirectionalLight('#ffd780', 0.85);
  rim.position.set(-3.8, 2.0, -2.5);
  offScene.add(hemi, key, fill, rim);

  const bagFactory = createBagFactory(bumpMap);
  const bagObj = bagFactory.createBagMesh(packTextures[0], {
    withShadow: false,
    flavorIndex: 0,
  });
  bagObj.mesh.castShadow = false;
  bagObj.mesh.receiveShadow = false;
  offScene.add(bagObj.group);

  const pixelBuf = new Uint8Array(capW * capH * 4);
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = capW;
  rawCanvas.height = capH;
  const rawCtx = rawCanvas.getContext('2d');
  const imgData = rawCtx.createImageData(capW, capH);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const urls = [];

  try {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);

    for (let i = 0; i < packTextures.length; i++) {
      const tex = packTextures[i];
      bagObj.material.map = tex;
      bagObj.material.needsUpdate = true;
      bagObj.group.rotation.set(
        0.03,
        i % 2 === 0 ? -0.1 : 0.08,
        i % 2 === 0 ? -0.025 : 0.02
      );

      renderer.clear(true, true, false);
      renderer.render(offScene, offCam);
      renderer.readRenderTargetPixels(rt, 0, 0, capW, capH, pixelBuf);

      const rowBytes = capW * 4;
      for (let y = 0; y < capH; y++) {
        const srcOffset = (capH - 1 - y) * rowBytes;
        const dstOffset = y * rowBytes;
        imgData.data.set(pixelBuf.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
      }
      rawCtx.putImageData(imgData, 0, 0);

      outCtx.clearRect(0, 0, outW, outH);
      outCtx.drawImage(rawCanvas, 0, 0, outW, outH);
      urls.push(outCanvas.toDataURL('image/png'));
    }
  } catch {
    // Graceful empty fallback if readback fails
  } finally {
    offScene.remove(bagObj.group);
    bagObj.dispose();
    bagFactory.dispose();
    rt.dispose();
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
  }

  return urls;
}
