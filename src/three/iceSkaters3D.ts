import * as THREE from 'three';

export interface IceSkaters3DSystem {
  group: THREE.Group;
  update: (
    elapsedTime: number,
    smoothMorph: number,
    focusProgress: number,
    wishBoost: number,
    getGroundHeight: (x: number, z: number) => number,
  ) => void;
  dispose: () => void;
}

interface SkaterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  hairOrScarfPivot: THREE.Group;
  materials: THREE.Material[];
}

function createSkateGroup(
  bootMat: THREE.Material,
  bladeMat: THREE.Material,
  legMat: THREE.Material,
  legRadius: number,
  legLength: number,
): THREE.Group {
  const legPivot = new THREE.Group();

  const leg = new THREE.Mesh(
    new THREE.CapsuleGeometry(legRadius, legLength, 6, 10),
    legMat,
  );
  leg.position.y = -legLength * 0.55;
  legPivot.add(leg);

  // Ice skating boot seated cleanly at bottom of leg
  const bootY = -legLength - 0.04;
  const ankleCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(legRadius * 1.18, legRadius * 1.1, 0.09, 10),
    bootMat,
  );
  ankleCuff.position.set(0, bootY + 0.03, 0);

  const bootFoot = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.048, 0.1, 6, 10),
    bootMat,
  );
  bootFoot.rotation.x = Math.PI / 2;
  bootFoot.position.set(0, bootY - 0.02, 0.035);

  // Blade stanchions + curved silver steel runner
  const strutFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.038, 0.02),
    bladeMat,
  );
  strutFront.position.set(0, bootY - 0.072, 0.075);

  const strutBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.038, 0.02),
    bladeMat,
  );
  strutBack.position.set(0, bootY - 0.072, -0.02);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.018, 0.23),
    bladeMat,
  );
  blade.position.set(0, bootY - 0.092, 0.035);

  const bladeTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.014, 8),
    bladeMat,
  );
  bladeTip.rotation.z = Math.PI / 2;
  bladeTip.position.set(0, bootY - 0.084, 0.15);

  legPivot.add(ankleCuff, bootFoot, strutFront, strutBack, blade, bladeTip);
  return legPivot;
}

function createBoySkaterRig(geometries: THREE.BufferGeometry[]): SkaterRig {
  const root = new THREE.Group();
  const materials: THREE.Material[] = [];

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({
      transparent: true,
      opacity: 0.78,
      depthWrite: true,
      ...params,
    });
    m.userData.baseOpacity = params.opacity ?? 0.78;
    materials.push(m);
    return m;
  };

  const coatMat = makeMat({ color: '#334E63', roughness: 0.78 });
  const pantsMat = makeMat({ color: '#1F2C38', roughness: 0.82 });
  const skinMat = makeMat({ color: '#C29D8C', roughness: 0.72 });
  const hairMat = makeMat({ color: '#3E2519', roughness: 0.86 });
  const hairHighlightMat = makeMat({ color: '#563423', roughness: 0.82 });
  const scarfMat = makeMat({ color: '#A1394B', roughness: 0.82 });
  const bootMat = makeMat({ color: '#241A17', roughness: 0.55 });
  const bladeMat = makeMat({ color: '#DCECFB', metalness: 0.88, roughness: 0.2, opacity: 0.9 });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#112033',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  shadowMat.userData.baseOpacity = 0.32;
  materials.push(shadowMat);

  // Soft elliptical ice shadow
  const shadowGeo = new THREE.CircleGeometry(0.26, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  shadow.scale.set(1.0, 1.0, 1.35);
  root.add(shadow);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.44, 0);
  root.add(bodyPivot);

  // Torso jacket
  const torsoGeo = new THREE.CapsuleGeometry(0.145, 0.22, 8, 12);
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, coatMat);
  torso.position.set(0, 0.2, 0);
  torso.scale.set(1.05, 1.0, 0.82);
  bodyPivot.add(torso);

  // Legs with proper ice skates
  const leftLegPivot = createSkateGroup(bootMat, bladeMat, pantsMat, 0.055, 0.3);
  leftLegPivot.position.set(0.075, 0.02, 0);
  const rightLegPivot = createSkateGroup(bootMat, bladeMat, pantsMat, 0.055, 0.3);
  rightLegPivot.position.set(-0.075, 0.02, 0);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Arms: left hand tucked casually near pocket, right arm swinging gently
  const armGeo = new THREE.CapsuleGeometry(0.042, 0.2, 6, 10);
  geometries.push(armGeo);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.16, 0.32, 0.02);
  const lArm = new THREE.Mesh(armGeo, coatMat);
  lArm.position.set(-0.02, -0.13, 0.03);
  lArm.rotation.z = -0.18;
  lArm.rotation.x = -0.22;
  leftArmPivot.add(lArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.16, 0.32, 0.02);
  const rArm = new THREE.Mesh(armGeo, coatMat);
  rArm.position.set(-0.04, -0.12, 0);
  rArm.rotation.z = 0.32;
  rightArmPivot.add(rArm);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  // Head + dark brown curly hair puffs
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.42, 0.01);
  bodyPivot.add(headPivot);

  const headGeo = new THREE.SphereGeometry(0.115, 14, 12);
  const curlGeo = new THREE.SphereGeometry(0.048, 8, 8);
  geometries.push(headGeo, curlGeo);

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 0.1, 0);
  headPivot.add(head);

  const curlOffsets: Array<[number, number, number, number, boolean]> = [
    [0, 0.21, 0.01, 1.1, false],
    [-0.065, 0.19, 0.03, 0.95, true],
    [0.065, 0.19, 0.03, 0.95, false],
    [-0.095, 0.14, -0.02, 0.9, false],
    [0.095, 0.14, -0.02, 0.9, true],
    [0, 0.18, -0.08, 1.05, false],
    [-0.055, 0.14, -0.09, 0.92, false],
    [0.055, 0.14, -0.09, 0.92, true],
    [-0.04, 0.21, -0.04, 0.95, true],
    [0.04, 0.21, -0.04, 0.95, false],
  ];
  for (const [cx, cy, cz, cs, isHi] of curlOffsets) {
    const puff = new THREE.Mesh(curlGeo, isHi ? hairHighlightMat : hairMat);
    puff.position.set(cx, cy, cz);
    puff.scale.setScalar(cs);
    headPivot.add(puff);
  }

  // Crimson scarf wrap + trailing end
  const scarfCollarGeo = new THREE.TorusGeometry(0.105, 0.032, 8, 16);
  const scarfTailGeo = new THREE.BoxGeometry(0.055, 0.024, 0.2);
  geometries.push(scarfCollarGeo, scarfTailGeo);

  const scarfCollar = new THREE.Mesh(scarfCollarGeo, scarfMat);
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.set(0, 0.39, 0.01);
  bodyPivot.add(scarfCollar);

  const hairOrScarfPivot = new THREE.Group();
  hairOrScarfPivot.position.set(0.03, 0.38, -0.08);
  const scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
  scarfTail.position.set(0, -0.02, -0.09);
  scarfTail.rotation.x = 0.25;
  hairOrScarfPivot.add(scarfTail);
  bodyPivot.add(hairOrScarfPivot);

  return {
    root,
    bodyPivot,
    headPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    hairOrScarfPivot,
    materials,
  };
}

function createGirlSkaterRig(geometries: THREE.BufferGeometry[]): SkaterRig {
  const root = new THREE.Group();
  const materials: THREE.Material[] = [];

  const makeMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({
      transparent: true,
      opacity: 0.78,
      depthWrite: true,
      ...params,
    });
    m.userData.baseOpacity = params.opacity ?? 0.78;
    materials.push(m);
    return m;
  };

  const coatMat = makeMat({ color: '#AD7285', roughness: 0.76 });
  const skirtMat = makeMat({ color: '#995E72', roughness: 0.78 });
  const tightsMat = makeMat({ color: '#212636', roughness: 0.82 });
  const skinMat = makeMat({ color: '#C8A496', roughness: 0.7 });
  const hairMat = makeMat({ color: '#141822', roughness: 0.75 });
  const scarfMat = makeMat({ color: '#DDA7BA', roughness: 0.8 });
  const bootMat = makeMat({ color: '#E3DCE0', roughness: 0.5 });
  const bladeMat = makeMat({ color: '#E3F1FF', metalness: 0.9, roughness: 0.18, opacity: 0.92 });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#112033',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  shadowMat.userData.baseOpacity = 0.32;
  materials.push(shadowMat);

  const shadowGeo = new THREE.CircleGeometry(0.25, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  shadow.scale.set(1.0, 1.0, 1.35);
  root.add(shadow);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.43, 0);
  root.add(bodyPivot);

  // Soft blush-rose sweater bodice & flared skating skirt
  const bodiceGeo = new THREE.CapsuleGeometry(0.125, 0.2, 8, 12);
  const skirtGeo = new THREE.ConeGeometry(0.22, 0.22, 16);
  geometries.push(bodiceGeo, skirtGeo);

  const bodice = new THREE.Mesh(bodiceGeo, coatMat);
  bodice.position.set(0, 0.22, 0);
  bodice.scale.set(0.95, 1.0, 0.8);
  bodyPivot.add(bodice);

  const skirt = new THREE.Mesh(skirtGeo, skirtMat);
  skirt.position.set(0, 0.08, 0);
  bodyPivot.add(skirt);

  // Legs with white figure skates
  const leftLegPivot = createSkateGroup(bootMat, bladeMat, tightsMat, 0.046, 0.29);
  leftLegPivot.position.set(0.065, 0.02, 0);
  const rightLegPivot = createSkateGroup(bootMat, bladeMat, tightsMat, 0.046, 0.29);
  rightLegPivot.position.set(-0.065, 0.02, 0);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Lyrical open figure-skating arms
  const armGeo = new THREE.CapsuleGeometry(0.036, 0.2, 6, 10);
  geometries.push(armGeo);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.14, 0.31, 0.01);
  const lArm = new THREE.Mesh(armGeo, coatMat);
  lArm.position.set(0.07, -0.09, 0.02);
  lArm.rotation.z = -0.68;
  leftArmPivot.add(lArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.14, 0.31, 0.01);
  const rArm = new THREE.Mesh(armGeo, coatMat);
  rArm.position.set(-0.07, -0.09, 0.02);
  rArm.rotation.z = 0.68;
  rightArmPivot.add(rArm);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  // Head + long flowing black hair
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.4, 0.01);
  bodyPivot.add(headPivot);

  const headGeo = new THREE.SphereGeometry(0.108, 14, 12);
  const crownGeo = new THREE.SphereGeometry(0.114, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65);
  geometries.push(headGeo, crownGeo);

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 0.1, 0);
  headPivot.add(head);

  const hairCrown = new THREE.Mesh(crownGeo, hairMat);
  hairCrown.position.set(0, 0.11, -0.012);
  hairCrown.rotation.x = -0.25;
  headPivot.add(hairCrown);

  // Flowing long black hair locks trailing behind shoulders
  const hairOrScarfPivot = new THREE.Group();
  hairOrScarfPivot.position.set(0, 0.08, -0.085);
  const lockCenterGeo = new THREE.CapsuleGeometry(0.068, 0.24, 6, 10);
  const lockSideGeo = new THREE.CapsuleGeometry(0.044, 0.22, 6, 8);
  geometries.push(lockCenterGeo, lockSideGeo);

  const lockCenter = new THREE.Mesh(lockCenterGeo, hairMat);
  lockCenter.position.set(0, -0.14, -0.03);
  lockCenter.scale.set(1.25, 1.0, 0.62);
  lockCenter.rotation.x = 0.32;

  const lockL = new THREE.Mesh(lockSideGeo, hairMat);
  lockL.position.set(0.068, -0.12, -0.015);
  lockL.rotation.z = 0.16;
  lockL.rotation.x = 0.25;

  const lockR = new THREE.Mesh(lockSideGeo, hairMat);
  lockR.position.set(-0.068, -0.12, -0.015);
  lockR.rotation.z = -0.16;
  lockR.rotation.x = 0.25;

  hairOrScarfPivot.add(lockCenter, lockL, lockR);
  headPivot.add(hairOrScarfPivot);

  // Soft pale-pink scarf collar
  const scarfCollarGeo = new THREE.TorusGeometry(0.095, 0.028, 8, 16);
  geometries.push(scarfCollarGeo);
  const scarfCollar = new THREE.Mesh(scarfCollarGeo, scarfMat);
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.set(0, 0.37, 0.01);
  bodyPivot.add(scarfCollar);

  return {
    root,
    bodyPivot,
    headPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    hairOrScarfPivot,
    materials,
  };
}

/**
 * Builds two soft low-opacity 3D ice-skating figures gliding along non-overlapping
 * 3D Bezier loops on the left snowy clearing.
 */
export function createIceSkaters3D(): IceSkaters3DSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  const boy = createBoySkaterRig(geometries);
  const girl = createGirlSkaterRig(geometries);
  boy.root.scale.setScalar(1.06);
  girl.root.scale.setScalar(1.02);

  group.add(boy.root, girl.root);

  // Opposite-direction (clockwise vs counter-clockwise) C1 Figure-8 / S-curve Bezier loops
  // on the left snowy clearing (screenX in [-8.66, -4.81], r >= 5.08):
  // Boy glides back-clockwise / front-counter-clockwise; Girl glides opposite (front-clockwise / back-counter-clockwise),
  // periodically brushing past each other (min3D ~1.16m) with >=0.90m screen gap when vertically aligned.
  const boyCurve = new THREE.CurvePath<THREE.Vector3>();
  boyCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-8.53, 0, 0.25),
      new THREE.Vector3(-7.7, 0, -2.38),
      new THREE.Vector3(-8.56, 0, -3.8),
      new THREE.Vector3(-11.53, 0, -3.8),
    ),
  );
  boyCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-11.53, 0, -3.8),
      new THREE.Vector3(-14.69, 0, -3.8),
      new THREE.Vector3(-13.43, 0, -2.38),
      new THREE.Vector3(-8.53, 0, 0.25),
    ),
  );
  boyCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-8.53, 0, 0.25),
      new THREE.Vector3(-4.52, 0, 2.88),
      new THREE.Vector3(-3.67, 0, 4.3),
      new THREE.Vector3(-5.53, 0, 4.3),
    ),
  );
  boyCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-5.53, 0, 4.3),
      new THREE.Vector3(-7.51, 0, 4.3),
      new THREE.Vector3(-8.77, 0, 2.88),
      new THREE.Vector3(-8.53, 0, 0.25),
    ),
  );

  const girlCurve = new THREE.CurvePath<THREE.Vector3>();
  girlCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-6.7, 0, 0.85),
      new THREE.Vector3(-6.9, 0, 3.39),
      new THREE.Vector3(-5.83, 0, 4.75),
      new THREE.Vector3(-4.13, 0, 4.75),
    ),
  );
  girlCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-4.13, 0, 4.75),
      new THREE.Vector3(-2.52, 0, 4.75),
      new THREE.Vector3(-3.25, 0, 3.39),
      new THREE.Vector3(-6.7, 0, 0.85),
    ),
  );
  girlCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-6.7, 0, 0.85),
      new THREE.Vector3(-10.9, 0, -1.69),
      new THREE.Vector3(-11.97, 0, -3.05),
      new THREE.Vector3(-9.27, 0, -3.05),
    ),
  );
  girlCurve.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(-9.27, 0, -3.05),
      new THREE.Vector3(-6.72, 0, -3.05),
      new THREE.Vector3(-5.98, 0, -1.69),
      new THREE.Vector3(-6.7, 0, 0.85),
    ),
  );

  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _tanAhead = new THREE.Vector3();
  const _cross = new THREE.Vector3();

  const applyRigFade = (rig: SkaterRig, fade: number) => {
    for (const mat of rig.materials) {
      const base = (mat.userData.baseOpacity as number | undefined) ?? 0.78;
      mat.opacity = base * fade;
    }
  };

  const update = (
    elapsedTime: number,
    smoothMorph: number,
    focusProgress: number,
    wishBoost: number,
    getGroundHeight: (x: number, z: number) => number,
  ) => {
    // Disappear cleanly when tree scatters into nebula or during photo focus
    const visibility = Math.max(0, 1 - smoothMorph * 1.35) * (1 - focusProgress);
    group.visible = visibility > 0.015;
    if (!group.visible) return;

    applyRigFade(boy, visibility);
    applyRigFade(girl, visibility);

    // 1. Boy skater: casual rhythmic ice-push stride along sweeping Figure-8 / S-curve
    const boyT = (elapsedTime * 0.027) % 1;
    boyCurve.getPointAt(boyT, _pos);
    boyCurve.getTangentAt(boyT, _tan);
    boyCurve.getTangentAt((boyT + 0.03) % 1, _tanAhead);

    _cross.crossVectors(_tan, _tanAhead);
    const boyBank = -THREE.MathUtils.clamp(_cross.y * 2.6, -0.26, 0.26);

    const boyGroundY = getGroundHeight(_pos.x, _pos.z);
    const boyStridePhase = elapsedTime * (3.1 + wishBoost * 0.8);
    const boyBounce = Math.abs(Math.sin(boyStridePhase)) * 0.065;

    boy.root.position.set(_pos.x, boyGroundY + boyBounce, _pos.z);
    boy.root.rotation.y = Math.atan2(_tan.x, _tan.z);

    boy.bodyPivot.rotation.z = THREE.MathUtils.lerp(boy.bodyPivot.rotation.z, boyBank, 0.08);
    boy.bodyPivot.rotation.x = 0.09;

    const boyStride = Math.sin(boyStridePhase) * 0.44;
    boy.leftLegPivot.rotation.x = boyStride;
    boy.rightLegPivot.rotation.x = -boyStride;

    boy.leftArmPivot.rotation.x = 0.08;
    boy.rightArmPivot.rotation.x = -boyStride * 0.72;
    boy.headPivot.rotation.y = Math.sin(elapsedTime * 0.9) * 0.16;
    boy.hairOrScarfPivot.rotation.x = 0.15 + Math.sin(elapsedTime * 4.2) * 0.14;

    // 2. Girl skater: graceful figure-skating arabesque glide in opposite direction
    const girlT = (elapsedTime * 0.027 + 0.24) % 1;
    girlCurve.getPointAt(girlT, _pos);
    girlCurve.getTangentAt(girlT, _tan);
    girlCurve.getTangentAt((girlT + 0.03) % 1, _tanAhead);

    _cross.crossVectors(_tan, _tanAhead);
    const girlBank = -THREE.MathUtils.clamp(_cross.y * 2.8, -0.28, 0.28);

    const girlGroundY = getGroundHeight(_pos.x, _pos.z);
    const girlPhase = elapsedTime * (2.3 + wishBoost * 0.7);
    const girlFloat = (0.5 - 0.5 * Math.cos(girlPhase * 2)) * 0.075;

    girl.root.position.set(_pos.x, girlGroundY + girlFloat, _pos.z);
    girl.root.rotation.y = Math.atan2(_tan.x, _tan.z);

    girl.bodyPivot.rotation.z = THREE.MathUtils.lerp(girl.bodyPivot.rotation.z, girlBank, 0.08);
    girl.bodyPivot.rotation.x = 0.14 + Math.sin(girlPhase) * 0.06;

    const arabesqueWave = Math.max(0, Math.sin(girlPhase));
    const oppositeWave = Math.max(0, -Math.sin(girlPhase));
    girl.leftLegPivot.rotation.x = 0.12 + arabesqueWave * 0.68 - oppositeWave * 0.18;
    girl.rightLegPivot.rotation.x = 0.12 + oppositeWave * 0.55 - arabesqueWave * 0.15;

    girl.leftArmPivot.rotation.z = 0.18 + Math.sin(girlPhase) * 0.2;
    girl.rightArmPivot.rotation.z = -0.18 - Math.sin(girlPhase) * 0.2;
    girl.leftArmPivot.rotation.x = -0.12 + Math.cos(girlPhase) * 0.14;
    girl.rightArmPivot.rotation.x = -0.12 - Math.cos(girlPhase) * 0.14;

    girl.headPivot.rotation.y = Math.sin(elapsedTime * 0.75 + 1.2) * 0.18;
    girl.hairOrScarfPivot.rotation.x = 0.22 + Math.sin(elapsedTime * 3.6) * 0.12;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    boy.materials.forEach((m) => m.dispose());
    girl.materials.forEach((m) => m.dispose());
  };

  return { group, update, dispose };
}
