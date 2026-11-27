import * as THREE from 'three';

function easeInOutQuint(t: number): number {
  return t < 0.5
    ? 16 * t * t * t * t * t
    : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

interface TrailParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  colorType: number; // 0 = warm pink, 1 = coral pink, 2 = white
}

interface WishOrbInstance {
  group: THREE.Group;
  orbPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  orbMaterial: THREE.ShaderMaterial;
  trailPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  trailMaterial: THREE.ShaderMaterial;
  trailData: TrailParticle[];
  trailHead: number;
  orbLight: THREE.PointLight;
  curve: THREE.CubicBezierCurve3;
  prevPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  flightElapsed: number;
  flightDuration: number;
  burstElapsed: number;
  burstDuration: number;
  hasImpacted: boolean;
  finished: boolean;
}

const ORB_PARTICLE_COUNT = 260;
const TRAIL_PARTICLE_COUNT = 220;

export class WishOrbManager {
  private parent: THREE.Group;
  private pixelRatio: number;
  private wishes: WishOrbInstance[] = [];
  private onApexImpact: () => void;

  constructor(parent: THREE.Group, pixelRatio: number, onApexImpact: () => void) {
    this.parent = parent;
    this.pixelRatio = pixelRatio;
    this.onApexImpact = onApexImpact;
  }

  public setPixelRatio(ratio: number): void {
    this.pixelRatio = ratio;
    for (const w of this.wishes) {
      w.orbMaterial.uniforms.uPixelRatio.value = ratio;
      w.trailMaterial.uniforms.uPixelRatio.value = ratio;
    }
  }

  public spawnWish(cameraPos: THREE.Vector3, apexWorldPos: THREE.Vector3): void {
    // 1. Compute start position near the bottom foreground in front of the user's camera
    const toCenter = new THREE.Vector3(0, 0, 0).sub(cameraPos).setY(0).normalize();
    const rightVec = new THREE.Vector3().crossVectors(toCenter, new THREE.Vector3(0, 1, 0)).normalize();

    const startPos = new THREE.Vector3()
      .copy(cameraPos)
      .addScaledVector(toCenter, 6.8)
      .addScaledVector(rightVec, (Math.random() - 0.5) * 1.4);
    startPos.y = -3.8;

    // 2. Build graceful S-arc CubicBezierCurve3 sweeping toward the tree apex
    const arcSide = Math.random() > 0.5 ? 1 : -1;
    const ctrl1 = new THREE.Vector3()
      .lerpVectors(startPos, apexWorldPos, 0.34)
      .addScaledVector(rightVec, arcSide * 4.4)
      .addScaledVector(toCenter, -1.6);
    ctrl1.y += 1.4;

    const ctrl2 = new THREE.Vector3()
      .lerpVectors(startPos, apexWorldPos, 0.76)
      .addScaledVector(rightVec, -arcSide * 2.1)
      .addScaledVector(toCenter, -1.4);
    ctrl2.y += 2.1;

    const curve = new THREE.CubicBezierCurve3(startPos, ctrl1, ctrl2, apexWorldPos.clone());

    // 3. Create Star + Heart-core magical particle cluster
    const orbGeo = new THREE.BufferGeometry();
    const localPositions = new Float32Array(ORB_PARTICLE_COUNT * 3);
    const burstDirs = new Float32Array(ORB_PARTICLE_COUNT * 3);
    const absorbOffsets = new Float32Array(ORB_PARTICLE_COUNT * 3);
    const colors = new Float32Array(ORB_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(ORB_PARTICLE_COUNT);
    const phases = new Float32Array(ORB_PARTICLE_COUNT);
    const edgeFactors = new Float32Array(ORB_PARTICLE_COUNT);

    // Palette: Warm Pink Core -> Coral Pink Highlights -> White Glowing Edge
    const warmPinkCore = new THREE.Color('#FF6F9C');
    const coralHighlight = new THREE.Color('#FF8E72');
    const whiteEdge = new THREE.Color('#FFFFFF');

    for (let i = 0; i < ORB_PARTICLE_COUNT; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let edgeFactor = 0.5;

      if (i < 130) {
        // 5-pointed star outer & mid rays
        const t = (i / 130) * Math.PI * 2;
        const starWave = 0.5 + 0.5 * Math.cos(5.0 * t);
        const starR = 0.24 + 0.38 * Math.pow(starWave, 1.35);
        const radialFill = i % 3 === 0 ? 1.0 : 0.45 + Math.random() * 0.55;
        const r = starR * radialFill;
        x = Math.cos(t - Math.PI / 2) * r;
        y = Math.sin(t - Math.PI / 2) * r;
        z = (Math.random() - 0.5) * 0.18 * (1.1 - radialFill * 0.5);
        edgeFactor = Math.min(1, radialFill * (0.55 + starWave * 0.45));
      } else if (i < 210) {
        // Parametric glowing heart core inside the star
        const t = ((i - 130) / 80) * Math.PI * 2;
        const fill = 0.25 + Math.random() * 0.75;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy =
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t);
        const scale = 0.0175 * fill;
        x = hx * scale;
        y = (hy + 2.2) * scale;
        z = (Math.random() - 0.5) * 0.14;
        edgeFactor = fill * 0.52;
      } else {
        // Orbiting bright white/coral magic halo sparks around the star-heart
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 0.38 + Math.random() * 0.28;
        x = r * Math.sin(phi) * Math.cos(theta);
        y = r * Math.cos(phi);
        z = r * Math.sin(phi) * Math.sin(theta);
        edgeFactor = 0.82 + Math.random() * 0.18;
      }

      localPositions[i * 3] = x;
      localPositions[i * 3 + 1] = y;
      localPositions[i * 3 + 2] = z;

      // Radial burst direction on apex arrival
      const bTheta = Math.random() * Math.PI * 2;
      const bPhi = Math.acos(2 * Math.random() - 1);
      const bSpeed = 1.4 + Math.random() * 2.5;
      burstDirs[i * 3] = bSpeed * Math.sin(bPhi) * Math.cos(bTheta);
      burstDirs[i * 3 + 1] = bSpeed * Math.cos(bPhi) * 0.8 + 0.35;
      burstDirs[i * 3 + 2] = bSpeed * Math.sin(bPhi) * Math.sin(bTheta);

      // Absorption target offset downward into the conical Christmas tree body
      const dropH = 0.6 + Math.random() * 8.2;
      const coneMaxR = (dropH / 11.4) * 3.8;
      const absAngle = Math.random() * Math.PI * 2;
      const absR = Math.random() * coneMaxR;
      absorbOffsets[i * 3] = Math.cos(absAngle) * absR;
      absorbOffsets[i * 3 + 1] = -dropH;
      absorbOffsets[i * 3 + 2] = Math.sin(absAngle) * absR;

      // Color gradient: warm pink core -> coral pink highlight -> white glowing edge
      const c = new THREE.Color();
      if (edgeFactor < 0.48) {
        c.copy(warmPinkCore).lerp(coralHighlight, edgeFactor / 0.48);
      } else {
        c.copy(coralHighlight).lerp(whiteEdge, (edgeFactor - 0.48) / 0.52);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      sizes[i] = 16.0 + (1.0 - edgeFactor * 0.4) * 20.0 + Math.random() * 10.0;
      phases[i] = Math.random() * Math.PI * 2;
      edgeFactors[i] = edgeFactor;
    }

    orbGeo.setAttribute('position', new THREE.BufferAttribute(localPositions, 3));
    orbGeo.setAttribute('aBurstDir', new THREE.BufferAttribute(burstDirs, 3));
    orbGeo.setAttribute('aAbsorbOffset', new THREE.BufferAttribute(absorbOffsets, 3));
    orbGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    orbGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    orbGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    orbGeo.setAttribute('aEdge', new THREE.BufferAttribute(edgeFactors, 1));

    const orbMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBurstProgress: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBurstProgress;
        uniform float uPixelRatio;

        attribute vec3 aBurstDir;
        attribute vec3 aAbsorbOffset;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aEdge;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vEdge;

        void main() {
          vColor = aColor;
          vEdge = aEdge;

          vec3 pos = position;

          // Gentle pre-impact spin & magical pulse
          float spin = uTime * 1.4;
          float cs = cos(spin);
          float sn = sin(spin);
          pos.xz = vec2(pos.x * cs - pos.z * sn, pos.x * sn + pos.z * cs);
          pos *= 1.0 + 0.08 * sin(uTime * 5.0 + aPhase);

          // Glowburst shatter & tree absorption animation after arrival
          if (uBurstProgress > 0.0) {
            float expandT = smoothstep(0.0, 0.36, uBurstProgress);
            float absorbT = smoothstep(0.28, 1.0, uBurstProgress);
            vec3 burstPos = pos + aBurstDir * sin(expandT * 1.5708);
            pos = mix(burstPos, aAbsorbOffset, absorbT * absorbT);
          }

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float twinkle = 0.72 + 0.28 * sin(uTime * 8.0 + aPhase * 3.0);
          float fadeOut = 1.0 - smoothstep(0.62, 1.0, uBurstProgress);
          float flashScale = 1.0 + sin(min(uBurstProgress * 3.14159, 3.14159)) * 0.75;

          vAlpha = twinkle * fadeOut;

          float dist = max(1.0, -mvPosition.z);
          gl_PointSize = aSize * uPixelRatio * flashScale * (14.0 / dist);
          gl_PointSize = clamp(gl_PointSize, 2.0, 72.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vEdge;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * d * 26.0);
          float halo = smoothstep(0.5, 0.04, d) * 0.52;

          // HDR brightness (>1.0) triggers soft UnrealBloomPass halo
          vec3 whiteHot = vec3(1.55, 1.48, 1.52);
          vec3 hdrColor = mix(vColor * 1.45, whiteHot, core * (0.62 + vEdge * 0.35));
          float alpha = (core + halo) * vAlpha;
          gl_FragColor = vec4(hdrColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const orbPoints = new THREE.Points(orbGeo, orbMaterial);
    orbPoints.frustumCulled = false;

    // 4. Soft Particle Wake Trail Buffer
    const trailGeo = new THREE.BufferGeometry();
    const trailPos = new Float32Array(TRAIL_PARTICLE_COUNT * 3);
    const trailColors = new Float32Array(TRAIL_PARTICLE_COUNT * 3);
    const trailSizes = new Float32Array(TRAIL_PARTICLE_COUNT);
    const trailAlphas = new Float32Array(TRAIL_PARTICLE_COUNT);

    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('aColor', new THREE.BufferAttribute(trailColors, 3));
    trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trailSizes, 1));
    trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailAlphas, 1));

    const trailMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: this.pixelRatio },
      },
      vertexShader: /* glsl */ `
        uniform float uPixelRatio;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = max(1.0, -mvPosition.z);
          gl_PointSize = aSize * uPixelRatio * (11.0 / dist);
          gl_PointSize = clamp(gl_PointSize, 0.0, 40.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = exp(-d * d * 20.0) + smoothstep(0.5, 0.05, d) * 0.35;
          gl_FragColor = vec4(vColor * 1.3, glow * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const trailPoints = new THREE.Points(trailGeo, trailMaterial);
    trailPoints.frustumCulled = false;

    const trailData: TrailParticle[] = [];
    for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
      trailData.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.7,
        size: 0,
        colorType: i % 3,
      });
    }

    // 5. Traveling warm-pink/coral PointLight for local bloom & ornament illumination
    const orbLight = new THREE.PointLight('#FF88AA', 16, 11, 1.8);
    orbLight.position.copy(startPos);

    const group = new THREE.Group();
    orbPoints.position.copy(startPos);
    group.add(orbPoints);
    group.add(trailPoints);
    group.add(orbLight);
    this.parent.add(group);

    this.wishes.push({
      group,
      orbPoints,
      orbMaterial,
      trailPoints,
      trailMaterial,
      trailData,
      trailHead: 0,
      orbLight,
      curve,
      prevPos: startPos.clone(),
      currentPos: startPos.clone(),
      flightElapsed: 0,
      flightDuration: 2.35,
      burstElapsed: 0,
      burstDuration: 1.45,
      hasImpacted: false,
      finished: false,
    });
  }

  public update(delta: number, elapsedTime: number, apexWorldPos: THREE.Vector3): void {
    const warmPink = [1.0, 0.44, 0.62];
    const coralPink = [1.0, 0.58, 0.46];
    const whiteGlow = [1.0, 0.96, 0.98];

    for (let wIdx = this.wishes.length - 1; wIdx >= 0; wIdx--) {
      const w = this.wishes[wIdx];

      // Keep endpoint synced with gentle bobbing star topper
      w.curve.v3.copy(apexWorldPos);

      if (!w.hasImpacted) {
        w.flightElapsed += delta;
        const rawT = Math.min(1, w.flightElapsed / w.flightDuration);
        const easedT = easeInOutQuint(rawT);

        w.prevPos.copy(w.currentPos);
        w.curve.getPoint(easedT, w.currentPos);

        w.orbPoints.position.copy(w.currentPos);
        w.orbLight.position.copy(w.currentPos);
        w.orbLight.intensity = 14 + 6 * Math.sin(elapsedTime * 12);

        // Emit subtle sparkling wake trail particles along the trajectory
        const sparksToEmit = 4;
        for (let s = 0; s < sparksToEmit; s++) {
          const p = w.trailData[w.trailHead];
          w.trailHead = (w.trailHead + 1) % TRAIL_PARTICLE_COUNT;
          const jitter = 0.18;
          p.x = w.currentPos.x + (Math.random() - 0.5) * jitter;
          p.y = w.currentPos.y + (Math.random() - 0.5) * jitter;
          p.z = w.currentPos.z + (Math.random() - 0.5) * jitter;
          p.vx = (Math.random() - 0.5) * 0.45;
          p.vy = 0.15 + Math.random() * 0.35;
          p.vz = (Math.random() - 0.5) * 0.45;
          p.maxLife = 0.45 + Math.random() * 0.4;
          p.life = p.maxLife;
          p.size = 10 + Math.random() * 14;
        }

        if (rawT >= 1) {
          w.hasImpacted = true;
          this.onApexImpact();
        }
      } else {
        w.burstElapsed += delta;
        const burstT = Math.min(1, w.burstElapsed / w.burstDuration);
        w.orbMaterial.uniforms.uBurstProgress.value = burstT;
        w.orbPoints.position.copy(apexWorldPos);
        w.orbLight.position.copy(apexWorldPos);
        // Quick glowburst light flash then decay
        const flash = Math.sin(Math.min(1, burstT * 2.2) * Math.PI);
        w.orbLight.intensity = flash * 34;

        if (burstT >= 1) {
          w.finished = true;
        }
      }

      w.orbMaterial.uniforms.uTime.value = elapsedTime;

      // Update trail GPU buffers
      const posAttr = w.trailPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = w.trailPoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
      const sizeAttr = w.trailPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;
      const alphaAttr = w.trailPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

      for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
        const p = w.trailData[i];
        if (p.life > 0) {
          p.life = Math.max(0, p.life - delta);
          p.x += p.vx * delta;
          p.y += p.vy * delta;
          p.z += p.vz * delta;

          const normLife = p.life / p.maxLife;
          posAttr.setXYZ(i, p.x, p.y, p.z);
          sizeAttr.setX(i, p.size * (0.4 + 0.6 * normLife));
          alphaAttr.setX(i, normLife * 0.78);

          const rgb =
            p.colorType === 0 ? warmPink : p.colorType === 1 ? coralPink : whiteGlow;
          colAttr.setXYZ(i, rgb[0], rgb[1], rgb[2]);
        } else {
          alphaAttr.setX(i, 0);
          sizeAttr.setX(i, 0);
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;

      if (w.finished) {
        this.disposeWish(w);
        this.wishes.splice(wIdx, 1);
      }
    }
  }

  private disposeWish(w: WishOrbInstance): void {
    this.parent.remove(w.group);
    w.orbPoints.geometry.dispose();
    w.orbMaterial.dispose();
    w.trailPoints.geometry.dispose();
    w.trailMaterial.dispose();
  }

  public dispose(): void {
    for (const w of this.wishes) {
      this.disposeWish(w);
    }
    this.wishes = [];
  }
}
