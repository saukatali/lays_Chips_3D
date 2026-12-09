import * as THREE from 'three';

/**
 * Generates 2048x1536 front + back procedural pack textures for each Lay's flavor
 * (1024x1536 front panel + 1024x1536 back panel matching 3D pillow UVs).
 * Also checks `/packs/manifest.json` so real 1024x1536 pack art dropped into
 * `public/packs/` replaces fallback artwork automatically without 404 console noise.
 */

let manifestCache = null;

async function getPackManifest() {
  if (manifestCache !== null) return manifestCache;
  try {
    const res = await fetch('/packs/manifest.json');
    if (res.ok) {
      const data = await res.json();
      manifestCache = data?.packs || {};
      return manifestCache;
    }
  } catch {
    // Graceful fallback when offline or standalone
  }
  manifestCache = {};
  return manifestCache;
}

function drawCrimpBand(ctx, x, y, w, h, darkShade, highlightShade) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, darkShade);
  grad.addColorStop(0.5, highlightShade);
  grad.addColorStop(1, darkShade);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  for (let px = x; px < x + w; px += 6) {
    ctx.fillStyle = px % 12 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.24)';
    ctx.fillRect(px, y, 2, h);
  }
}

function drawChipGraphic(ctx, cx, cy, rx, ry, rot, baseHex, spiceHex) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(6, 12, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createRadialGradient(-rx * 0.2, -ry * 0.2, rx * 0.1, 0, 0, rx);
  grad.addColorStop(0, '#ffe378');
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, '#a95f14');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 245, 195, 0.28)';
  ctx.lineWidth = 3;
  for (let offset = -ry * 0.65; offset <= ry * 0.65; offset += 12) {
    ctx.beginPath();
    ctx.moveTo(-rx * 0.78, offset);
    ctx.quadraticCurveTo(0, offset + 7, rx * 0.78, offset);
    ctx.stroke();
  }

  ctx.fillStyle = spiceHex;
  for (let i = 0; i < 32; i++) {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = ((i * 23) % 100) / 100;
    const sx = Math.cos(a) * rx * 0.75 * Math.sqrt(r);
    const sy = Math.sin(a) * ry * 0.75 * Math.sqrt(r);
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawLaysMedallion(ctx, cx, cy, radius) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;

  const sun = ctx.createRadialGradient(-radius * 0.2, -radius * 0.25, radius * 0.1, 0, 0, radius);
  sun.addColorStop(0, '#fff47e');
  sun.addColorStop(0.55, '#ffd21e');
  sun.addColorStop(1, '#efa200');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#c80f23';
  ctx.strokeStyle = '#fffdf8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.96, -radius * 0.14);
  ctx.quadraticCurveTo(0, -radius * 0.36, radius * 0.98, -radius * 0.26);
  ctx.lineTo(radius * 0.92, radius * 0.24);
  ctx.quadraticCurveTo(0, radius * 0.16, -radius * 0.88, radius * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.rotate(-0.08);
  ctx.fillStyle = '#fffdf8';
  ctx.font = 'italic 700 84px Pacifico, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("Lay's", 0, 4);

  ctx.restore();
}

function drawFlavorGarnish(ctx, flavor, w, h) {
  const cx = w * 0.31;
  const cy = h * 0.67;
  ctx.save();
  ctx.translate(cx, cy);

  if (flavor.id.includes('flamin') || flavor.id.includes('southern')) {
    for (const [ox, oy, ang, s] of [
      [-28, -22, -0.5, 1],
      [28, 12, 0.4, 0.85],
    ]) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ang);
      ctx.scale(s, s);
      ctx.fillStyle = '#d91321';
      ctx.beginPath();
      ctx.moveTo(-54, -8);
      ctx.quadraticCurveTo(8, -24, 58, 22);
      ctx.quadraticCurveTo(4, 16, -54, -8);
      ctx.fill();
      ctx.fillStyle = '#258a35';
      ctx.fillRect(-62, -12, 16, 7);
      ctx.restore();
    }
  } else if (flavor.id === 'sour-cream-onion' || flavor.id === 'cheddar-sour-cream') {
    ctx.fillStyle = '#f8f5ef';
    ctx.beginPath();
    ctx.arc(0, 8, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5ded1';
    ctx.beginPath();
    ctx.arc(0, 8, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.arc(-4, 4, 48, 0, Math.PI * 2);
    ctx.fill();
    if (flavor.id === 'sour-cream-onion') {
      ctx.fillStyle = '#1f8a3c';
      for (let i = -24; i <= 24; i += 14) {
        ctx.fillRect(i, -6, 6, 12);
      }
    } else {
      ctx.fillStyle = '#ff981a';
      ctx.beginPath();
      ctx.moveTo(-58, -58);
      ctx.lineTo(18, -76);
      ctx.lineTo(-10, -18);
      ctx.closePath();
      ctx.fill();
    }
  } else if (flavor.id === 'salt-vinegar') {
    ctx.fillStyle = '#a66026';
    ctx.beginPath();
    ctx.ellipse(26, 20, 48, 28, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(18, 14, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(-42, -18, 38, 0, Math.PI * 2);
    ctx.fill();
  } else if (flavor.id === 'classic') {
    ctx.fillStyle = '#b98344';
    ctx.beginPath();
    ctx.ellipse(-10, 12, 74, 52, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3d991';
    ctx.beginPath();
    ctx.ellipse(44, 34, 46, 26, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#2d1c16';
    ctx.beginPath();
    ctx.arc(0, 10, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flavor.id === 'all-dressed' ? '#8c1d4a' : '#8b1e11';
    ctx.beginPath();
    ctx.arc(0, 10, 52, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawFrontPanel(ctx, flavor, w, h) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, flavor.glow);
  bg.addColorStop(0.45, flavor.color);
  bg.addColorStop(1, flavor.deep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Signature vertical center stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(w * 0.43, 0, w * 0.14, h);
  if (flavor.id === 'flamin-hot' || flavor.id === 'barbecue') {
    ctx.fillStyle = '#151212';
    ctx.fillRect(w * 0.43, 0, w * 0.14, h * 0.24);
  }

  // Sunburst beams behind medallion
  ctx.save();
  ctx.translate(w * 0.5, h * 0.36);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.05)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-42, -h);
    ctx.lineTo(42, -h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Top Claims
  ctx.fillStyle = flavor.ink;
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NO COLORS FROM', 72, 130);
  ctx.fillText('ARTIFICIAL SOURCES', 72, 156);

  ctx.textAlign = 'center';
  ctx.fillText('EST. 1938', w * 0.5, 142);

  ctx.textAlign = 'right';
  ctx.fillText('NO', w - 72, 130);
  ctx.fillText('ARTIFICIAL', w - 72, 156);
  ctx.fillText('FLAVORS', w - 72, 182);

  // Top potato chips
  drawChipGraphic(ctx, w * 0.22, h * 0.22, 92, 68, -0.35, '#eec14b', '#d97706');
  drawChipGraphic(ctx, w * 0.78, h * 0.21, 96, 72, 0.4, '#f3ca58', flavor.color);

  // Lay's Medallion
  drawLaysMedallion(ctx, w * 0.5, h * 0.36, 178);

  // On-Pack Flavor Plaque
  const isLightPack = flavor.id === 'classic' || flavor.id === 'bacon-grilled-cheese';
  ctx.save();
  ctx.fillStyle = flavor.id === 'flamin-hot' ? '#141111' : 'rgba(255, 253, 248, 0.94)';
  const bannerY = h * 0.525;
  ctx.beginPath();
  ctx.roundRect(w * 0.14, bannerY - 48, w * 0.72, 108, 22);
  ctx.fill();

  ctx.fillStyle =
    flavor.id === 'flamin-hot' ? '#ffd21e' : isLightPack ? '#171310' : flavor.deep;
  const titleFontSize = flavor.lines.join(' ').length > 18 ? 36 : 46;
  ctx.font = `900 ${titleFontSize}px "Archivo Variable", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (flavor.lines.length === 1) {
    ctx.fillText(flavor.name.toUpperCase(), w * 0.5, bannerY + 2);
  } else {
    ctx.fillText(flavor.lines[0].toUpperCase(), w * 0.5, bannerY - 16);
    ctx.fillText(flavor.lines[1].toUpperCase(), w * 0.5, bannerY + 26);
  }
  ctx.restore();

  ctx.fillStyle = flavor.ink;
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('— REAL POTATOES —', w * 0.5, h * 0.61);

  drawFlavorGarnish(ctx, flavor, w, h);
  const chipTint = flavor.id === 'flamin-hot' ? '#e5392c' : '#eab543';
  const speckColor = flavor.id === 'sour-cream-onion' ? '#1e7a34' : flavor.deep;
  drawChipGraphic(ctx, w * 0.7, h * 0.71, 146, 108, -0.22, chipTint, speckColor);
  drawChipGraphic(ctx, w * 0.62, h * 0.77, 134, 98, 0.28, chipTint, speckColor);

  if (flavor.id === 'flamin-hot' || flavor.id === 'barbecue') {
    const botGrad = ctx.createLinearGradient(0, h * 0.82, 0, h);
    botGrad.addColorStop(0, 'rgba(15,10,10,0)');
    botGrad.addColorStop(0.5, 'rgba(15,10,10,0.88)');
    botGrad.addColorStop(1, '#100c0c');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.82, w, h * 0.18);
  }

  ctx.fillStyle =
    flavor.id === 'flamin-hot' || flavor.id === 'barbecue' ? '#fff8ee' : flavor.ink;
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('POTATO CHIPS', 68, h - 104);
  ctx.textAlign = 'right';
  ctx.fillText('NET WT. 8 OZ. (226.8g)', w - 68, h - 104);

  drawCrimpBand(ctx, 0, 0, w, 74, flavor.deep, flavor.glow);
  drawCrimpBand(ctx, 0, h - 74, w, 74, flavor.deep, flavor.color);
}

function drawBackPanel(ctx, flavor, ox, w, h) {
  ctx.save();
  ctx.translate(ox, 0);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, flavor.deep);
  bg.addColorStop(0.5, flavor.color);
  bg.addColorStop(1, flavor.deep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Center back lap seal stripe
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(w * 0.47, 74, w * 0.06, h - 148);

  // Left back card: Story & Notes
  ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
  ctx.beginPath();
  ctx.roundRect(58, 170, w * 0.41, 440, 18);
  ctx.fill();

  ctx.fillStyle = '#171310';
  ctx.font = '900 32px "Archivo Variable", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('REAL POTATOES.', 84, 232);
  ctx.fillText('PAPER-THIN CUT.', 84, 272);

  ctx.font = '500 22px Inter, sans-serif';
  ctx.fillStyle = '#3b332c';
  const lines = [
    'It all starts with farm-grown',
    'potatoes, cooked and seasoned',
    'to perfection so every crisp',
    'chip delivers unmistakable',
    `${flavor.name} crunch.`,
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 84, 330 + idx * 34);
  });

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = flavor.deep;
  ctx.fillText(`NOTES: ${flavor.ingredients.join(' · ').toUpperCase()}`, 84, 540);

  // Right back card: Nutrition Facts
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.roundRect(w * 0.54, 170, w * 0.4, 680, 14);
  ctx.fill();

  ctx.strokeStyle = '#171310';
  ctx.lineWidth = 4;
  ctx.strokeRect(w * 0.54 + 16, 188, w * 0.4 - 32, 644);

  const nx = w * 0.54 + 34;
  ctx.fillStyle = '#171310';
  ctx.font = '900 40px "Archivo Variable", sans-serif';
  ctx.fillText('Nutrition Facts', nx, 246);

  ctx.fillRect(nx, 266, w * 0.4 - 68, 10);
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillText('About 8 servings per container', nx, 302);
  ctx.fillText('Serving size   1 oz (28g / ~15 chips)', nx, 334);

  ctx.fillRect(nx, 354, w * 0.4 - 68, 14);
  ctx.font = '900 54px "Archivo Variable", sans-serif';
  ctx.fillText('Calories       160', nx, 418);
  ctx.fillRect(nx, 444, w * 0.4 - 68, 6);

  const nutrients = [
    ['Total Fat 10g', '13%'],
    ['  Saturated Fat 1.5g', '8%'],
    ['Sodium 170mg', '7%'],
    ['Total Carbohydrate 15g', '5%'],
    ['  Dietary Fiber 1g', '4%'],
    ['Protein 2g', ''],
  ];
  ctx.font = '600 23px Inter, sans-serif';
  nutrients.forEach(([label, pct], i) => {
    const ry = 492 + i * 50;
    ctx.textAlign = 'left';
    ctx.fillText(label, nx, ry);
    if (pct) {
      ctx.textAlign = 'right';
      ctx.fillText(pct, w * 0.94 - 34, ry);
    }
    ctx.fillStyle = 'rgba(23,19,16,0.22)';
    ctx.fillRect(nx, ry + 14, w * 0.4 - 68, 2);
    ctx.fillStyle = '#171310';
  });

  // Barcode
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(w * 0.58, h - 320, 260, 140);
  ctx.fillStyle = '#171310';
  for (let bx = 0; bx < 220; bx += 7) {
    const bw = bx % 21 === 0 ? 5 : 2;
    ctx.fillRect(w * 0.58 + 20 + bx, h - 300, bw, 92);
  }
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`0 28400 ${flavor.code}38 9`, w * 0.58 + 130, h - 190);

  drawCrimpBand(ctx, 0, 0, w, 74, flavor.deep, flavor.glow);
  drawCrimpBand(ctx, 0, h - 74, w, 74, flavor.deep, flavor.color);

  ctx.restore();
}

function drawAspectSafePanel(ctx, img, ox, w, h) {
  const imgAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
  const panelAspect = w / h;
  let drawW = w;
  let drawH = h;
  let dx = ox;
  let dy = 0;

  // Preserve authentic logo & label proportions (cover crop without stretching)
  if (Math.abs(imgAspect - panelAspect) > 0.02) {
    if (imgAspect > panelAspect) {
      drawH = h;
      drawW = h * imgAspect;
      dx = ox - (drawW - w) * 0.5;
    } else {
      drawW = w;
      drawH = w / imgAspect;
      dy = -(drawH - h) * 0.5;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, 0, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function loadImg(url) {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = url;
  });
}

export async function createFlavorPackTexture(flavor) {
  const panelW = 1024;
  const panelH = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = panelW * 2;
  canvas.height = panelH;
  const ctx = canvas.getContext('2d');

  drawFrontPanel(ctx, flavor, panelW, panelH);
  drawBackPanel(ctx, flavor, panelW, panelW, panelH);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  const manifest = await getPackManifest();
  const entry = manifest?.[flavor.id];
  const frontUrl = typeof entry === 'string' ? entry : entry?.front;
  const backUrl = typeof entry === 'object' ? entry?.back : null;

  if (frontUrl) {
    try {
      const img = await loadImg(frontUrl);
      drawAspectSafePanel(ctx, img, 0, panelW, panelH);
      texture.needsUpdate = true;
    } catch {
      // Keep generated fallback art
    }
  }

  if (backUrl) {
    try {
      const backImg = await loadImg(backUrl);
      drawAspectSafePanel(ctx, backImg, panelW, panelW, panelH);
      texture.needsUpdate = true;
    } catch {
      // Keep generated fallback back panel
    }
  }

  return texture;
}

export function createBagBumpTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const inCrimp = ny < 0.06 || ny > 0.94;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      let val = 128;
      if (inCrimp) {
        val = 128 + Math.sin(x * 0.85) * 90;
      } else {
        const crinkle =
          Math.sin(x * 0.06 + y * 0.03) * 14 +
          Math.cos(x * 0.03 - y * 0.08) * 12;
        val = 128 + crinkle;
      }
      const c = Math.max(0, Math.min(255, Math.round(val)));
      img.data[idx] = c;
      img.data[idx + 1] = c;
      img.data[idx + 2] = c;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

