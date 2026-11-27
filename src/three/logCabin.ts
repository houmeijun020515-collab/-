import * as THREE from 'three';

export interface LogCabinSystem {
  group: THREE.Group;
  update: (elapsedTime: number, wishBoost: number) => void;
  setPixelRatio: (ratio: number) => void;
  dispose: () => void;
}

function createLogWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#5A341C');
  grad.addColorStop(0.45, '#774729');
  grad.addColorStop(0.85, '#5E361E');
  grad.addColorStop(1, '#442513');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle horizontal wood grain streaks
  for (let i = 0; i < 65; i++) {
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(42, 20, 9, 0.28)' : 'rgba(158, 104, 64, 0.22)';
    ctx.lineWidth = 1 + Math.random() * 1.8;
    const y = Math.random() * 128;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (Math.random() - 0.5) * 8, 170, y + (Math.random() - 0.5) * 8, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWindowGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 70, 8, 64, 64, 78);
  grad.addColorStop(0, '#FFF6CC');
  grad.addColorStop(0.45, '#FFD06B');
  grad.addColorStop(0.85, '#F09737');
  grad.addColorStop(1, '#CC6C22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createChimneySmokeSystem(
  chimneyLocalPos: THREE.Vector3,
  count = 64,
): {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  material: THREE.ShaderMaterial;
  dispose: () => void;
} {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3); // x: phase offset, y: speed, z: size

  for (let i = 0; i < count; i++) {
    positions[i * 3] = chimneyLocalPos.x;
    positions[i * 3 + 1] = chimneyLocalPos.y;
    positions[i * 3 + 2] = chimneyLocalPos.z;

    seeds[i * 3] = i / count;
    seeds[i * 3 + 1] = 0.22 + Math.random() * 0.08;
    seeds[i * 3 + 2] = 28 + Math.random() * 24;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute vec3 aSeed;
      varying float vLife;
      varying float vSeed;

      void main() {
        float life = fract(uTime * aSeed.y + aSeed.x);
        vLife = life;
        vSeed = aSeed.x;

        vec3 p = position;
        p.y += life * 3.45;
        // Gentle winter breeze drifting right and slightly back with organic curl
        float curl = sin(uTime * 1.4 + life * 5.0 + aSeed.x * 12.0);
        p.x += life * 0.95 + curl * (0.06 + life * 0.22);
        p.z -= life * 0.45 + cos(uTime * 1.1 + life * 4.0 + aSeed.x * 9.0) * (0.05 + life * 0.16);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float expand = 0.55 + life * 1.75;
        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = aSeed.z * expand * uPixelRatio * (12.0 / dist);
        gl_PointSize = clamp(gl_PointSize, 3.0, 56.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying float vSeed;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        float puff = smoothstep(0.5, 0.04, d);
        float fadeIn = smoothstep(0.0, 0.14, vLife);
        float fadeOut = 1.0 - smoothstep(0.45, 1.0, vLife);
        float alpha = puff * puff * fadeIn * fadeOut * 0.34;

        // Warm hearth-lit mist near chimney lip transitioning to cool moonlit smoke
        vec3 warmSmoke = vec3(0.95, 0.88, 0.78);
        vec3 coolSmoke = vec3(0.76, 0.83, 0.92);
        vec3 col = mix(warmSmoke, coolSmoke, smoothstep(0.0, 0.55, vLife));

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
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
 * Builds a cozy Nordic Christmas log cabin with stacked logs, snow-capped gable roof,
 * warm glowing windows, festive door wreath, and rising chimney smoke.
 */
export function createLogCabin(isSoftwareGl: boolean, pixelRatio: number): LogCabinSystem {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const woodTex = createLogWoodTexture();
  const windowGlowTex = createWindowGlowTexture();
  disposables.push(woodTex, windowGlowTex);

  const logMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.84,
    metalness: 0.04,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B88454'),
    roughness: 0.82,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3B2214'),
    roughness: 0.86,
  });
  const roofTimberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#282C38'),
    roughness: 0.85,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8F0FA'),
    roughness: 0.86,
    metalness: 0.03,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5A4E4B'),
    roughness: 0.9,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6E231D'),
    roughness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8C358'),
    metalness: 0.88,
    roughness: 0.24,
  });
  const wreathGreenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1E5C3A'),
    roughness: 0.78,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#C41E3A'),
    roughness: 0.45,
  });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    map: windowGlowTex,
    emissive: new THREE.Color('#FFB84D'),
    emissiveMap: windowGlowTex,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  disposables.push(
    logMat,
    logEndMat,
    darkTimberMat,
    roofTimberMat,
    snowMat,
    stoneMat,
    doorMat,
    goldMat,
    wreathGreenMat,
    crimsonMat,
    windowGlassMat,
  );

  // 1. Subtle snow foundation mound so cabin sits organically in the snowdrift
  const moundGeo = new THREE.CylinderGeometry(2.05, 2.35, 0.16, 20);
  const mound = new THREE.Mesh(moundGeo, snowMat);
  mound.position.y = 0.06;
  mound.scale.set(1.06, 1.0, 0.92);
  mound.receiveShadow = !isSoftwareGl;
  group.add(mound);
  disposables.push(moundGeo);

  // 2. Inner timber core shell (prevents gaps between stacked horizontal logs)
  const coreGeo = new THREE.BoxGeometry(2.48, 1.48, 2.08);
  const coreMesh = new THREE.Mesh(coreGeo, darkTimberMat);
  coreMesh.position.y = 0.82;
  coreMesh.castShadow = !isSoftwareGl;
  coreMesh.receiveShadow = !isSoftwareGl;
  group.add(coreMesh);
  disposables.push(coreGeo);

  // 3. Stacked interlocking horizontal pine logs along front/back & left/right walls
  const fbLogGeo = new THREE.CylinderGeometry(0.112, 0.112, 2.92, 10);
  fbLogGeo.rotateZ(Math.PI / 2);
  const lrLogGeo = new THREE.CylinderGeometry(0.112, 0.112, 2.52, 10);
  lrLogGeo.rotateX(Math.PI / 2);
  const logCapGeo = new THREE.CircleGeometry(0.095, 10);
  disposables.push(fbLogGeo, lrLogGeo, logCapGeo);

  const logRows = 7;
  for (let row = 0; row < logRows; row++) {
    const yFB = 0.18 + row * 0.21;
    for (const zSign of [-1, 1]) {
      const log = new THREE.Mesh(fbLogGeo, logMat);
      log.position.set(0, yFB, zSign * 1.06);
      log.castShadow = !isSoftwareGl;
      log.receiveShadow = !isSoftwareGl;
      group.add(log);

      // End grain caps
      for (const xSign of [-1, 1]) {
        const cap = new THREE.Mesh(logCapGeo, logEndMat);
        cap.position.set(xSign * 1.462, yFB, zSign * 1.06);
        cap.rotation.y = xSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(cap);
      }
    }

    const yLR = 0.28 + row * 0.21;
    for (const xSign of [-1, 1]) {
      const log = new THREE.Mesh(lrLogGeo, logMat);
      log.position.set(xSign * 1.26, yLR, 0);
      log.castShadow = !isSoftwareGl;
      log.receiveShadow = !isSoftwareGl;
      group.add(log);

      for (const zSign of [-1, 1]) {
        const cap = new THREE.Mesh(logCapGeo, logEndMat);
        cap.position.set(xSign * 1.26, yLR, zSign * 1.262);
        cap.rotation.y = zSign > 0 ? 0 : Math.PI;
        group.add(cap);
      }
    }
  }

  // 4. Triangular gable wall infill under pitched roof
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.26, 0);
  gableShape.lineTo(1.26, 0);
  gableShape.lineTo(0, 1.05);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.1, bevelEnabled: false });
  gableGeo.translate(0, 1.54, -1.05);
  const gableMesh = new THREE.Mesh(gableGeo, logMat);
  gableMesh.castShadow = !isSoftwareGl;
  group.add(gableMesh);
  disposables.push(gableGeo);

  // 5. Pitched gable roof + overhanging snow blanket + soft ridge snow cap
  const roofSlopeAngle = 0.69;
  const roofSlabGeo = new THREE.BoxGeometry(1.94, 0.09, 2.76);
  const snowSlabGeo = new THREE.BoxGeometry(2.0, 0.14, 2.84);
  const ridgeSnowGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.84, 12);
  ridgeSnowGeo.rotateX(Math.PI / 2);
  const eaveSnowGeo = new THREE.CylinderGeometry(0.075, 0.075, 2.84, 10);
  eaveSnowGeo.rotateX(Math.PI / 2);
  disposables.push(roofSlabGeo, snowSlabGeo, ridgeSnowGeo, eaveSnowGeo);

  for (const side of [-1, 1]) {
    const roofPivot = new THREE.Group();
    roofPivot.position.set(0, 2.66, 0);
    roofPivot.rotation.z = -side * roofSlopeAngle;

    const slab = new THREE.Mesh(roofSlabGeo, roofTimberMat);
    slab.position.set(side * 0.84, 0, 0);
    slab.castShadow = !isSoftwareGl;
    slab.receiveShadow = !isSoftwareGl;

    const snow = new THREE.Mesh(snowSlabGeo, snowMat);
    snow.position.set(side * 0.85, 0.1, 0);
    snow.receiveShadow = !isSoftwareGl;

    const eaveRoll = new THREE.Mesh(eaveSnowGeo, snowMat);
    eaveRoll.position.set(side * 1.81, 0.08, 0);

    roofPivot.add(slab, snow, eaveRoll);
    group.add(roofPivot);
  }

  const ridgeSnow = new THREE.Mesh(ridgeSnowGeo, snowMat);
  ridgeSnow.position.set(0, 2.76, 0);
  group.add(ridgeSnow);

  // 6. Front door, festive holly wreath, warm glowing windows & snow-dusted sills
  const doorGeo = new THREE.BoxGeometry(0.56, 1.02, 0.08);
  const doorFrameGeo = new THREE.BoxGeometry(0.66, 1.1, 0.07);
  const knobGeo = new THREE.SphereGeometry(0.035, 8, 8);
  const doorMesh = new THREE.Mesh(doorGeo, doorMat);
  doorMesh.position.set(-0.46, 0.62, 1.16);
  const doorFrame = new THREE.Mesh(doorFrameGeo, darkTimberMat);
  doorFrame.position.set(-0.46, 0.62, 1.14);
  const knob = new THREE.Mesh(knobGeo, goldMat);
  knob.position.set(-0.26, 0.58, 1.21);
  group.add(doorFrame, doorMesh, knob);

  // Tiny door wreath
  const doorWreathGeo = new THREE.TorusGeometry(0.11, 0.032, 8, 16);
  const doorBowGeo = new THREE.BoxGeometry(0.09, 0.05, 0.03);
  const doorWreath = new THREE.Mesh(doorWreathGeo, wreathGreenMat);
  doorWreath.position.set(-0.46, 0.82, 1.22);
  const doorBow = new THREE.Mesh(doorBowGeo, crimsonMat);
  doorBow.position.set(-0.46, 0.72, 1.24);
  group.add(doorWreath, doorBow);
  disposables.push(doorGeo, doorFrameGeo, knobGeo, doorWreathGeo, doorBowGeo);

  // Small snow-capped front door awning + porch step
  const awningGeo = new THREE.BoxGeometry(0.86, 0.07, 0.44);
  const awningSnowGeo = new THREE.BoxGeometry(0.9, 0.08, 0.48);
  const stepGeo = new THREE.BoxGeometry(0.84, 0.12, 0.38);
  const awning = new THREE.Mesh(awningGeo, darkTimberMat);
  awning.position.set(-0.46, 1.22, 1.32);
  awning.rotation.x = 0.28;
  const awningSnow = new THREE.Mesh(awningSnowGeo, snowMat);
  awningSnow.position.set(-0.46, 1.27, 1.33);
  awningSnow.rotation.x = 0.28;
  const step = new THREE.Mesh(stepGeo, stoneMat);
  step.position.set(-0.46, 0.1, 1.3);
  group.add(awning, awningSnow, step);
  disposables.push(awningGeo, awningSnowGeo, stepGeo);

  // Helper for framed glowing cottage windows with cross mullions & snow sill
  const winPaneGeo = new THREE.PlaneGeometry(0.56, 0.56);
  const winFrameGeo = new THREE.BoxGeometry(0.66, 0.66, 0.06);
  const mullionVGeo = new THREE.BoxGeometry(0.045, 0.58, 0.05);
  const mullionHGeo = new THREE.BoxGeometry(0.58, 0.045, 0.05);
  const sillGeo = new THREE.BoxGeometry(0.74, 0.07, 0.14);
  const sillSnowGeo = new THREE.BoxGeometry(0.74, 0.055, 0.15);
  disposables.push(winPaneGeo, winFrameGeo, mullionVGeo, mullionHGeo, sillGeo, sillSnowGeo);

  const addWindow = (x: number, y: number, z: number, rotY: number, scale = 1.0) => {
    const winGroup = new THREE.Group();
    winGroup.position.set(x, y, z);
    winGroup.rotation.y = rotY;
    winGroup.scale.setScalar(scale);

    const frame = new THREE.Mesh(winFrameGeo, darkTimberMat);
    const pane = new THREE.Mesh(winPaneGeo, windowGlassMat);
    pane.position.z = 0.035;
    const mV = new THREE.Mesh(mullionVGeo, darkTimberMat);
    mV.position.z = 0.045;
    const mH = new THREE.Mesh(mullionHGeo, darkTimberMat);
    mH.position.z = 0.045;
    const sill = new THREE.Mesh(sillGeo, darkTimberMat);
    sill.position.set(0, -0.34, 0.05);
    const sillSnow = new THREE.Mesh(sillSnowGeo, snowMat);
    sillSnow.position.set(0, -0.29, 0.055);

    winGroup.add(frame, pane, mV, mH, sill, sillSnow);
    group.add(winGroup);
  };

  // Front glowing cottage window, left-side tree-facing window, and attic gable window
  addWindow(0.54, 0.88, 1.15, 0, 1.0);
  addWindow(-1.35, 0.9, 0.0, -Math.PI / 2, 1.05);
  addWindow(0, 1.98, 1.07, 0, 0.68);

  // Warm hearth PointLight spilling golden light onto the snowy porch & Santa
  const hearthLight = new THREE.PointLight('#FFB14D', 4.8, 9.5, 1.8);
  hearthLight.position.set(0.15, 1.15, 1.95);
  group.add(hearthLight);

  // 7. Stone Chimney + Snow Rim + Rising Chimney Smoke Plume
  const chimneyGeo = new THREE.BoxGeometry(0.42, 1.15, 0.42);
  const chimneyCapGeo = new THREE.BoxGeometry(0.52, 0.11, 0.52);
  const chimneySnowGeo = new THREE.BoxGeometry(0.54, 0.06, 0.54);
  const chimneyMesh = new THREE.Mesh(chimneyGeo, stoneMat);
  chimneyMesh.position.set(0.78, 2.55, -0.36);
  chimneyMesh.castShadow = !isSoftwareGl;
  const chimneyCap = new THREE.Mesh(chimneyCapGeo, stoneMat);
  chimneyCap.position.set(0.78, 3.12, -0.36);
  const chimneySnow = new THREE.Mesh(chimneySnowGeo, snowMat);
  chimneySnow.position.set(0.78, 3.19, -0.36);
  group.add(chimneyMesh, chimneyCap, chimneySnow);
  disposables.push(chimneyGeo, chimneyCapGeo, chimneySnowGeo);

  const smoke = createChimneySmokeSystem(new THREE.Vector3(0.78, 3.24, -0.36), 64);
  smoke.material.uniforms.uPixelRatio.value = pixelRatio;
  group.add(smoke.points);
  disposables.push(smoke);

  const update = (elapsedTime: number, wishBoost: number) => {
    smoke.material.uniforms.uTime.value = elapsedTime;
    // Gentle cozy fireplace flicker inside the windows
    const flicker =
      Math.sin(elapsedTime * 3.1) * 0.08 + Math.sin(elapsedTime * 7.3) * 0.04;
    windowGlassMat.emissiveIntensity = 1.45 + flicker + wishBoost * 0.45;
    hearthLight.intensity = 4.8 + flicker * 2.5 + wishBoost * 2.2;
  };

  const setPixelRatio = (ratio: number) => {
    smoke.material.uniforms.uPixelRatio.value = ratio;
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return { group, update, setPixelRatio, dispose };
}
