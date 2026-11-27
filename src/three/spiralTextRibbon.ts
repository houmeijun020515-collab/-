import * as THREE from 'three';

export interface SpiralTextRibbonSystem {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  update: (smoothMorph: number, focusProgress: number, wishBoost: number) => void;
  dispose: () => void;
}

function drawCalligraphyRibbonCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Ultra-sheer pale blush silk veil so tree ornaments shine cleanly through
  const bandGrad = ctx.createLinearGradient(0, 0, 0, h);
  bandGrad.addColorStop(0.0, 'rgba(255, 205, 224, 0.0)');
  bandGrad.addColorStop(0.14, 'rgba(255, 205, 224, 0.07)');
  bandGrad.addColorStop(0.5, 'rgba(255, 214, 230, 0.11)');
  bandGrad.addColorStop(0.86, 'rgba(255, 205, 224, 0.07)');
  bandGrad.addColorStop(1.0, 'rgba(255, 205, 224, 0.0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, w, h);

  // Delicate hairline silk ribbon border threads
  ctx.strokeStyle = 'rgba(255, 206, 226, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(w, 14);
  ctx.moveTo(0, h - 14);
  ctx.lineTo(w, h - 14);
  ctx.stroke();

  // Elegant pale-pink cursive calligraphy "Merry Christmas"
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "400 88px 'Great Vibes', 'Brush Script MT', 'Segoe Script', 'Apple Chancery', cursive";

  ctx.shadowColor = 'rgba(255, 176, 208, 0.72)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255, 222, 235, 0.96)';
  ctx.fillText('Merry Christmas', w * 0.48, h * 0.54);

  // Tiny delicate sparkle separator between phrase repeats
  ctx.shadowBlur = 6;
  ctx.fillStyle = 'rgba(255, 232, 241, 0.82)';
  ctx.beginPath();
  const sx = w * 0.92;
  const sy = h * 0.5;
  ctx.moveTo(sx, sy - 9);
  ctx.lineTo(sx + 3, sy - 3);
  ctx.lineTo(sx + 9, sy);
  ctx.lineTo(sx + 3, sy + 3);
  ctx.lineTo(sx, sy + 9);
  ctx.lineTo(sx - 3, sy + 3);
  ctx.lineTo(sx - 9, sy);
  ctx.lineTo(sx - 3, sy - 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Builds a slender conical spiral silk ribbon carrying pale-pink cursive
 * "Merry Christmas" calligraphy around the Christmas tree silhouette.
 */
export function createSpiralTextRibbon(maxAnisotropy: number): SpiralTextRibbonSystem {
  const segments = 320;
  const turns = 2.65;
  const hMin = 0.08;
  const hMax = 0.85;
  const startAngle = Math.PI * 0.9;
  const totalAngle = Math.PI * 2 * turns;

  const treeHeight = 11.4;
  const baseRadius = 3.35;
  const yOffset = -4.65;

  const centerPts: THREE.Vector3[] = [];
  const upDirs: THREE.Vector3[] = [];
  const halfHeights: number[] = [];
  const cumLengths: number[] = [0];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const h = hMin + t * (hMax - hMin);
    const y = yOffset + h * treeHeight;
    const r = Math.max(0.45, baseRadius * (1.0 - h * 0.93) + 0.54);
    // Decreasing angle sweeps left-to-right across the +Z front so text reads naturally
    const angle = startAngle - t * totalAngle;

    const pt = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    centerPts.push(pt);
    if (i > 0) {
      cumLengths.push(cumLengths[i - 1] + pt.distanceTo(centerPts[i - 1]));
    }

    // Tilt ribbon gently along cone slope while staying predominantly upright
    const slopeTilt = -0.24;
    const up = new THREE.Vector3(
      Math.cos(angle) * slopeTilt,
      1.0,
      Math.sin(angle) * slopeTilt,
    ).normalize();
    upDirs.push(up);

    // Taper width subtly toward the top of the tree
    halfHeights.push(THREE.MathUtils.lerp(0.24, 0.16, t));
  }

  const vertexCount = (segments + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  // Arc-length tiling keeps cursive script proportions uniform from base to apex
  const tileWorldLength = 2.85;

  for (let i = 0; i <= segments; i++) {
    const pt = centerPts[i];
    const up = upDirs[i];
    const hh = halfHeights[i];
    const u = cumLengths[i] / tileWorldLength;

    const botIdx = i * 2;
    const topIdx = i * 2 + 1;

    positions[botIdx * 3] = pt.x - up.x * hh;
    positions[botIdx * 3 + 1] = pt.y - up.y * hh;
    positions[botIdx * 3 + 2] = pt.z - up.z * hh;
    uvs[botIdx * 2] = u;
    uvs[botIdx * 2 + 1] = 0;

    positions[topIdx * 3] = pt.x + up.x * hh;
    positions[topIdx * 3 + 1] = pt.y + up.y * hh;
    positions[topIdx * 3 + 2] = pt.z + up.z * hh;
    uvs[topIdx * 2] = u;
    uvs[topIdx * 2 + 1] = 1;

    if (i < segments) {
      const b0 = botIdx;
      const t0 = topIdx;
      const b1 = (i + 1) * 2;
      const t1 = (i + 1) * 2 + 1;
      // Outward-facing CCW triangles so front wrap reads cleanly without rear mirrored text
      indices.push(b0, b1, t1);
      indices.push(b0, t1, t0);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  drawCalligraphyRibbonCanvas(canvas);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  let active = true;
  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts
      .load("88px 'Great Vibes'")
      .then(() => document.fonts.ready)
      .then(() => {
        if (!active) return;
        drawCalligraphyRibbonCanvas(canvas);
        texture.needsUpdate = true;
      })
      .catch(() => {
        // Fallback cursive script already rendered
      });
  }

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 4;

  const update = (smoothMorph: number, focusProgress: number, wishBoost: number) => {
    const baseVis = (1 - smoothMorph) * (1 - focusProgress * 0.9);
    const alpha = Math.max(0, Math.min(1, baseVis * (0.9 + wishBoost * 0.1)));
    material.opacity = alpha;
    mesh.visible = alpha > 0.015;
  };

  const dispose = () => {
    active = false;
    geometry.dispose();
    texture.dispose();
    material.dispose();
  };

  return { mesh, update, dispose };
}
