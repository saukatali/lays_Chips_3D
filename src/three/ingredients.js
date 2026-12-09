import * as THREE from 'three';
import { FLAVORS } from '../data/flavors.js';

/**
 * Creates 2-3 sculpted 3D ingredient meshes per flavor orbiting the center
 * hero bag (matching screen-1.png and PROMPTS.md #3).
 */

function createChiliMesh() {
  const group = new THREE.Group();

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.24, 0),
    new THREE.Vector3(0.04, 0.1, 0.02),
    new THREE.Vector3(0.02, -0.06, 0.03),
    new THREE.Vector3(-0.07, -0.22, -0.02),
  ]);
  const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.068, 12, false);
  const pos = tubeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((0.24 - y) / 0.46, 0, 1);
    const taper = 1.0 - Math.pow(t, 1.35) * 0.86;
    const center = curve.getPointAt(t);
    pos.setX(i, center.x + (pos.getX(i) - center.x) * taper);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * taper);
  }
  tubeGeo.computeVertexNormals();

  const chiliMat = new THREE.MeshPhysicalMaterial({
    color: '#c9121f',
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  group.add(new THREE.Mesh(tubeGeo, chiliMat));

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.23, 0),
    new THREE.Vector3(-0.02, 0.31, 0.01),
    new THREE.Vector3(-0.06, 0.36, 0.02),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 8, 0.018, 8, false);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#2b8a3e', roughness: 0.5 });
  group.add(new THREE.Mesh(stemGeo, stemMat));

  return group;
}

function createPotatoMesh() {
  const geo = new THREE.IcosahedronGeometry(0.18, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump = 1 + 0.14 * Math.sin(x * 11 + y * 7) + 0.08 * Math.cos(z * 13 - x * 5);
    pos.setXYZ(i, x * 1.24 * lump, y * 0.86 * lump, z * 0.92 * lump);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: '#b88346',
    roughness: 0.78,
    metalness: 0.02,
  });
  return new THREE.Mesh(geo, mat);
}

function createOnionMesh() {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.16, 20, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const rib = 1 + 0.05 * Math.cos(angle * 10);
    const topPinch = y > 0.06 ? 1 - (y - 0.06) * 2.1 : 1;
    pos.setXYZ(
      i,
      x * rib * Math.max(0.25, topPinch),
      y * 1.15,
      z * rib * Math.max(0.25, topPinch)
    );
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#881c4b',
    roughness: 0.38,
    clearcoat: 0.3,
  });
  group.add(new THREE.Mesh(geo, mat));

  const tipGeo = new THREE.ConeGeometry(0.038, 0.12, 10);
  const tipMat = new THREE.MeshStandardMaterial({ color: '#c4839f', roughness: 0.65 });
  const tip = new THREE.Mesh(tipGeo, tipMat);
  tip.position.y = 0.19;
  group.add(tip);

  return group;
}

function createChiveMesh() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, -0.22, 0),
    new THREE.Vector3(0.01, 0, 0.02),
    new THREE.Vector3(0.05, 0.24, -0.01),
  ]);
  const geo = new THREE.TubeGeometry(curve, 12, 0.024, 8, false);
  const mat = new THREE.MeshStandardMaterial({ color: '#2ea043', roughness: 0.48 });
  return new THREE.Mesh(geo, mat);
}

function createCheeseWedgeMesh() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, -0.1);
  shape.lineTo(0.18, -0.02);
  shape.lineTo(-0.1, 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  geo.center();

  const mat = new THREE.MeshPhysicalMaterial({
    color: '#f59e0b',
    roughness: 0.42,
    clearcoat: 0.22,
  });
  return new THREE.Mesh(geo, mat);
}

function createSaltCrystalMesh() {
  const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
  });
  return new THREE.Mesh(geo, mat);
}

function createVinegarDropMesh() {
  const geo = new THREE.SphereGeometry(0.14, 18, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const scale = y > 0 ? 1 - y * 2.2 : 1;
    pos.setX(i, pos.getX(i) * Math.max(0.28, scale));
    pos.setZ(i, pos.getZ(i) * Math.max(0.28, scale));
    pos.setY(i, y * 1.28);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#60a5fa',
    roughness: 0.12,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.88,
  });
  return new THREE.Mesh(geo, mat);
}

function createTomatoSliceMesh() {
  const geo = new THREE.CylinderGeometry(0.16, 0.16, 0.045, 20);
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#dc2626',
    roughness: 0.3,
    clearcoat: 0.45,
  });
  return new THREE.Mesh(geo, mat);
}

function createBaconStripMesh() {
  const geo = new THREE.PlaneGeometry(0.36, 0.11, 14, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 20) * 0.036);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: '#992c1b',
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

function buildFlavorIngredientSet(flavorId, chipGeom, chipMat) {
  // Matches screen-1 positions: top-left, bottom-left, top-right around hero bag
  const slots = [
    { pos: new THREE.Vector3(-2.15, 1.35, 0.45), rot: new THREE.Euler(0.3, 0.4, -0.4) },
    { pos: new THREE.Vector3(-2.75, -1.2, 0.28), rot: new THREE.Euler(-0.4, 0.8, 0.5) },
    { pos: new THREE.Vector3(2.25, 1.4, 0.38), rot: new THREE.Euler(0.2, -0.5, 0.35) },
  ];

  let meshes = [];
  if (flavorId === 'classic') {
    meshes = [
      createPotatoMesh(),
      createSaltCrystalMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else if (flavorId === 'sour-cream-onion') {
    meshes = [createOnionMesh(), createChiveMesh(), createChiveMesh()];
  } else if (flavorId === 'barbecue') {
    meshes = [
      createTomatoSliceMesh(),
      createChiliMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else if (flavorId === 'salt-vinegar') {
    meshes = [
      createSaltCrystalMesh(),
      createVinegarDropMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else if (flavorId === 'flamin-hot') {
    meshes = [
      createChiliMesh(),
      createChiliMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else if (flavorId === 'cheddar-sour-cream') {
    meshes = [
      createCheeseWedgeMesh(),
      createChiveMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else if (flavorId === 'all-dressed') {
    meshes = [
      createTomatoSliceMesh(),
      createOnionMesh(),
      createSaltCrystalMesh(),
    ];
  } else if (flavorId === 'sweet-southern-heat') {
    meshes = [
      createChiliMesh(),
      createTomatoSliceMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  } else {
    meshes = [
      createBaconStripMesh(),
      createCheeseWedgeMesh(),
      new THREE.Mesh(chipGeom, chipMat),
    ];
  }

  return meshes.map((obj, idx) => {
    const slot = slots[idx % slots.length];
    obj.position.copy(slot.pos);
    obj.rotation.copy(slot.rot);
    return {
      obj,
      basePos: slot.pos.clone(),
      baseRot: slot.rot.clone(),
      phase: idx * 2.1,
      spinY: (idx % 2 === 0 ? 1 : -1) * (0.45 + idx * 0.15),
    };
  });
}

export function createIngredientManager(chipGeom, chipMat) {
  const root = new THREE.Group();
  const flavorGroups = new Map();

  FLAVORS.forEach((flavor) => {
    const group = new THREE.Group();
    const items = buildFlavorIngredientSet(flavor.id, chipGeom, chipMat);
    items.forEach((item) => group.add(item.obj));
    group.visible = false;
    root.add(group);
    flavorGroups.set(flavor.index - 1, { group, items, weight: 0 });
  });

  function update(
    dt,
    elapsed,
    activeFlavorIndex,
    visibility,
    aspect,
    pointerX,
    pointerY,
    reducedMotion,
    offsetX = 0,
    offsetY = 0
  ) {
    const motion = reducedMotion ? 0 : 1;
    const baseSpreadX = THREE.MathUtils.clamp(aspect * 0.72, 0.48, 1.05);
    const xSpread = offsetX !== 0 ? baseSpreadX * 0.68 : baseSpreadX;
    const ySpread = aspect < 0.85 ? 0.92 : 1;

    flavorGroups.forEach((entry, idx) => {
      const targetWeight = idx === activeFlavorIndex ? visibility : 0;
      const damp = 1 - Math.exp(-8 * dt);
      entry.weight += (targetWeight - entry.weight) * damp;

      if (entry.weight < 0.015) {
        entry.group.visible = false;
        return;
      }

      entry.group.visible = true;
      entry.items.forEach((item, itemIdx) => {
        const bob = Math.sin(elapsed * 1.3 + item.phase) * 0.12 * motion;
        item.obj.position.set(
          offsetX + item.basePos.x * xSpread + pointerX * (0.24 + itemIdx * 0.06) * motion,
          offsetY + item.basePos.y * ySpread + bob + pointerY * 0.18 * motion,
          item.basePos.z
        );
        item.obj.rotation.set(
          item.baseRot.x + Math.sin(elapsed * 0.7 + item.phase) * 0.18 * motion,
          item.baseRot.y + elapsed * item.spinY * motion,
          item.baseRot.z + Math.cos(elapsed * 0.6 + item.phase) * 0.12 * motion
        );
        const s = (aspect < 0.85 ? 0.8 : 1.0) * entry.weight;
        item.obj.scale.setScalar(Math.max(0.001, s));
      });
    });
  }

  function dispose() {
    flavorGroups.forEach(({ group }) => {
      group.traverse((child) => {
        if (child.isMesh) {
          if (child.geometry !== chipGeom) child.geometry.dispose();
          if (child.material !== chipMat) child.material.dispose();
        }
      });
    });
  }

  return {
    root,
    update,
    dispose,
  };
}

