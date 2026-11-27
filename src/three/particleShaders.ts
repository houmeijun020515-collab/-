import * as THREE from 'three';

export interface ParticleCloudSystem {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

/**
 * Creates a GPU-accelerated GLSL particle cloud that smoothly morphs between:
 *  - uMorph = 0.0: Spiraling coniferous golden/emerald stardust Christmas tree
 *  - uMorph = 1.0: Expansive floating celestial nebula in space
 * During transition (0 < uMorph < 1), particles execute an organic helical vortex swirl.
 */
export function createStardustParticleSystem(count = 3400): ParticleCloudSystem {
  const geometry = new THREE.BufferGeometry();

  const convergedPositions = new Float32Array(count * 3);
  const scatteredPositions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const treeHeight = 11.6;
  const baseRadius = 3.48;
  const yOffset = -4.75;

  const goldBright = new THREE.Color('#FFE082');
  const goldWarm = new THREE.Color('#D4AF37');
  const emeraldGlow = new THREE.Color('#2E7D5B');
  const crimsonSpark = new THREE.Color('#E63956');
  const creamSpark = new THREE.Color('#FFF6DF');

  for (let i = 0; i < count; i++) {
    const t = i / count;
    // Surface-area-weighted conical height so lower boughs are densely gathered
    const hNorm = 1.0 - Math.pow(1.0 - t, 0.54);
    const y = yOffset + hNorm * treeHeight;

    // Tiered pine-bough undulation along cone radius
    const tierWave = 1.0 + 0.08 * Math.sin(hNorm * Math.PI * 12.0);
    const maxR = baseRadius * (1.0 - hNorm * 0.94) * tierWave;

    // Golden-angle spiral concentrated tightly along the outer bough silhouette
    const spiralAngle = i * 2.3999632 + hNorm * 14.0;
    const radialWeight = 0.72 + Math.random() * 0.3;
    const r = maxR * radialWeight;

    convergedPositions[i * 3] = Math.cos(spiralAngle) * r;
    convergedPositions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.22;
    convergedPositions[i * 3 + 2] = Math.sin(spiralAngle) * r;

    // Scattered 3D nebula spherical shell distribution
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const scatterR = 6.0 + Math.pow(Math.random(), 0.7) * 14.5;

    scatteredPositions[i * 3] = scatterR * Math.sin(phi) * Math.cos(theta);
    scatteredPositions[i * 3 + 1] = scatterR * Math.cos(phi) * 0.78 + 0.6;
    scatteredPositions[i * 3 + 2] = scatterR * Math.sin(phi) * Math.sin(theta);

    // Palette distribution: 52% gold/champagne, 32% emerald pine shimmer, 16% crimson/cream sparks
    const roll = Math.random();
    let chosen: THREE.Color;
    if (roll < 0.34) chosen = goldBright;
    else if (roll < 0.56) chosen = goldWarm;
    else if (roll < 0.82) chosen = emeraldGlow;
    else if (roll < 0.92) chosen = creamSpark;
    else chosen = crimsonSpark;

    colors[i * 3] = chosen.r;
    colors[i * 3 + 1] = chosen.g;
    colors[i * 3 + 2] = chosen.b;

    sizes[i] = 6.5 + Math.random() * 11.5;
    phases[i] = Math.random() * Math.PI * 2.0;
    speeds[i] = 0.6 + Math.random() * 1.4;
  }

  // Required base 'position' attribute so Three.js bounding sphere & raycasting stay valid
  geometry.setAttribute('position', new THREE.BufferAttribute(convergedPositions, 3));
  geometry.setAttribute('aConvergedPos', new THREE.BufferAttribute(convergedPositions, 3));
  geometry.setAttribute('aScatteredPos', new THREE.BufferAttribute(scatteredPositions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uFocusDim: { value: 1.0 },
      uPixelRatio: { value: 1.0 },
      uWishBoost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uPixelRatio;
      uniform float uWishBoost;

      attribute vec3 aConvergedPos;
      attribute vec3 aScatteredPos;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;

      varying vec3 vColor;
      varying float vTwinkle;
      varying float vMorph;
      varying float vWishBoost;

      void main() {
        vColor = aColor;
        vMorph = uMorph;
        vWishBoost = uWishBoost;

        // Smooth cubic blend
        float m = uMorph * uMorph * (3.0 - 2.0 * uMorph);
        vec3 basePos = mix(aConvergedPos, aScatteredPos, m);

        // Helical vortex swirl peak during mid-transition
        float swirlFactor = sin(uMorph * 3.14159265) * 1.85;
        float angle = swirlFactor * (1.0 + aPhase * 0.25);
        float c = cos(angle);
        float s = sin(angle);
        vec2 rotatedXZ = vec2(
          basePos.x * c - basePos.z * s,
          basePos.x * s + basePos.z * c
        );
        basePos.x = rotatedXZ.x;
        basePos.z = rotatedXZ.y;

        // Ambient breathing & drifting
        float driftAmp = mix(0.05, 0.34, m);
        basePos.x += sin(uTime * aSpeed * 0.7 + aPhase) * driftAmp;
        basePos.y += cos(uTime * aSpeed * 0.55 + aPhase * 1.3) * driftAmp;
        basePos.z += sin(uTime * aSpeed * 0.65 + aPhase * 0.7) * driftAmp;

        vec4 mvPosition = modelViewMatrix * vec4(basePos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float twinkle = 0.52 + 0.48 * sin(uTime * (1.8 + aSpeed) + aPhase * 3.0);
        vTwinkle = twinkle;

        float dist = max(1.0, -mvPosition.z);
        float wishScale = 1.0 + uWishBoost * 0.45;
        gl_PointSize = aSize * uPixelRatio * (0.7 + 0.5 * twinkle) * wishScale * (11.0 / dist);
        gl_PointSize = clamp(gl_PointSize, 1.5, 22.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFocusDim;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vMorph;
      varying float vWishBoost;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        // Crisp jewel-like core + restrained halo so tree ornaments stay sharp
        float core = exp(-d * d * 36.0);
        float halo = smoothstep(0.5, 0.08, d) * 0.2;
        float stateOpacity = mix(0.32, 0.54, vMorph);
        float boostMult = 1.0 + vWishBoost * 1.35;
        float alpha = (core + halo) * (0.45 + 0.55 * vTwinkle) * stateOpacity * uFocusDim * boostMult;

        vec3 wishTint = mix(vColor, vec3(1.0, 0.78, 0.86), vWishBoost * 0.35);
        vec3 hotColor = mix(wishTint, vec3(1.0, 0.96, 0.88), core * (0.45 + vWishBoost * 0.35));
        gl_FragColor = vec4(hotColor * (0.85 + vWishBoost * 0.65), min(alpha, 0.95));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return {
    points,
    material,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
