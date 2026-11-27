import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PhotoItem } from '../types/christmas';

/**
 * Generates a curved J-hook candy cane geometry along a CatmullRomCurve3.
 */
export function createCandyCaneGeometry(): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(0, 0.22, 0),
    new THREE.Vector3(0.03, 0.36, 0),
    new THREE.Vector3(0.13, 0.43, 0),
    new THREE.Vector3(0.24, 0.38, 0),
    new THREE.Vector3(0.28, 0.26, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 28, 0.055, 12, false);
  geo.center();
  return geo;
}

/**
 * Generates a crisp diagonal candy-cane stripe CanvasTexture (SRGBColorSpace).
 */
export function createCandyCaneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm porcelain cream base
  ctx.fillStyle = '#FAF3E6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Diagonal crimson stripes + thin metallic gold accent line
  ctx.save();
  const stripeSpacing = 64;
  for (let y = -canvas.height; y < canvas.height * 2; y += stripeSpacing) {
    // Rich Christmas crimson band
    ctx.fillStyle = '#B5172E';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75 + 26);
    ctx.lineTo(0, y + 26);
    ctx.closePath();
    ctx.fill();

    // Fine gold-leaf pinstripe beside the crimson band
    ctx.fillStyle = '#D9B44A';
    ctx.beginPath();
    ctx.moveTo(0, y + 28);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75 + 28);
    ctx.lineTo(canvas.width, y + canvas.width * 0.75 + 33);
    ctx.lineTo(0, y + 33);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3.5);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a beveled gift cube geometry with smooth edges for specular highlights.
 */
export function createGiftBoxGeometry(): RoundedBoxGeometry {
  return new RoundedBoxGeometry(0.66, 0.66, 0.66, 3, 0.065);
}

/**
 * Generates a luxury satin ribbon-wrapped gift box texture (neutral grayscale/gold so instanceColor tints cleanly).
 */
export function createGiftBoxTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base bright neutral with subtle woven paper grain so setColorAt tints richly
  ctx.fillStyle = '#EAEAEA';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cross-hatch metallic shimmer grain
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 512; i += 8) {
    ctx.fillRect(i, 0, 2, 512);
    ctx.fillRect(0, i, 512, 2);
  }

  // Champagne gold crossed satin ribbon bands
  const gradV = ctx.createLinearGradient(212, 0, 300, 0);
  gradV.addColorStop(0, '#B58E28');
  gradV.addColorStop(0.25, '#F5DB82');
  gradV.addColorStop(0.5, '#FFF2B8');
  gradV.addColorStop(0.75, '#E5C054');
  gradV.addColorStop(1, '#9E781E');

  ctx.fillStyle = gradV;
  ctx.fillRect(216, 0, 80, 512);

  const gradH = ctx.createLinearGradient(0, 212, 0, 300);
  gradH.addColorStop(0, '#B58E28');
  gradH.addColorStop(0.25, '#F5DB82');
  gradH.addColorStop(0.5, '#FFF2B8');
  gradH.addColorStop(0.75, '#E5C054');
  gradH.addColorStop(1, '#9E781E');

  ctx.fillStyle = gradH;
  ctx.fillRect(0, 216, 512, 80);

  // Thin crisp highlight trim along ribbon edges
  ctx.fillStyle = 'rgba(255, 250, 224, 0.65)';
  ctx.fillRect(214, 0, 3, 512);
  ctx.fillRect(295, 0, 3, 512);
  ctx.fillRect(0, 214, 512, 3);
  ctx.fillRect(0, 295, 512, 3);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a fine metallic-flake sparkle map (for roughnessMap & subtle bumpMap)
 * so glossy baubles shimmer with crisp highlights under their clearcoat lacquer.
 */
export function createBaubleSparkleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Smooth glossy base (~0.18 roughness value)
  ctx.fillStyle = 'rgb(46, 46, 46)';
  ctx.fillRect(0, 0, size, size);

  // Micro metallic shimmer flecks (mirror-smooth low roughness + subtle faceted variation)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.6 + Math.random() * 1.4;
    const isMirrorGlint = Math.random() > 0.35;
    const v = isMirrorGlint ? 8 + Math.floor(Math.random() * 16) : 68 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a crisp, unmistakable 5-pointed golden Christmas star topper with delicate surrounding light rays.
 */
export function createStarTopperGroup(): THREE.Group {
  const group = new THREE.Group();

  const goldPrimaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E8C358'),
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.45,
    clearcoatRoughness: 0.16,
    emissive: new THREE.Color('#5A3D0A'),
    emissiveIntensity: 0.2,
  });

  const goldFacetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F5D97E'),
    metalness: 0.88,
    roughness: 0.24,
    emissive: new THREE.Color('#785212'),
    emissiveIntensity: 0.26,
  });

  const rayGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FFE296'),
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Helper to create 5-point star shape with top point pointing straight up (+Y)
  const makeStarShape = (points: number, outerR: number, innerR: number): THREE.Shape => {
    const shape = new THREE.Shape();
    const step = Math.PI / points;
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = i * step + Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  };

  // 1. Primary crisp 5-pointed beveled star
  const primaryGeo = new THREE.ExtrudeGeometry(makeStarShape(5, 0.98, 0.39), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  primaryGeo.center();
  const primaryStar = new THREE.Mesh(primaryGeo, goldPrimaryMat);
  group.add(primaryStar);

  // 2. Raised inner 5-pointed faceted jewel medallion (front & back relief)
  const innerGeo = new THREE.ExtrudeGeometry(makeStarShape(5, 0.48, 0.21), {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  innerGeo.center();
  const innerStar = new THREE.Mesh(innerGeo, goldFacetMat);
  group.add(innerStar);

  // 3. Delicate thin golden ring behind star
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.64, 0.012, 12, 64),
    goldPrimaryMat,
  );
  group.add(haloRing);

  // 4. Subtle radiating light rays around the 5-pointed star (10 slender beams)
  const rayGeo = new THREE.CylinderGeometry(0.002, 0.014, 0.44, 6);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 10;
    const isMajor = i % 2 === 0;
    const dist = isMajor ? 1.12 : 0.92;
    const ray = new THREE.Mesh(rayGeo, rayGlowMat);
    ray.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist, 0);
    ray.rotation.z = angle - Math.PI / 2;
    ray.scale.set(1, isMajor ? 1.05 : 0.72, 1);
    group.add(ray);
  }

  // 5. Lathe finial collar at base connecting smoothly to tree apex
  const collarPoints = [
    new THREE.Vector2(0.0, -0.98),
    new THREE.Vector2(0.13, -0.98),
    new THREE.Vector2(0.16, -0.82),
    new THREE.Vector2(0.07, -0.66),
    new THREE.Vector2(0.11, -0.56),
    new THREE.Vector2(0.0, -0.56),
  ];
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPoints, 24), goldPrimaryMat);
  group.add(collar);

  return group;
}

/**
 * Generates a soft radial bokeh/glow sprite texture for halo accents and ground shadow.
 */
export function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates 8 curated procedural Christmas art cards so the Photo Cloud is vibrant on initial launch
 * even before the user uploads personal photos.
 */
export function createDefaultHolidayPhotos(): PhotoItem[] {
  const presets = [
    {
      title: '冬夜星芒 · Winter Starlight',
      bgTop: '#0B241B',
      bgBottom: '#163D2E',
      accent: '#F1CA64',
      motif: 'star',
    },
    {
      title: '金松映雪 · Gilded Pine',
      bgTop: '#1A0B10',
      bgBottom: '#4A1220',
      accent: '#F5D67B',
      motif: 'tree',
    },
    {
      title: '绯红颂歌 · Crimson Carol',
      bgTop: '#2B0910',
      bgBottom: '#6E1423',
      accent: '#FAE3A5',
      motif: 'bauble',
    },
    {
      title: '鎏金花环 · Golden Wreath',
      bgTop: '#0E1C16',
      bgBottom: '#1F3A2E',
      accent: '#E9C45A',
      motif: 'wreath',
    },
    {
      title: '林海初雪 · First Snowfall',
      bgTop: '#101824',
      bgBottom: '#1E3446',
      accent: '#F3D682',
      motif: 'snowflake',
    },
    {
      title: '璀璨时刻 · Champagne Eve',
      bgTop: '#261C0A',
      bgBottom: '#4D3812',
      accent: '#FFE599',
      motif: 'sparkles',
    },
    {
      title: '暖烛松枝 · Candlelit Fir',
      bgTop: '#18120B',
      bgBottom: '#3B2814',
      accent: '#F7CE68',
      motif: 'candle',
    },
    {
      title: '星愿永恒 · Eternal Wish',
      bgTop: '#1C0D14',
      bgBottom: '#3D1524',
      accent: '#F2CC6B',
      motif: 'crescent',
    },
  ];

  return presets.map((preset, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d')!;

    // Rich vertical gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, 640);
    grad.addColorStop(0, preset.bgTop);
    grad.addColorStop(1, preset.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    // Subtle radial ambient glow in center
    const rad = ctx.createRadialGradient(256, 260, 20, 256, 260, 230);
    rad.addColorStop(0, 'rgba(245, 212, 120, 0.28)');
    rad.addColorStop(0.5, 'rgba(245, 212, 120, 0.08)');
    rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 640);

    // Fine gold editorial double hairline border
    ctx.strokeStyle = 'rgba(241, 202, 100, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 464, 592);
    ctx.strokeStyle = 'rgba(241, 202, 100, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(34, 34, 444, 572);

    // Background delicate snow/stardust dots
    for (let s = 0; s < 38; s++) {
      const sx = ((s * 97 + index * 43) % 420) + 46;
      const sy = ((s * 131 + index * 71) % 430) + 46;
      const sr = (s % 3) * 1.1 + 1;
      ctx.fillStyle = `rgba(255, 236, 178, ${0.22 + (s % 4) * 0.14})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center artwork motif
    ctx.save();
    ctx.translate(256, 265);
    ctx.strokeStyle = preset.accent;
    ctx.fillStyle = preset.accent;

    if (preset.motif === 'star' || preset.motif === 'sparkles') {
      ctx.lineWidth = 3;
      for (let r = 0; r < 8; r++) {
        ctx.save();
        ctx.rotate((r * Math.PI) / 4);
        const len = r % 2 === 0 ? 115 : 68;
        ctx.beginPath();
        ctx.moveTo(0, -len);
        ctx.lineTo(14, -14);
        ctx.lineTo(0, 0);
        ctx.lineTo(-14, -14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 126, 0, Math.PI * 2);
      ctx.stroke();
    } else if (preset.motif === 'tree') {
      for (let tier = 0; tier < 4; tier++) {
        const yTop = -120 + tier * 52;
        const halfW = 36 + tier * 26;
        ctx.beginPath();
        ctx.moveTo(0, yTop);
        ctx.lineTo(halfW, yTop + 62);
        ctx.lineTo(-halfW, yTop + 62);
        ctx.closePath();
        ctx.fillStyle = tier % 2 === 0 ? '#D4AF37' : '#2D6A4F';
        ctx.fill();
        ctx.strokeStyle = '#F7DF8E';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (preset.motif === 'bauble') {
      ctx.fillStyle = '#B81D33';
      ctx.beginPath();
      ctx.arc(0, 15, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#F5D67B';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 15, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#F5D67B';
      ctx.fillRect(-20, -96, 40, 22);
    } else if (preset.motif === 'wreath') {
      ctx.lineWidth = 18;
      ctx.strokeStyle = '#245940';
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#E9C45A';
      ctx.beginPath();
      ctx.arc(0, 0, 102, 0, Math.PI * 2);
      ctx.stroke();
      for (let b = 0; b < 12; b++) {
        const a = (b / 12) * Math.PI * 2;
        ctx.fillStyle = b % 3 === 0 ? '#C41E3A' : '#F3D06B';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 88, Math.sin(a) * 88, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (preset.motif === 'snowflake') {
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -110);
        ctx.moveTo(0, -55);
        ctx.lineTo(-24, -78);
        ctx.moveTo(0, -55);
        ctx.lineTo(24, -78);
        ctx.moveTo(0, -85);
        ctx.lineTo(-16, -100);
        ctx.moveTo(0, -85);
        ctx.lineTo(16, -100);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Candle / Crescent
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#F7CE68';
      ctx.beginPath();
      ctx.ellipse(0, -45, 16, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF3E6';
      ctx.fillRect(-24, -5, 48, 95);
    }
    ctx.restore();

    // Bottom editorial typography
    ctx.fillStyle = '#F7E7B4';
    ctx.textAlign = 'center';
    ctx.font = '600 26px Georgia, "Noto Serif SC", serif';
    ctx.fillText(preset.title.split(' · ')[0], 256, 515);

    ctx.fillStyle = 'rgba(247, 231, 180, 0.7)';
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText(preset.title.split(' · ')[1] ?? 'Lumière Noël', 256, 550);

    return {
      id: `default-${index}`,
      title: preset.title,
      url: canvas.toDataURL('image/png'),
      isUserUploaded: false,
      aspectRatio: 512 / 640,
    };
  });
}

/**
 * Normalizes ExtrudeGeometry UVs cleanly to [0, 1] across its XY bounding box
 * so CanvasTextures map edge-to-edge without coordinate distortion.
 */
function normalizePlanarUVs(geo: THREE.BufferGeometry): void {
  geo.center();
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const w = Math.max(0.0001, box.max.x - box.min.x);
  const h = Math.max(0.0001, box.max.y - box.min.y);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - box.min.x) / w;
    const v = (pos.getY(i) - box.min.y) / h;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Generates a cute plump beveled Gingerbread Man cookie geometry facing +Z.
 */
export function createGingerbreadGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Start at top-right of head and trace clockwise around silhouette
  s.moveTo(0, 0.38);
  s.bezierCurveTo(0.13, 0.38, 0.15, 0.24, 0.08, 0.15);
  // Right arm out & round hand
  s.lineTo(0.24, 0.14);
  s.bezierCurveTo(0.32, 0.14, 0.32, 0.01, 0.24, 0.0);
  s.lineTo(0.11, 0.01);
  // Waist & right leg
  s.lineTo(0.16, -0.26);
  s.bezierCurveTo(0.18, -0.36, 0.06, -0.37, 0.04, -0.27);
  s.lineTo(0.0, -0.14);
  // Left leg
  s.lineTo(-0.04, -0.27);
  s.bezierCurveTo(-0.06, -0.37, -0.18, -0.36, -0.16, -0.26);
  s.lineTo(-0.11, 0.01);
  // Left arm out & round hand
  s.lineTo(-0.24, 0.0);
  s.bezierCurveTo(-0.32, 0.01, -0.32, 0.14, -0.24, 0.14);
  s.lineTo(-0.08, 0.15);
  // Left side of head back to top
  s.bezierCurveTo(-0.15, 0.24, -0.13, 0.38, 0, 0.38);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 4,
    curveSegments: 16,
  });
  normalizePlanarUVs(geo);
  return geo;
}

/**
 * Generates a warm baked cookie CanvasTexture with royal icing face, bowtie & buttons.
 */
export function createGingerbreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Warm golden-caramel baked gingerbread crust gradient
  const grad = ctx.createRadialGradient(128, 150, 20, 128, 160, 165);
  grad.addColorStop(0, '#E39554');
  grad.addColorStop(0.65, '#CA7A3E');
  grad.addColorStop(1, '#A65B28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  // Subtle baked sugar sparkle specks
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 195, 0.16)' : 'rgba(92, 42, 14, 0.16)';
    ctx.fillRect(Math.random() * 256, Math.random() * 320, 2, 2);
  }

  // Icing eyes
  ctx.fillStyle = '#FFF9EE';
  ctx.beginPath();
  ctx.arc(109, 64, 7.5, 0, Math.PI * 2);
  ctx.arc(147, 64, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2B1810';
  ctx.beginPath();
  ctx.arc(110, 64, 3.8, 0, Math.PI * 2);
  ctx.arc(146, 64, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(232, 92, 108, 0.65)';
  ctx.beginPath();
  ctx.ellipse(98, 79, 8, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(158, 79, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smiling icing mouth
  ctx.strokeStyle = '#FFF9EE';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 74, 15, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  // Festive crimson icing bowtie
  ctx.fillStyle = '#C92038';
  ctx.beginPath();
  ctx.moveTo(128, 118);
  ctx.lineTo(106, 107);
  ctx.lineTo(106, 129);
  ctx.closePath();
  ctx.moveTo(128, 118);
  ctx.lineTo(150, 107);
  ctx.lineTo(150, 129);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F2CA52';
  ctx.beginPath();
  ctx.arc(128, 118, 5, 0, Math.PI * 2);
  ctx.fill();

  // Gumdrop icing buttons (crimson & emerald)
  const buttons = [
    { y: 152, color: '#247A4E' },
    { y: 184, color: '#C92038' },
  ];
  for (const b of buttons) {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(128, b.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(125, b.y - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Royal icing cuff squiggles on wrists & ankles
  ctx.strokeStyle = '#FFF7EA';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(32, 134);
  ctx.lineTo(32, 174);
  ctx.moveTo(224, 134);
  ctx.lineTo(224, 174);
  ctx.moveTo(74, 278);
  ctx.lineTo(106, 278);
  ctx.moveTo(150, 278);
  ctx.lineTo(182, 278);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a plump beveled Christmas Stocking geometry facing +Z.
 */
export function createStockingGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.14, 0.34);
  s.lineTo(0.12, 0.34);
  s.lineTo(0.12, 0.04);
  // Foot curving right to plump rounded toe
  s.bezierCurveTo(0.14, -0.05, 0.28, -0.08, 0.29, -0.21);
  s.bezierCurveTo(0.29, -0.33, 0.14, -0.35, -0.02, -0.33);
  // Rounded heel back up left side
  s.bezierCurveTo(-0.16, -0.32, -0.18, -0.18, -0.14, -0.05);
  s.lineTo(-0.14, 0.34);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 16,
  });
  normalizePlanarUVs(geo);
  return geo;
}

/**
 * Generates a festive crimson-knit Christmas Stocking CanvasTexture with fluffy cream cuff & gold trim.
 */
export function createStockingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Rich crimson knit body
  ctx.fillStyle = '#B81B31';
  ctx.fillRect(0, 0, 256, 320);

  // Subtle knit stitch weave
  ctx.strokeStyle = 'rgba(255, 220, 220, 0.12)';
  ctx.lineWidth = 2;
  for (let y = 78; y < 320; y += 14) {
    for (let x = 0; x < 256; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6, y + 8);
      ctx.lineTo(x + 12, y);
      ctx.stroke();
    }
  }

  // Cream faux-fur toe & heel patches
  ctx.fillStyle = '#F7EFE2';
  ctx.beginPath();
  ctx.arc(225, 272, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(24, 276, 38, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy snowy-cream top cuff + golden trim band
  const cuffGrad = ctx.createLinearGradient(0, 0, 0, 82);
  cuffGrad.addColorStop(0, '#FFFDF7');
  cuffGrad.addColorStop(0.75, '#F5EBDC');
  cuffGrad.addColorStop(1, '#E2D4BE');
  ctx.fillStyle = cuffGrad;
  ctx.fillRect(0, 0, 256, 82);

  // Gold ribbon trim separating cuff & crimson knit
  ctx.fillStyle = '#E5BE53';
  ctx.fillRect(0, 78, 256, 10);

  // Embroidered golden snowflake accent on ankle
  ctx.save();
  ctx.translate(92, 162);
  ctx.strokeStyle = '#F2CE6B';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -24);
    ctx.moveTo(0, -14);
    ctx.lineTo(-7, -20);
    ctx.moveTo(0, -14);
    ctx.lineTo(7, -20);
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates an evergreen Christmas Wreath torus geometry facing +Z.
 */
export function createWreathGeometry(): THREE.TorusGeometry {
  return new THREE.TorusGeometry(0.24, 0.075, 16, 32);
}

/**
 * Generates a lush pine-needle wreath texture wrapped with gold ribbon, crimson berries, and a festive top bow.
 */
export function createWreathTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Vibrant spruce green foliage base
  ctx.fillStyle = '#1E5A3B';
  ctx.fillRect(0, 0, 512, 256);

  // Layered evergreen pine-needle strokes
  const greens = ['#256F48', '#338C5C', '#184A30', '#41A36D'];
  for (let i = 0; i < 950; i++) {
    ctx.strokeStyle = greens[i % greens.length];
    ctx.lineWidth = 2.4;
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const ang = (Math.random() - 0.5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * 16, y + Math.sin(ang) * 16);
    ctx.stroke();
  }

  // Bold diagonal champagne-gold spiral ribbon wrap around the ring
  ctx.strokeStyle = '#F7D469';
  ctx.lineWidth = 15;
  for (let u = -128; u <= 640; u += 64) {
    ctx.beginPath();
    ctx.moveTo(u, 0);
    ctx.lineTo(u + 64, 256);
    ctx.stroke();
  }

  // Bright crimson holly berry clusters
  for (let i = 0; i < 16; i++) {
    const bx = ((i + 0.5) / 16) * 512;
    const by = 90 + Math.sin(i * 2.1) * 52;
    const offsets = [
      [0, 0],
      [9, 7],
      [-8, 8],
    ];
    for (const [ox, oy] of offsets) {
      ctx.fillStyle = '#E0243F';
      ctx.beginPath();
      ctx.arc(bx + ox, by + oy, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(bx + ox - 1.8, by + oy - 1.8, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bold crimson & gold bow accent around U = 0.25 (top of the upright torus)
  ctx.fillStyle = '#D41C38';
  ctx.fillRect(98, 28, 60, 200);
  ctx.fillStyle = '#FFE078';
  ctx.fillRect(118, 28, 20, 200);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}
