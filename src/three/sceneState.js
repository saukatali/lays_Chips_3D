import { DEFAULT_FLAVOR_INDEX, FLAVORS } from '../data/flavors.js';

const listeners = new Set();

export const sceneState = {
  // Continuous RAF-read values (never trigger React renders on change)
  scrollY: 0,
  scrollProgress: 0,
  scrollVelocity: 0,
  pointerX: 0,
  pointerY: 0,
  pointerSmoothX: 0,
  pointerSmoothY: 0,

  // Preloader 4-Stage Intro continuous state
  preloaderRawProgress: 0,
  introCrimson: 1, // 1 = pure deep crimson studio backdrop, 0 = concentric rings visible
  introCameraZ: 7.4, // Cinematic camera rush 7.4 -> 4.05 during Phase B, settling to 7.2 in Phase D
  outerChipsDisperse: 0, // 0 -> 1 accelerates outer chips past/away from camera in Phase B
  heroChipZoom: 0, // 0 -> 1 drives hero chip approach & optical speed glow in Phase B
  heroChipFade: 1, // 1 -> 0 seamlessly dissolves chip into golden sun orb in Phase C
  sunOrbGlow: 0, // 0 -> 1 center glowing yellow sun orb
  yellowFlash: 0, // 0 -> 1 full-screen yellow backdrop behind Lay's logo
  heroBagEnter: 0, // 0 -> 1 drives staggered Phase D packet sweep into Hero arc
  introCompleted: false, // Prevents intro from ever replaying on section navigation
  heroHudVisible: false, // Coordinated Phase D gate for header, Hero title & HUD
  preloaderPhase: 'loading', // 'loading' | 'storm' | 'zoom' | 'logo' | 'reveal' | 'done'

  ringBlend: 1,
  ringPreviousColor: FLAVORS[DEFAULT_FLAVOR_INDEX].deep,
  ringTargetColor: FLAVORS[DEFAULT_FLAVOR_INDEX].color,

  // Hero Carousel & Hero -> Inside transition controls
  carouselDragOffset: 0,
  zoomSpinX: 0,
  zoomSpinY: 0,
  heroWeight: 1,
  heroHandoffProgress: 0, // 0 (centered Hero arc) -> 1 (active bag settled at Inside Ch 01 pose)

  // Inside Storytelling & Chip Storm continuous controls
  insideWeight: 0,
  insideProgress: 0,
  stormWeight: 0,
  stormProgress: 0,
  creamMix: 0,

  // Discrete UI-subscribed values
  activeSection: 'flavors',
  activeFlavorIndex: DEFAULT_FLAVOR_INDEX,
  activeStoryChapter: 0,
  selectedShopFlavorId: null,
  shopBagUrls: [],
  buildPackSlots: [null, null, null],
  buildPackFlights: {}, // { [slotIdx]: flavorId } synchronized in-flight reservations
  packFeedback: null, // { type: 'duplicate' | 'full', flavorId, slotIdx, message, ts }
  lastPackLanded: null, // { slotIdx, flavorId, sourceSection, arrivedInSlot, seq }
  spotlightFlavorId: null,
  buildPackQuantity: 1,
  checkoutOpen: false,
  checkoutStep: 'customer', // 'customer' | 'review' | 'payment' | 'confirmation' | 'error'
  checkoutConfig: null,
  checkoutCustomer: {
    fullName: '',
    email: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: 'Maharashtra',
    postalCode: '',
    deliveryInstructions: '',
  },
  checkoutQuote: null,
  activeOrder: null,
  checkoutIdempotencyKey: null,
  headerLight: false,
  isHeroZoomed: false,
  isAutoplay: true,
  loadPercent: 0,
  statusLabel: 'SEALING THE BAG',
  soundEnabled: false,
  basket: [],
  cartItems: [], // Single authoritative cart array: [{ key, kind: 'single'|'pack3', flavorId?, flavorIds?, quantity }]
  cartOpen: false,
  lastCartEvent: null, // { type: 'add'|'qty'|'remove'|'pack3'|'clear', key, name, seq }
  cartDismissedOnShop: false,
  webglSupported: true,
  isReducedMotion: false,
  isMobile: false,
  viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1440,
  viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 900,
};

export function emitSceneChange() {
  listeners.forEach((listener) => listener(sceneState));
}

export function subscribeSceneState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateDiscreteState(patch) {
  let changed = false;
  for (const [key, value] of Object.entries(patch)) {
    if (sceneState[key] !== value) {
      sceneState[key] = value;
      changed = true;
    }
  }
  if (changed) {
    emitSceneChange();
  }
}

export function applyFlavorThemeCSS(flavorIndex) {
  const normalized = ((flavorIndex % FLAVORS.length) + FLAVORS.length) % FLAVORS.length;
  const flavor = FLAVORS[normalized] || FLAVORS[DEFAULT_FLAVOR_INDEX];
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--flavor-color', flavor.color);
    root.style.setProperty('--flavor-deep', flavor.deep);
    root.style.setProperty('--flavor-glow', flavor.glow);
    root.style.setProperty('--flavor-ink', flavor.ink);
    root.style.setProperty('--flavor-accent', flavor.accent);
  }
  sceneState.ringPreviousColor = sceneState.ringTargetColor;
  sceneState.ringTargetColor = flavor.color;
  sceneState.ringBlend = 0;
  updateDiscreteState({
    activeFlavorIndex: normalized,
    isHeroZoomed: false,
  });
  sceneState.zoomSpinX = 0;
  sceneState.zoomSpinY = 0;
}
