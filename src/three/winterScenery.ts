import * as THREE from 'three';
import { createLogCabin } from './logCabin';
import { createIceSkaters3D } from './iceSkaters3D';

/**
 * Returns the exact terrain height at world (x, z) so the tree, cabin, Santa,
 * reindeer, and distant pine trees all sit flush on the snow surface.
 */
export function getSnowGroundHeight(x: number, z: number): number {
  const baseY = -4.95;
  const r = Math.hypot(x, z);

  const smooth = (edge0: number, edge1: number, val: number) => {
    const u = Math.min(1, Math.max(0, (val - edge0) / (edge1 - edge0)));
    return u * u * (3 - 2 * u);
  };

  // Keep tree skirt & ground glow level, plus level pad under log cabin & Santa
  const treeFlat = smooth(4.25, 6.8, r);
  const cabinDist = Math.hypot(x - 6.95, z + 1.62);
  const cabinFlat = smooth(2.2, 4.4, cabinDist);

  // Soft, gentle undulating snowdrifts across the open clearing
  const driftWave =
    (Math.sin(x * 0.25 + 0.4) * Math.cos(z * 0.22 - 0.35) * 0.14 +
      Math.sin(x * 0.13 - z * 0.16 + 0.85) * 0.11 +
      Math.cos(x * 0.36 + z * 0.29) * 0.045 +
      0.06) *
    treeFlat *
    cabinFlat;

  if (r <= 9.4) {
    return baseY + driftWave;
  }

  const blend = smooth(9.4, 23.4, r);
  const hills =
    Math.sin(x * 0.11) * Math.cos(z * 0.11) * 1.45 +
    Math.sin(x * 0.23 + 1.1) * Math.sin(z * 0.19 - 0.5) * 0.55 +
    0.85;
  return baseY + driftWave * (1 - blend * 0.45) + blend * Math.max(0, hills);
}

export interface ReindeerRig {
  group: THREE.Group;
  headPivot: THREE.Group;
  legFL: THREE.Group;
  legFR: THREE.Group;
  legBL: THREE.Group;
  legBR: THREE.Group;
  tailPivot: THREE.Group;
  noseMat: THREE.MeshStandardMaterial;
  scaleFactor: number;
}

export interface SantaRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  hatPomPivot: THREE.Group;
}

export interface WinterScenerySystem {
  group: THREE.Group;
  update: (
    delta: number,
    elapsedTime: number,
    wishBoost: number,
    treeSpinAngle: number,
    smoothMorph: number,
    focusProgress: number,
  ) => void;
  setPixelRatio: (ratio: number) => void;
  dispose: () => void;
}

function createSkyDome(): { mesh: THREE.Mesh; dispose: () => void } {
  const geo = new THREE.SphereGeometry(92, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        float horizonBlend = smoothstep(0.32, 0.62, h);
        float zenithBlend = smoothstep(0.55, 0.96, h);

        // Crisp winter twilight sky: clear deep blue horizon -> indigo midnight zenith
        vec3 horizonCol = vec3(0.075, 0.135, 0.215);
        vec3 midSkyCol  = vec3(0.045, 0.095, 0.175);
        vec3 zenithCol  = vec3(0.02, 0.045, 0.095);

        vec3 col = mix(horizonCol, midSkyCol, horizonBlend);
        col = mix(col, zenithCol, zenithBlend);

        // Subtle cool moonlit glow on the horizon behind the tree
        vec3 moonDir = normalize(vec3(-0.48, 0.36, -0.80));
        float moonDot = max(0.0, dot(dir, moonDir));
        float moonHalo = pow(moonDot, 10.0) * 0.22 + pow(moonDot, 160.0) * 0.75;
        col += vec3(0.68, 0.80, 0.95) * moonHalo;

        // Delicate twinkling sky stars above the horizon
        if (dir.y > 0.08) {
          vec3 starCell = floor(dir * 165.0);
          float s = hash(starCell);
          if (s > 0.992) {
            float twinkle = 0.55 + 0.45 * sin(uTime * (1.8 + s * 4.0) + s * 60.0);
            float elevFade = smoothstep(0.08, 0.32, dir.y);
            col += vec3(0.85, 0.91, 1.0) * twinkle * elevFade * 0.65;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

function createSnowTerrain(): {
  mesh: THREE.Mesh;
  update: (elapsedTime: number, wishBoost: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.PlaneGeometry(140, 140, 136, 136);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, getSnowGroundHeight(x, z));
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uWishBoost: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWishBoost;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += amp * noise2D(p);
          p = rot * p * 2.02 + vec2(11.3, 7.1);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float r = length(xz);
        vec3 N = normalize(vWorldNormal);

        // 1. Soft undulating snowdrift shading & airy twilight gradients
        vec3 moonDir = normalize(vec3(-0.48, 0.56, -0.68));
        float moonDiff = clamp(dot(N, moonDir), 0.0, 1.0);

        float macroDrift = fbm(xz * 0.18 + vec2(2.4, -1.7));
        float windRipple = noise2D(vec2(xz.x * 0.42 + macroDrift * 1.4, xz.y * 0.68 - macroDrift * 0.9));
        float elevTint = smoothstep(-0.08, 0.35, vWorldPos.y + 4.95);

        float lightFactor = clamp(
          0.34 + moonDiff * 0.42 + macroDrift * 0.22 + windRipple * 0.10 + elevTint * 0.14,
          0.0,
          1.0
        );

        vec3 troughCol   = vec3(0.36, 0.47, 0.63); // Soft indigo-slate snow shadow
        vec3 midSnowCol  = vec3(0.64, 0.74, 0.86); // Misty twilight powder blue
        vec3 crestCol    = vec3(0.85, 0.91, 0.98); // Moonlit frosted highlight

        vec3 snowCol = mix(troughCol, midSnowCol, smoothstep(0.18, 0.62, lightFactor));
        snowCol = mix(snowCol, crestCol, smoothstep(0.58, 0.95, lightFactor));

        // 2. Ambient festive & architectural light/shadow pools
        // Soft core shadow right under the Christmas tree's lower boughs
        float treeShadow = 1.0 - smoothstep(0.4, 3.1, r);
        snowCol = mix(snowCol, vec3(0.22, 0.31, 0.45), treeShadow * 0.44);

        // Diffused golden-amber festive glow halo around the tree
        float treeRing = smoothstep(1.2, 2.7, r) * (1.0 - smoothstep(2.7, 6.4, r));
        snowCol += vec3(0.95, 0.75, 0.44) * treeRing * (0.14 + uWishBoost * 0.12);

        // Warm golden window/hearth light spilling onto the snow near the log cabin & Santa
        float cabinDist = length(xz - vec2(6.85, -1.48));
        float cabinGlow = 1.0 - smoothstep(0.8, 5.2, cabinDist);
        snowCol += vec3(1.0, 0.72, 0.38) * (cabinGlow * cabinGlow) * (0.24 + uWishBoost * 0.08);

        // Subtle moonlit sheen across the left skating snowfield
        float skateZone = 1.0 - smoothstep(1.2, 5.2, length(xz - vec2(-6.8, -0.3)));
        snowCol += vec3(0.12, 0.18, 0.28) * skateZone * 0.35;

        // 3. Localized fine snow-grain veil & sparse scattered snowflake specks
        float detailFade = 1.0 - smoothstep(11.0, 30.0, r);
        float patchMask = smoothstep(0.42, 0.78, noise2D(xz * 0.31 + vec2(4.2, -3.5)));

        // Faint powdery snow grain
        float grain = noise2D(xz * 11.5) - 0.5;
        snowCol += vec3(0.055, 0.065, 0.08) * grain * (0.35 + 0.65 * patchMask) * detailFade;

        // Sparse scattered tiny snowflake flecks in localized patches (layer A + B)
        vec2 gridA = xz * 2.4;
        vec2 idA = floor(gridA);
        vec2 uvA = fract(gridA) - 0.5;
        float rndA = hash21(idA);
        vec2 jitterA = vec2(hash21(idA + 13.7), hash21(idA + 29.3)) - 0.5;
        float distA = length(uvA - jitterA * 0.58);
        float flakeA = step(0.76, rndA) * smoothstep(0.13, 0.025, distA);

        vec2 gridB = xz * 4.3 + vec2(3.7, 1.9);
        vec2 idB = floor(gridB);
        vec2 uvB = fract(gridB) - 0.5;
        float rndB = hash21(idB);
        vec2 jitterB = vec2(hash21(idB + 7.1), hash21(idB + 19.4)) - 0.5;
        float distB = length(uvB - jitterB * 0.62);
        float flakeB = step(0.81, rndB) * smoothstep(0.11, 0.02, distB);

        // Delicate occasional frost-crystal twinkle
        float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + rndB * 3.0) + rndB * 48.0);
        float sparkle = step(0.92, rndB) * smoothstep(0.09, 0.015, distB) * twinkle;

        float localFlakes = (flakeA * 0.16 + flakeB * 0.14 + sparkle * 0.24) * patchMask * detailFade;
        snowCol = mix(snowCol, vec3(0.96, 0.98, 1.0), clamp(localFlakes, 0.0, 0.55));

        // 4. Soft atmospheric edge transition blending seamlessly into the twilight night sky
        vec3 skyHorizonCol = vec3(0.075, 0.135, 0.215);
        float horizonBlend = smoothstep(14.5, 52.0, r);
        vec3 finalCol = mix(snowCol, skyHorizonCol, horizonBlend);

        float edgeAlpha = 1.0 - smoothstep(26.0, 62.0, r);
        if (edgeAlpha < 0.01) discard;

        gl_FragColor = vec4(finalCol, edgeAlpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;

  return {
    mesh,
    update: (elapsedTime: number, wishBoost: number) => {
      mat.uniforms.uTime.value = elapsedTime;
      mat.uniforms.uWishBoost.value = wishBoost;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

function createDistantPineRing(isSoftwareGl: boolean): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const count = 48;

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.2, 7);
  trunkGeo.translate(0, 0.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2C1E17'),
    roughness: 0.9,
  });

  const foliageGeo = new THREE.ConeGeometry(1.15, 3.6, 8);
  foliageGeo.translate(0, 2.5, 0);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#19382C'),
    roughness: 0.88,
    metalness: 0.04,
  });

  const snowCapGeo = new THREE.ConeGeometry(0.76, 1.45, 8);
  snowCapGeo.translate(0, 3.62, 0);
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DCE9F5'),
    roughness: 0.82,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const foliages = new THREE.InstancedMesh(foliageGeo, foliageMat, count);
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);
  foliages.castShadow = !isSoftwareGl;
  foliages.receiveShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
    const radius = 21 + (i % 4) * 5.2 + Math.random() * 4.2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getSnowGroundHeight(x, z) - 0.08;
    const scale = 0.85 + Math.random() * 1.15;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + Math.random() * 0.35), scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    foliages.setMatrixAt(i, dummy.matrix);
    snowCaps.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  foliages.instanceMatrix.needsUpdate = true;
  snowCaps.instanceMatrix.needsUpdate = true;

  group.add(trunks, foliages, snowCaps);

  return {
    group,
    dispose: () => {
      trunkGeo.dispose();
      trunkMat.dispose();
      foliageGeo.dispose();
      foliageMat.dispose();
      snowCapGeo.dispose();
      snowCapMat.dispose();
    },
  };
}

function createSnowfallSystem(count = 1600): {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  dispose: () => void;
} {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3); // x=speed, y=swayPhase, z=size

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 44;
    positions[i * 3 + 1] = Math.random() * 26 - 5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 44;

    seeds[i * 3] = 0.85 + Math.random() * 1.35; // fall speed
    seeds[i * 3 + 1] = Math.random() * Math.PI * 2; // sway phase
    seeds[i * 3 + 2] = 4.2 + Math.random() * 6.2; // crisp smaller snow particle size
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute vec3 aSeed;
      varying float vAlpha;

      void main() {
        vec3 pos = position;
        float speed = aSeed.x;
        float phase = aSeed.y;
        float size = aSeed.z;

        // Loop Y cleanly within [-5.0, 21.0]
        float heightSpan = 26.0;
        pos.y = mod(pos.y - (-5.0) - uTime * speed, heightSpan) + (-5.0);

        // Gentle winter breeze sway
        pos.x += sin(uTime * 0.65 + phase) * 0.75;
        pos.z += cos(uTime * 0.55 + phase * 1.3) * 0.75;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(1.0, -mvPosition.z);

        // Fade near ground, ceiling, and right in front of the camera lens so bottom stays crisp
        float bottomFade = smoothstep(-5.0, -3.2, pos.y);
        float topFade = 1.0 - smoothstep(18.0, 21.0, pos.y);
        float nearFade = smoothstep(4.5, 9.5, -mvPosition.z);
        vAlpha = bottomFade * topFade * nearFade * 0.66;

        gl_PointSize = clamp(size * uPixelRatio * (10.0 / dist), 1.2, 10.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = smoothstep(0.48, 0.16, d);
        gl_FragColor = vec4(0.94, 0.97, 1.0, soft * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;

  return {
    points,
    material,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * Builds a cute composite 12+ part animated Reindeer (with glowing Rudolph nose!).
 */
function createCuteReindeer(scaleFactor = 1.0, isRudolph = true): ReindeerRig {
  const group = new THREE.Group();
  group.scale.setScalar(scaleFactor);

  const furMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isRudolph ? '#9E6238' : '#B57B4D'),
    roughness: 0.85,
    metalness: 0.02,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F5E6D3'),
    roughness: 0.88,
  });
  const antlerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DFC599'),
    roughness: 0.72,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2E211B'),
    roughness: 0.65,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B51A2E'),
    roughness: 0.45,
  });
  const goldBellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F0CA5A'),
    metalness: 0.9,
    roughness: 0.2,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111111'),
    roughness: 0.2,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isRudolph ? '#FF2E4C' : '#3B231D'),
    emissive: new THREE.Color(isRudolph ? '#FF2E4C' : '#000000'),
    emissiveIntensity: isRudolph ? 1.4 : 0,
    roughness: 0.25,
  });

  // 1. Plump rounded torso (aligned facing +Z)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 8, 14), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.56, 0);
  torso.castShadow = true;
  group.add(torso);

  // 2. Fluffy cream chest tuft
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), creamMat);
  chest.position.set(0, 0.55, 0.28);
  group.add(chest);

  // 3. Festive crimson collar + golden jingle bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.038, 10, 24), collarMat);
  collar.rotation.x = Math.PI / 2.4;
  collar.position.set(0, 0.72, 0.26);
  group.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), goldBellMat);
  bell.position.set(0, 0.61, 0.44);
  group.add(bell);

  // 4. Head pivot (neck + cute head + snout + eyes + ears + antlers)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.76, 0.28);
  group.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 12), furMat);
  neck.position.set(0, 0.12, 0.04);
  neck.rotation.x = 0.25;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), furMat);
  head.position.set(0, 0.34, 0.12);
  head.scale.set(1.0, 0.96, 1.12);
  head.castShadow = true;
  headPivot.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), creamMat);
  snout.position.set(0, 0.29, 0.31);
  snout.scale.set(1.05, 0.85, 1.0);
  headPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), noseMat);
  nose.position.set(0, 0.31, 0.44);
  headPivot.add(nose);

  // Cute shiny eyes
  [-0.1, 0.1].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeMat);
    eye.position.set(ex, 0.39, 0.31);
    headPivot.add(eye);
  });

  // Floppy ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), furMat);
    ear.position.set(side * 0.22, 0.44, 0.08);
    ear.rotation.z = -side * 1.1;
    ear.rotation.x = -0.2;
    headPivot.add(ear);

    // Branching Antlers
    const antlerGroup = new THREE.Group();
    antlerGroup.position.set(side * 0.11, 0.52, 0.06);
    antlerGroup.rotation.z = -side * 0.24;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.36, 7), antlerMat);
    stem.position.y = 0.18;
    antlerGroup.add(stem);

    const tine1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.18, 6), antlerMat);
    tine1.position.set(side * 0.06, 0.22, 0.04);
    tine1.rotation.z = -side * 0.7;
    tine1.rotation.x = 0.4;
    antlerGroup.add(tine1);

    const tine2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.15, 6), antlerMat);
    tine2.position.set(-side * 0.04, 0.3, -0.02);
    tine2.rotation.z = side * 0.6;
    antlerGroup.add(tine2);

    headPivot.add(antlerGroup);
  });

  // 5. Cute fluffy tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.62, -0.34);
  const tailMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), creamMat);
  tailMesh.position.set(0, 0.04, -0.05);
  tailMesh.scale.set(0.8, 1.2, 1.3);
  tailPivot.add(tailMesh);
  group.add(tailPivot);

  // 6. Four articulated legs pivoted at hip/shoulder
  const makeLeg = (x: number, z: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.42, z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.34, 10), furMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.08, 10), hoofMat);
    hoof.position.y = -0.38;
    legPivot.add(upper, hoof);
    group.add(legPivot);
    return legPivot;
  };

  const legFL = makeLeg(0.14, 0.22);
  const legFR = makeLeg(-0.14, 0.22);
  const legBL = makeLeg(0.14, -0.22);
  const legBR = makeLeg(-0.14, -0.22);

  return {
    group,
    headPivot,
    legFL,
    legFR,
    legBL,
    legBR,
    tailPivot,
    noseMat,
    scaleFactor,
  };
}

/**
 * Builds a cute composite 12+ part animated Santa Claus with a festive gift sack.
 */
function createCuteSanta(): SantaRig {
  const group = new THREE.Group();

  const redSuitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B81D33'),
    roughness: 0.72,
    metalness: 0.05,
  });
  const whiteFurMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FAF6EE'),
    roughness: 0.92,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFD3B6'),
    roughness: 0.65,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FF8B94'),
    roughness: 0.7,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1D1B1A'),
    roughness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8C358'),
    metalness: 0.9,
    roughness: 0.22,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#161616'),
    roughness: 0.2,
  });
  const sackMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8E1828'),
    roughness: 0.84,
  });

  // Articulated walking legs & boots pivoted at hip (y = 0.28), seated flush at y = 0
  const makeSantaLeg = (bx: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(bx, 0.28, 0);
    const trouser = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.16, 10), redSuitMat);
    trouser.position.set(0, -0.08, 0);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.11, 6, 10), beltMat);
    boot.position.set(0, -0.18, 0.03);
    boot.rotation.x = Math.PI / 2.6;
    boot.castShadow = true;
    legPivot.add(trouser, boot);
    group.add(legPivot);
    return legPivot;
  };
  const leftLegPivot = makeSantaLeg(0.14);
  const rightLegPivot = makeSantaLeg(-0.14);

  // Body pivot for brisk walking bounce & sway
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.24, 0);
  group.add(bodyPivot);

  // Plump belly & coat
  const coat = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), redSuitMat);
  coat.position.set(0, 0.34, 0);
  coat.scale.set(1.0, 1.08, 0.95);
  coat.castShadow = true;
  bodyPivot.add(coat);

  // White coat hem trim
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 10, 24), whiteFurMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.set(0, 0.08, 0);
  bodyPivot.add(hem);

  // Black belt & gleaming gold buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 28), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.28, 0);
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), goldMat);
  buckle.position.set(0, 0.28, 0.35);
  bodyPivot.add(buckle);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), skinMat);
  head.position.set(0, 0.18, 0);
  head.castShadow = true;
  headPivot.add(head);

  // Rosy nose, cheeks & twinkling eyes
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), cheekMat);
  nose.position.set(0, 0.16, 0.22);
  headPivot.add(nose);

  [-0.08, 0.08].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeMat);
    eye.position.set(ex, 0.22, 0.19);
    headPivot.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), cheekMat);
    cheek.position.set(ex * 1.4, 0.14, 0.18);
    cheek.scale.set(1, 0.7, 0.5);
    headPivot.add(cheek);
  });

  // Fluffy multi-puff white beard & mustache
  const beardMain = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), whiteFurMat);
  beardMain.position.set(0, 0.05, 0.12);
  beardMain.scale.set(1.02, 0.95, 0.85);
  headPivot.add(beardMain);

  [-0.06, 0.06].forEach((mx) => {
    const stache = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), whiteFurMat);
    stache.position.set(mx, 0.12, 0.21);
    stache.scale.set(1.3, 0.75, 0.7);
    headPivot.add(stache);
  });

  // Santa hat brim + tilted cone + bobbing pom-pom
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 24), whiteFurMat);
  brim.rotation.x = Math.PI / 2;
  brim.position.set(0, 0.31, 0);
  headPivot.add(brim);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 16), redSuitMat);
  hatCone.position.set(-0.04, 0.48, -0.02);
  hatCone.rotation.z = 0.28;
  hatCone.rotation.x = -0.15;
  headPivot.add(hatCone);

  const hatPomPivot = new THREE.Group();
  hatPomPivot.position.set(-0.11, 0.66, -0.05);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), whiteFurMat);
  hatPomPivot.add(pom);
  headPivot.add(hatPomPivot);

  // Right arm (waving cheerfully!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.34, 0.54, 0.02);
  const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 6, 10), redSuitMat);
  rSleeve.position.set(-0.06, -0.12, 0);
  rSleeve.rotation.z = 0.35;
  const rCuff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), whiteFurMat);
  rCuff.position.set(-0.12, -0.24, 0);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skinMat);
  rHand.position.set(-0.14, -0.31, 0);
  rightArmPivot.add(rSleeve, rCuff, rHand);
  bodyPivot.add(rightArmPivot);

  // Left arm holding bulging gift sack
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.34, 0.54, 0.02);
  const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 6, 10), redSuitMat);
  lSleeve.position.set(0.06, -0.12, 0.04);
  lSleeve.rotation.z = -0.3;
  const lCuff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), whiteFurMat);
  lCuff.position.set(0.11, -0.24, 0.06);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skinMat);
  lHand.position.set(0.12, -0.3, 0.07);

  // Bulging Santa gift sack tied with gold cord
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), sackMat);
  sack.position.set(0.22, -0.44, 0.08);
  sack.scale.set(1.0, 1.25, 0.95);
  sack.castShadow = true;
  const sackTie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 16), goldMat);
  sackTie.rotation.x = Math.PI / 2;
  sackTie.position.set(0.2, -0.22, 0.08);
  leftArmPivot.add(lSleeve, lCuff, lHand, sack, sackTie);
  bodyPivot.add(leftArmPivot);

  return {
    group,
    bodyPivot,
    headPivot,
    rightArmPivot,
    leftArmPivot,
    leftLegPivot,
    rightLegPivot,
    hatPomPivot,
  };
}

/**
 * Creates a small cluster of festive wrapped gift boxes seated around the base of the tree.
 */
function createGroundGifts(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const boxGeo = new THREE.BoxGeometry(0.45, 0.36, 0.45);
  const ribbonGeo = new THREE.BoxGeometry(0.47, 0.38, 0.1);
  const ribbonGeo2 = new THREE.BoxGeometry(0.1, 0.38, 0.47);

  const goldRibbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8C358'),
    metalness: 0.85,
    roughness: 0.25,
  });

  const placements = [
    { x: -1.65, z: 2.35, rot: 0.4, s: 1.15, color: '#B51A2E' },
    { x: -1.1, z: 2.75, rot: -0.25, s: 0.82, color: '#1F563D' },
    { x: 1.55, z: 2.85, rot: 0.65, s: 0.9, color: '#D4AF37' },
    { x: -2.4, z: -1.4, rot: 0.2, s: 1.0, color: '#9E1428' },
    { x: 2.1, z: -1.9, rot: -0.5, s: 1.05, color: '#1B4332' },
  ];

  const boxMats: THREE.MeshStandardMaterial[] = [];
  for (const p of placements) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.color),
      roughness: 0.42,
      metalness: 0.22,
    });
    boxMats.push(mat);

    const gift = new THREE.Group();
    gift.position.set(p.x, getSnowGroundHeight(p.x, p.z) + 0.18 * p.s, p.z);
    gift.rotation.y = p.rot;
    gift.scale.setScalar(p.s);

    const box = new THREE.Mesh(boxGeo, mat);
    box.castShadow = true;
    box.receiveShadow = true;
    const r1 = new THREE.Mesh(ribbonGeo, goldRibbonMat);
    const r2 = new THREE.Mesh(ribbonGeo2, goldRibbonMat);
    gift.add(box, r1, r2);
    group.add(gift);
  }

  return {
    group,
    dispose: () => {
      boxGeo.dispose();
      ribbonGeo.dispose();
      ribbonGeo2.dispose();
      goldRibbonMat.dispose();
      boxMats.forEach((m) => m.dispose());
    },
  };
}

export function createWinterScenery(
  isSoftwareGl: boolean,
  pixelRatio: number,
): WinterScenerySystem {
  const group = new THREE.Group();

  const sky = createSkyDome();
  const terrain = createSnowTerrain();
  const pineRing = createDistantPineRing(isSoftwareGl);
  const snowfall = createSnowfallSystem(1600);
  snowfall.material.uniforms.uPixelRatio.value = pixelRatio;
  const groundGifts = createGroundGifts();

  // Cozy Christmas log cabin nestled to the right of the tree with comfortable clearance from reindeer
  const logCabin = createLogCabin(isSoftwareGl, pixelRatio);
  const cabinX = 7.25;
  const cabinZ = -1.88;
  logCabin.group.position.set(cabinX, getSnowGroundHeight(cabinX, cabinZ), cabinZ);
  logCabin.group.rotation.y = -0.36;
  logCabin.group.scale.setScalar(1.04);

  // Cute Santa standing cheerfully beside the glowing log cabin, clear of reindeer orbit
  const santa = createCuteSanta();
  const santaX = 5.72;
  const santaZ = -0.82;
  const santaGroundY = getSnowGroundHeight(santaX, santaZ);
  santa.group.position.set(santaX, santaGroundY, santaZ);
  santa.group.rotation.y = -0.25;
  santa.group.scale.setScalar(1.08);

  // Cute Rudolph & Fawn Reindeer prancing smoothly around the snowy tree clearing
  const rudolph = createCuteReindeer(1.02, true);
  const fawn = createCuteReindeer(0.76, false);

  // Two soft 3D ice skaters gliding along non-overlapping Bezier loops on the left snow field
  const iceSkaters = createIceSkaters3D();

  group.add(
    sky.mesh,
    terrain.mesh,
    pineRing.group,
    snowfall.points,
    groundGifts.group,
    logCabin.group,
    santa.group,
    rudolph.group,
    fawn.group,
    iceSkaters.group,
  );

  let reindeerOrbitAngle = 0.6;

  const animateReindeer = (
    rig: ReindeerRig,
    orbitAngle: number,
    orbitRadius: number,
    trotPhase: number,
    wishBoost: number,
  ) => {
    const x = Math.cos(orbitAngle) * orbitRadius;
    const z = Math.sin(orbitAngle) * orbitRadius;
    const groundY = getSnowGroundHeight(x, z);

    // Playful bounding hop during trot
    const hop = Math.abs(Math.sin(trotPhase)) * 0.16 * rig.scaleFactor;
    rig.group.position.set(x, groundY + hop, z);

    // Tangent direction around CCW orbit
    rig.group.rotation.y = -orbitAngle;

    // 4-leg diagonal trot gait
    const stride = Math.sin(trotPhase) * 0.58;
    rig.legFL.rotation.x = stride;
    rig.legBR.rotation.x = stride;
    rig.legFR.rotation.x = -stride;
    rig.legBL.rotation.x = -stride;

    // Cute head bob & tail wag
    rig.headPivot.rotation.x = Math.sin(trotPhase * 2) * 0.08 + 0.04;
    rig.tailPivot.rotation.z = Math.sin(trotPhase * 3.2) * 0.25;

    // Rudolph nose glow pulse (+ extra sparkle on wish!)
    if (rig.noseMat.emissiveIntensity > 0) {
      rig.noseMat.emissiveIntensity =
        1.2 + Math.sin(trotPhase * 2.5) * 0.35 + wishBoost * 1.4;
    }
  };

  const update = (
    delta: number,
    elapsedTime: number,
    wishBoost: number,
    treeSpinAngle: number,
    smoothMorph: number,
    focusProgress: number,
  ) => {
    // 1. Update twilight sky stars, atmospheric snow terrain, snowfall, and ground gifts
    (sky.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = elapsedTime;
    terrain.update(elapsedTime, wishBoost);
    snowfall.material.uniforms.uTime.value = elapsedTime;
    groundGifts.group.rotation.y = treeSpinAngle;

    // 2. Cozy log cabin glow & chimney smoke
    logCabin.update(elapsedTime, wishBoost);

    // 3. Cute Santa standing beside the log cabin, waving cheerfully
    const cheerHop = wishBoost > 0.01 ? Math.abs(Math.sin(elapsedTime * 7.5)) * wishBoost * 0.14 : 0;
    santa.group.position.set(santaX, santaGroundY + cheerHop, santaZ);

    santa.leftLegPivot.rotation.x = 0;
    santa.rightLegPivot.rotation.x = 0;

    santa.bodyPivot.position.y = 0.24 + Math.sin(elapsedTime * 2.1) * 0.014;
    santa.bodyPivot.rotation.z = Math.sin(elapsedTime * 1.1) * 0.03;
    santa.bodyPivot.rotation.x = 0;
    santa.headPivot.rotation.y = Math.sin(elapsedTime * 0.85) * 0.22 - 0.12;
    santa.headPivot.rotation.z = Math.sin(elapsedTime * 1.3) * 0.04;
    santa.hatPomPivot.rotation.z = Math.sin(elapsedTime * 2.2) * 0.14;

    // Right arm raised cheerfully waving hello; left arm comfortably resting with gift sack
    santa.rightArmPivot.rotation.x = -0.25;
    santa.rightArmPivot.rotation.z =
      -1.98 + Math.sin(elapsedTime * 3.0 + wishBoost * 2.0) * (0.24 + wishBoost * 0.2);
    santa.leftArmPivot.rotation.x = 0.04;
    santa.leftArmPivot.rotation.z = Math.sin(elapsedTime * 1.4) * 0.03;

    // 4. Cute Reindeer trotting around the inner tree clearing (between tree and cabin/Santa)
    const trotSpeed = 0.48 + wishBoost * 0.3;
    reindeerOrbitAngle += delta * trotSpeed;
    const trotPhase = elapsedTime * (7.8 + wishBoost * 2.5);

    animateReindeer(rudolph, reindeerOrbitAngle, 3.78, trotPhase, wishBoost);
    animateReindeer(fawn, reindeerOrbitAngle - 0.4, 4.02, trotPhase - 0.9, wishBoost);

    // 5. 3D Ice skaters gliding smoothly on the left snowy field (disappear when scattered)
    iceSkaters.update(elapsedTime, smoothMorph, focusProgress, wishBoost, getSnowGroundHeight);
  };

  const setPixelRatio = (ratio: number) => {
    snowfall.material.uniforms.uPixelRatio.value = ratio;
    logCabin.setPixelRatio(ratio);
  };

  const dispose = () => {
    sky.dispose();
    terrain.dispose();
    pineRing.dispose();
    snowfall.dispose();
    groundGifts.dispose();
    logCabin.dispose();
    iceSkaters.dispose();
  };

  return {
    group,
    update,
    setPixelRatio,
    dispose,
  };
}
