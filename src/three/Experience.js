import * as THREE from 'three';
import { FLAVORS, DEFAULT_FLAVOR_INDEX } from '../data/flavors.js';
import { loadFoundationAssets } from './AssetManager.js';
import {
  createChipTextures,
  createPotatoChipGeometry,
  createPotatoChipMaterial,
} from './chipGeometry.js';
import { createRingsBackdrop } from './ringsBackdrop.js';
import { createPreloaderScene } from './preloaderScene.js';
import { createHeroCarousel } from './heroCarousel.js';
import { createIngredientManager } from './ingredients.js';
import { createStoryScene, getStoryEntryPose } from './storyScene.js';
import { createChipField } from './chipfield.js';
import { renderShopBagSnapshots } from './bagSnapshots.js';
import {
  applyFlavorThemeCSS,
  sceneState,
  updateDiscreteState,
} from './sceneState.js';

export class Experience {
  constructor(container) {
    this.container = container;
    this.rafId = null;
    this.disposed = false;
    this.clock = new THREE.Clock();
    this.lastWidth = 0;
    this.lastHeight = 0;
    this.assets = null;
    this.chipTextures = null;
    this.sharedChipGeom = null;
    this.sharedChipMat = null;
    this.preloaderScene = null;
    this.heroCarousel = null;
    this.ingredients = null;
    this.storyScene = null;
    this.chipField = null;
    this.ringsBackdrop = null;
    this.pendingStoryRefs = null;
    this.lastFlavorIndex = DEFAULT_FLAVOR_INDEX;
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this._onResize = this._onResize.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onContextLost = this._onContextLost.bind(this);
    this._onContextRestored = this._onContextRestored.bind(this);
    this._tick = this._tick.bind(this);
  }

  async init() {
    if (!this.container) return false;

    sceneState.preloaderRawProgress = 0;
    this.lastFlavorIndex = sceneState.activeFlavorIndex;

    const testCanvas = document.createElement('canvas');
    const gl =
      testCanvas.getContext('webgl2', { antialias: true }) ||
      testCanvas.getContext('webgl', { antialias: true });

    if (!gl) {
      updateDiscreteState({ webglSupported: false });
      return false;
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.renderer.domElement.addEventListener('webglcontextlost', this._onContextLost, false);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this._onContextRestored,
      false
    );
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.camera.position.set(0, 0, 7.2);

    const hemiLight = new THREE.HemisphereLight('#fff2d6', '#5c0713', 1.25);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7e6', 2.45);
    keyLight.position.set(4.5, 6.2, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#ffd166', 1.55);
    rimLight.position.set(-5.2, 2.4, -3.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.PointLight('#ff3b4e', 1.1, 18);
    fillLight.position.set(0, -3.5, 3.2);
    this.scene.add(fillLight);

    const defaultFlavor = FLAVORS[DEFAULT_FLAVOR_INDEX];
    this.ringsBackdrop = createRingsBackdrop(defaultFlavor);
    this.scene.add(this.ringsBackdrop.mesh);

    this._applySize(window.innerWidth, window.innerHeight, true);

    this.chipTextures = createChipTextures();
    this.preloaderScene = createPreloaderScene(
      this.chipTextures,
      sceneState.isMobile
    );
    this.scene.add(this.preloaderScene.root);

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });

    this.clock.start();
    this._tick();

    this.assets = await loadFoundationAssets(
      this.renderer,
      this.scene,
      this.camera,
      (pct, label) => {
        if (this.disposed) return;
        sceneState.preloaderRawProgress = Math.min(0.96, pct / 100);
        updateDiscreteState({ statusLabel: label });
      },
      () => this.disposed
    );

    if (this.disposed || !this.assets) return false;

    this.scene.environment = this.assets.envTarget.texture;
    this.scene.environmentIntensity = 0.85;

    // Shared 3D subsystems inside one persistent scene
    this.heroCarousel = createHeroCarousel(
      this.assets.packTextures,
      this.assets.bagBumpMap
    );
    this.scene.add(this.heroCarousel.root);

    this.sharedChipGeom = createPotatoChipGeometry(24, 14);
    this.sharedChipMat = createPotatoChipMaterial(this.chipTextures);

    this.ingredients = createIngredientManager(
      this.sharedChipGeom,
      this.sharedChipMat
    );
    this.scene.add(this.ingredients.root);

    this.storyScene = createStoryScene(
      this.assets.packTextures,
      this.assets.bagBumpMap
    );
    this.scene.add(this.storyScene.root);
    if (this.pendingStoryRefs) {
      this.storyScene.registerDomElements(this.pendingStoryRefs);
    }

    this.chipField = createChipField(
      this.sharedChipGeom,
      this.sharedChipMat,
      sceneState.isMobile
    );
    this.scene.add(this.chipField.root);

    // Pre-render transparent 3D bag cut-outs using the same persistent renderer
    const shopUrls = renderShopBagSnapshots(
      this.renderer,
      this.assets.envTarget.texture,
      this.assets.packTextures,
      this.assets.bagBumpMap
    );
    if (shopUrls.length) {
      updateDiscreteState({ shopBagUrls: shopUrls });
    }

    sceneState.preloaderRawProgress = 1;
    return true;
  }

  registerStoryRefs(refs) {
    this.pendingStoryRefs = refs;
    this.storyScene?.registerDomElements(refs);
  }

  handleHeroClick(clientX, clientY) {
    if (
      !this.heroCarousel ||
      !this.camera ||
      sceneState.preloaderPhase !== 'done' ||
      sceneState.heroWeight < 0.4
    ) {
      return false;
    }

    this.pointerNDC.x = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    this.pointerNDC.y = -((clientY / Math.max(window.innerHeight, 1)) * 2 - 1);

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const meshes = this.heroCarousel.getInteractiveMeshes();
    const hits = this.raycaster.intersectObjects(meshes, false);

    if (!hits.length) {
      if (sceneState.isHeroZoomed) {
        updateDiscreteState({ isHeroZoomed: false });
        sceneState.zoomSpinX = 0;
        sceneState.zoomSpinY = 0;
      }
      return false;
    }

    const hitIndex = hits[0].object.userData.flavorIndex;
    if (typeof hitIndex !== 'number') return false;

    if (hitIndex === sceneState.activeFlavorIndex) {
      const nextZoom = !sceneState.isHeroZoomed;
      updateDiscreteState({ isHeroZoomed: nextZoom });
      if (!nextZoom) {
        sceneState.zoomSpinX = 0;
        sceneState.zoomSpinY = 0;
      }
    } else {
      applyFlavorThemeCSS(hitIndex);
    }
    return true;
  }

  _applySize(width, height, force = false) {
    if (!this.renderer || !this.camera) return;

    const isTouchViewport = width <= 900;
    if (
      !force &&
      isTouchViewport &&
      width === this.lastWidth &&
      Math.abs(height - this.lastHeight) < 110
    ) {
      return;
    }

    this.lastWidth = width;
    this.lastHeight = height;

    const aspect = width / Math.max(height, 1);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.75 ? 52 : aspect < 1.1 ? 46 : 42;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.ringsBackdrop?.resize(width, height);

    updateDiscreteState({
      isMobile: width <= 900,
      viewportWidth: width,
      viewportHeight: height,
    });
  }

  _onResize() {
    this._applySize(window.innerWidth, window.innerHeight, false);
  }

  _onPointerMove(e) {
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    sceneState.pointerX = nx;
    sceneState.pointerY = ny;
  }

  _onContextLost(event) {
    event.preventDefault();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _onContextRestored() {
    if (!this.disposed && !this.rafId) {
      this.clock.start();
      this._tick();
    }
  }

  replayPreloader() {
    this.preloaderScene?.reset();
    this.heroCarousel?.resetIntro();
    sceneState.introCrimson = 1;
    sceneState.introCameraZ = 7.4;
    sceneState.outerChipsDisperse = 0;
    sceneState.heroChipZoom = 0;
    sceneState.heroChipFade = 1;
    sceneState.sunOrbGlow = 0;
    sceneState.yellowFlash = 0;
    sceneState.heroBagEnter = 0;
    sceneState.heroHandoffProgress = 0;
    sceneState.preloaderRawProgress = 1;
    updateDiscreteState({
      introCompleted: false,
      heroHudVisible: false,
      preloaderPhase: 'storm',
      loadPercent: 0,
      statusLabel: 'SEALING THE BAG',
      isHeroZoomed: false,
    });
  }

  _tick() {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    const damp = 1 - Math.exp(-6 * dt);
    sceneState.pointerSmoothX += (sceneState.pointerX - sceneState.pointerSmoothX) * damp;
    sceneState.pointerSmoothY += (sceneState.pointerY - sceneState.pointerSmoothY) * damp;

    if (sceneState.activeFlavorIndex !== this.lastFlavorIndex) {
      const prevFlavor = FLAVORS[this.lastFlavorIndex] || FLAVORS[DEFAULT_FLAVOR_INDEX];
      const nextFlavor = FLAVORS[sceneState.activeFlavorIndex] || FLAVORS[DEFAULT_FLAVOR_INDEX];
      this.ringsBackdrop?.setColors(prevFlavor, nextFlavor);
      this.lastFlavorIndex = sceneState.activeFlavorIndex;
    }

    if (sceneState.ringBlend < 1) {
      sceneState.ringBlend = Math.min(1, sceneState.ringBlend + dt * 1.4);
    }

    if (this.ringsBackdrop) {
      const u = this.ringsBackdrop.uniforms;
      u.uTime.value = elapsed;
      u.uBlend.value = sceneState.ringBlend;
      u.uIntroCrimson.value = sceneState.introCrimson;
      u.uSunOrb.value = sceneState.sunOrbGlow;
      u.uYellowScreen.value = sceneState.yellowFlash;
      u.uStoryMix.value = Math.max(sceneState.insideWeight, sceneState.stormWeight);
      u.uCreamMix.value = sceneState.creamMix;
      u.uPointer.value.set(
        sceneState.isReducedMotion ? 0 : sceneState.pointerSmoothX,
        sceneState.isReducedMotion ? 0 : sceneState.pointerSmoothY
      );
    }

    const camParallax = sceneState.isReducedMotion ? 0 : 1;
    this.camera.position.x = sceneState.pointerSmoothX * 0.16 * camParallax;
    this.camera.position.y = sceneState.pointerSmoothY * 0.12 * camParallax;

    this.preloaderScene?.update(dt);
    this.heroCarousel?.update(dt, elapsed);

    const aspect = sceneState.viewportWidth / Math.max(sceneState.viewportHeight, 1);
    const storyRes = this.storyScene?.update(dt, elapsed, this.camera);
    if (!sceneState.introCompleted && sceneState.preloaderPhase !== 'done') {
      this.camera.position.z = sceneState.introCameraZ;
    } else if (
      storyRes &&
      (sceneState.heroHandoffProgress >= 0.92 || sceneState.stormWeight > 0.02)
    ) {
      this.camera.position.z = storyRes.camZ;
    } else if (sceneState.heroHandoffProgress > 0.005) {
      const entry = getStoryEntryPose(aspect);
      const t = Math.max(0, Math.min(1, (sceneState.heroHandoffProgress - 0.06) / 0.86));
      const smooth = t * t * (3 - 2 * t);
      this.camera.position.z = THREE.MathUtils.lerp(7.2, entry.camZ, smooth);
    } else {
      this.camera.position.z += (7.2 - this.camera.position.z) * damp;
    }
    this.camera.lookAt(0, 0, 0);

    const isStoryFlavorChapter =
      sceneState.insideWeight > 0.45 &&
      sceneState.activeStoryChapter === 3 &&
      sceneState.stormWeight < 0.35;

    const introBagIngVis =
      sceneState.preloaderPhase === 'reveal' ? sceneState.heroBagEnter : 0;
    const ingredientVis =
      sceneState.preloaderPhase === 'done'
        ? Math.max(sceneState.heroWeight, isStoryFlavorChapter ? 0.92 : 0)
        : introBagIngVis;
    const ingOffsetX = isStoryFlavorChapter && aspect >= 0.85 ? 1.42 : 0;
    const ingOffsetY = isStoryFlavorChapter && aspect < 0.85 ? 0.56 : 0;

    this.ingredients?.update(
      dt,
      elapsed,
      sceneState.activeFlavorIndex,
      ingredientVis,
      aspect,
      sceneState.pointerSmoothX,
      sceneState.pointerSmoothY,
      sceneState.isReducedMotion,
      ingOffsetX,
      ingOffsetY
    );

    this.chipField?.update(
      dt,
      elapsed,
      sceneState.preloaderPhase === 'done' ? sceneState.insideWeight : 0,
      sceneState.preloaderPhase === 'done' ? sceneState.stormWeight : 0,
      sceneState.stormProgress,
      aspect,
      sceneState.pointerSmoothX,
      sceneState.pointerSmoothY,
      sceneState.isReducedMotion
    );

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this._tick);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this._onContextLost);
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this._onContextRestored
      );
      this.renderer.domElement.remove();
    }

    this.preloaderScene?.dispose();
    this.heroCarousel?.dispose();
    this.ingredients?.dispose();
    this.storyScene?.dispose();
    this.chipField?.dispose();
    this.ringsBackdrop?.dispose();
    this.sharedChipGeom?.dispose();
    this.sharedChipMat?.dispose();
    this.chipTextures?.albedoMap.dispose();
    this.chipTextures?.bumpMap.dispose();
    this.chipTextures?.roughnessMap.dispose();
    this.assets?.dispose();
    this.renderer?.dispose();
  }
}
