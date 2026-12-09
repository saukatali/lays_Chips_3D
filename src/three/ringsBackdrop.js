import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec3 uPrevColor;
  uniform vec3 uPrevDeep;
  uniform vec3 uTargetColor;
  uniform vec3 uTargetDeep;
  uniform float uBlend;
  uniform float uIntroCrimson;
  uniform float uSunOrb;
  uniform float uYellowScreen;
  uniform float uStoryMix;
  uniform float uCreamMix;
  uniform vec2 uPointer;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec3 computeRings(vec3 baseColor, vec3 deepColor, float dist, float ringIntensity) {
    float scaled = dist * 7.2;
    float ringIdx = floor(scaled);
    float ringFrac = fract(scaled);

    float edge = smoothstep(0.0, 0.045, ringFrac) * (1.0 - smoothstep(0.955, 1.0, ringFrac));
    float oddEven = mod(ringIdx, 2.0);

    vec3 lighter = mix(baseColor, deepColor, 0.22);
    vec3 darker = mix(deepColor, baseColor, 0.28);

    float centerGlow = smoothstep(0.95, 0.0, dist);
    vec3 ringShade = mix(darker, lighter, oddEven * 0.85 * ringIntensity);
    ringShade = mix(ringShade, baseColor * 1.08, centerGlow * 0.45);

    float rimHighlight = smoothstep(0.03, 0.0, abs(ringFrac - 0.02)) * 0.06 * ringIntensity;
    return ringShade * (0.95 + 0.05 * edge * ringIntensity) + rimHighlight;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 center = vec2(0.5, 0.5) + uPointer * vec2(0.015, 0.015);
    center.x += uStoryMix * (aspect > 1.0 ? 0.14 : 0.0);

    vec2 p = vUv - center;
    p.x *= aspect;

    float dist = length(p);
    // Rings stay smoothly suppressed during preloader intro (uIntroCrimson = 1) and fade in during Phase D
    float ringIntensity = (1.0 - uStoryMix * 0.82) * (1.0 - uIntroCrimson);

    vec3 prevCol = computeRings(uPrevColor, uPrevDeep, dist, ringIntensity);
    vec3 nextCol = computeRings(uTargetColor, uTargetDeep, dist, ringIntensity);

    float front = uBlend * 1.65;
    float mask = 1.0 - smoothstep(front - 0.24, front + 0.05, dist);
    vec3 color = mix(prevCol, nextCol, mask);

    // Rich crimson vignette matching reference opening frames
    float vignette = smoothstep(1.38, 0.34, dist);
    color *= mix(0.54, 1.0, vignette);

    // Phase C: Glowing golden sun orb dead-center before full yellow expansion
    if (uSunOrb > 0.001) {
      float orbR = 0.09 + uSunOrb * 0.16;
      float orbCore = 1.0 - smoothstep(orbR * 0.6, orbR * 1.05, dist);
      float orbHalo = (1.0 - smoothstep(orbR * 0.4, orbR * 2.2, dist)) * 0.55;
      vec3 orbColor = mix(vec3(1.0, 0.80, 0.10), vec3(1.0, 0.96, 0.65), smoothstep(orbR, 0.0, dist));
      color = mix(color, orbColor, clamp(orbCore + orbHalo, 0.0, 1.0) * uSunOrb);
    }

    // Phase C -> D: Clean, uniform radiant Lay's yellow backdrop behind Lay's logo
    if (uYellowScreen > 0.001) {
      vec3 sunCenter = vec3(1.0, 0.875, 0.24);
      vec3 sunMid = vec3(1.0, 0.835, 0.13);
      vec3 sunEdge = vec3(0.99, 0.79, 0.09);
      vec3 yellowCanvas = mix(sunMid, sunCenter, smoothstep(0.65, 0.0, dist));
      yellowCanvas = mix(yellowCanvas, sunEdge, smoothstep(0.55, 1.35, dist));

      float expandFront = uYellowScreen * 1.95;
      float yellowMask = 1.0 - smoothstep(expandFront - 0.25, expandFront + 0.04, dist);
      color = mix(color, yellowCanvas, yellowMask * smoothstep(0.0, 0.28, uYellowScreen));
    }

    // Smooth red -> warm cream transition during Chip Storm into Shop
    if (uCreamMix > 0.001) {
      vec3 creamTop = vec3(0.961, 0.945, 0.910);    // #f5f1e8
      vec3 creamBase = vec3(0.949, 0.929, 0.890);   // #f2ede3
      vec3 creamTone = mix(creamBase, creamTop, smoothstep(0.95, 0.0, dist));

      float t = smoothstep(0.0, 1.0, uCreamMix);
      vec3 warmBridge = mix(color * vec3(1.22, 1.04, 0.96), creamTone, 0.55);
      vec3 blended = t < 0.5
        ? mix(color, warmBridge, smoothstep(0.0, 0.5, t))
        : mix(warmBridge, creamTone, smoothstep(0.5, 1.0, t));
      color = blended;
    }

    float grain = (hash(vUv * uResolution + uTime) - 0.5) * 0.012 * (1.0 - uYellowScreen * 0.75);
    color += grain;

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createRingsBackdrop(initialFlavor) {
  const uniforms = {
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uTime: { value: 0 },
    uPrevColor: { value: new THREE.Color(initialFlavor.color) },
    uPrevDeep: { value: new THREE.Color(initialFlavor.deep) },
    uTargetColor: { value: new THREE.Color(initialFlavor.color) },
    uTargetDeep: { value: new THREE.Color(initialFlavor.deep) },
    uBlend: { value: 1 },
    uIntroCrimson: { value: 1 },
    uSunOrb: { value: 0 },
    uYellowScreen: { value: 0 },
    uStoryMix: { value: 0 },
    uCreamMix: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  return {
    mesh,
    uniforms,
    setColors(prevFlavor, targetFlavor) {
      uniforms.uPrevColor.value.set(prevFlavor.color);
      uniforms.uPrevDeep.value.set(prevFlavor.deep);
      uniforms.uTargetColor.value.set(targetFlavor.color);
      uniforms.uTargetDeep.value.set(targetFlavor.deep);
    },
    resize(width, height) {
      uniforms.uResolution.value.set(width, height);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
