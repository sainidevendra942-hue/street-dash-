import * as THREE from 'three';
import { SkinDefinition, getSkinById } from './shop';

export interface RunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  cape?: THREE.Group;
  scarf?: THREE.Group;
}

export interface CarRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
}

export interface BarrierRig {
  group: THREE.Group;
  beacons: THREE.Mesh[];
}

export function createRunnerModel(skin: SkinDefinition = getSkinById('classic')): RunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const bodyMetal = skin.metalness ?? 0.04;
  const bodyRough = skin.roughness ?? 0.72;

  // Materials driven by active Shop skin
  const hoodieMat = new THREE.MeshStandardMaterial({
    color: skin.hoodieColor,
    roughness: bodyRough,
    metalness: bodyMetal,
  });
  const hoodieDarkMat = new THREE.MeshStandardMaterial({
    color: skin.hoodieDarkColor,
    roughness: Math.min(0.95, bodyRough + 0.08),
    metalness: bodyMetal,
  });
  const teeMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.85,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skin.skinColor,
    roughness: 0.58,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: skin.hairColor,
    roughness: skin.crown ? 0.25 : 0.65,
    metalness: skin.crown ? 0.78 : 0.02,
  });
  const hairHighlightMat = new THREE.MeshStandardMaterial({
    color: skin.hairHighlightColor,
    roughness: skin.crown ? 0.2 : 0.6,
    metalness: skin.crown ? 0.85 : 0.02,
  });
  const sunglassesMat = new THREE.MeshStandardMaterial({
    color: skin.ninjaAccent ?? 0x1e293b,
    emissive: skin.ninjaAccent ?? 0x000000,
    emissiveIntensity: skin.ninjaAccent ? 1.2 : 0,
    roughness: 0.2,
    metalness: 0.65,
  });
  const jeansMat = new THREE.MeshStandardMaterial({
    color: skin.jeansColor,
    roughness: skin.crown ? 0.28 : 0.82,
    metalness: bodyMetal,
  });
  const jeansDarkMat = new THREE.MeshStandardMaterial({
    color: skin.jeansDarkColor,
    roughness: skin.crown ? 0.32 : 0.86,
    metalness: bodyMetal,
  });
  const shoeBlueMat = new THREE.MeshStandardMaterial({
    color: skin.shoeColor,
    roughness: skin.crown ? 0.22 : 0.42,
    metalness: Math.max(0.1, bodyMetal),
  });
  const shoeSkyMat = new THREE.MeshStandardMaterial({
    color: skin.shoeAccentColor,
    roughness: 0.32,
    metalness: 0.25,
  });
  const soleWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.62,
  });
  const heelGlowMat = new THREE.MeshStandardMaterial({
    color: skin.heelGlowColor,
    emissive: skin.heelGlowColor,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });
  const cordWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.5,
  });

  const shadowify = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // --- PELVIS / HIPS (y ≈ 0.82) ---
  const pelvis = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), jeansMat));
  pelvis.position.y = 0.83;
  body.add(pelvis);

  // Subtle back pocket seams visible from chase camera
  const pocketGeo = new THREE.BoxGeometry(0.11, 0.1, 0.02);
  const leftPocket = new THREE.Mesh(pocketGeo, jeansDarkMat);
  leftPocket.position.set(-0.1, 0.82, 0.132);
  const rightPocket = new THREE.Mesh(pocketGeo, jeansDarkMat);
  rightPocket.position.set(0.1, 0.82, 0.132);
  body.add(leftPocket, rightPocket);

  // Optional superhero utility belt
  if (skin.beltColor !== undefined) {
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.08, 0.28),
      new THREE.MeshStandardMaterial({
        color: skin.beltColor,
        metalness: 0.72,
        roughness: 0.25,
      })
    );
    belt.position.y = 0.91;
    body.add(belt);
  }

  // --- TORSO (HOODIE / SUIT) ---
  const torso = shadowify(
    new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.215, 0.54, 16), hoodieMat)
  );
  torso.scale.set(1.06, 1, 0.72);
  torso.position.y = 1.15;
  body.add(torso);

  // Ribbed hem
  const hem = shadowify(
    new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.218, 0.085, 16), hoodieDarkMat)
  );
  hem.scale.set(1.05, 1, 0.73);
  hem.position.y = 0.9;
  body.add(hem);

  // Dark t-shirt peeking at front side
  const frontTee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.05), teeMat);
  frontTee.position.set(0, 1.16, -0.155);
  body.add(frontTee);

  // Back center seam line
  const backSeam = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.46, 0.02), hoodieDarkMat);
  backSeam.position.set(0, 1.13, 0.17);
  body.add(backSeam);

  // Optional Superhero flowing cape
  let cape: THREE.Group | undefined;
  if (skin.capeColor !== undefined) {
    cape = new THREE.Group();
    cape.position.set(0, 1.4, 0.16);
    const capeMat = new THREE.MeshStandardMaterial({
      color: skin.capeColor,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const capeUpper = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.03), capeMat));
    capeUpper.position.set(0, -0.24, 0.04);
    const capeLower = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.03), capeMat));
    capeLower.position.set(0, -0.68, 0.11);
    capeLower.rotation.x = 0.18;
    cape.add(capeUpper, capeLower);
    body.add(cape);
  }

  // Optional Cyber Ninja neon back stripes, sheath & flowing headband scarf
  let scarf: THREE.Group | undefined;
  if (skin.ninjaAccent !== undefined) {
    const glowMat = new THREE.MeshStandardMaterial({
      color: skin.ninjaAccent,
      emissive: skin.ninjaAccent,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.03), glowMat);
    backStripe.position.set(0, 1.15, 0.175);
    const sheath = shadowify(
      new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.72, 0.075), hoodieDarkMat)
    );
    sheath.position.set(0.05, 1.24, 0.2);
    sheath.rotation.z = -0.62;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 8), glowMat);
    hilt.position.set(-0.22, 1.56, 0.2);
    hilt.rotation.z = -0.62;
    body.add(backStripe, sheath, hilt);

    scarf = new THREE.Group();
    scarf.position.set(0, 1.56, 0.2);
    const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.48), glowMat);
    tail1.position.set(-0.08, -0.05, 0.24);
    tail1.rotation.y = 0.22;
    const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.38), glowMat);
    tail2.position.set(0.09, -0.08, 0.2);
    tail2.rotation.y = -0.25;
    scarf.add(tail1, tail2);
    body.add(scarf);
  } else {
    // Classic hoodie resting hood on upper back (skip when covered by cape/ninja gear)
    const hoodBack = shadowify(
      new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), hoodieMat)
    );
    hoodBack.scale.set(1.18, 0.82, 0.72);
    hoodBack.position.set(0, 1.38, 0.115);
    hoodBack.rotation.x = 0.35;
    body.add(hoodBack);

    const hoodFold = shadowify(
      new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.048, 10, 18, Math.PI * 1.15), hoodieDarkMat)
    );
    hoodFold.position.set(0, 1.41, 0.05);
    hoodFold.rotation.set(Math.PI * 0.42, 0, Math.PI * -0.075);
    body.add(hoodFold);

    // White drawstrings peeking beside neck/shoulders
    const cordGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.22, 6);
    const leftCord = new THREE.Mesh(cordGeo, cordWhiteMat);
    leftCord.position.set(-0.085, 1.32, -0.14);
    leftCord.rotation.set(-0.18, 0, 0.12);
    const rightCord = new THREE.Mesh(cordGeo, cordWhiteMat);
    rightCord.position.set(0.085, 1.32, -0.14);
    rightCord.rotation.set(-0.18, 0, -0.12);
    body.add(leftCord, rightCord);
  }

  // --- NECK & HEAD ---
  const neck = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.12, 12), skinMat));
  neck.position.y = 1.46;
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.67, 0);
  body.add(head);

  const cranium = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.225, 18, 16), skinMat));
  cranium.scale.set(0.98, 1.04, 0.96);
  head.add(cranium);

  // Visible side ears
  const earGeo = new THREE.SphereGeometry(0.055, 10, 10);
  const leftEar = shadowify(new THREE.Mesh(earGeo, skinMat));
  leftEar.scale.set(0.55, 1.05, 0.85);
  leftEar.position.set(-0.22, -0.02, 0.01);
  const rightEar = shadowify(new THREE.Mesh(earGeo, skinMat));
  rightEar.scale.set(0.55, 1.05, 0.85);
  rightEar.position.set(0.22, -0.02, 0.01);
  head.add(leftEar, rightEar);

  // Sunglasses frame & side temples wrapping behind ears
  const templeGeo = new THREE.BoxGeometry(0.026, 0.032, 0.2);
  const leftTemple = new THREE.Mesh(templeGeo, sunglassesMat);
  leftTemple.position.set(-0.225, 0.02, -0.06);
  const rightTemple = new THREE.Mesh(templeGeo, sunglassesMat);
  rightTemple.position.set(0.225, 0.02, -0.06);
  const glassesFront = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.095, 0.05), sunglassesMat);
  glassesFront.position.set(0, 0.01, -0.2);
  head.add(leftTemple, rightTemple, glassesFront);

  // Optional Cyber Ninja glowing headband ring
  if (skin.ninjaAccent !== undefined) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.026, 8, 20),
      sunglassesMat
    );
    band.position.set(0, 0.05, 0.02);
    band.rotation.x = Math.PI / 2;
    head.add(band);
  }

  // Optional Golden Runner floating halo crown
  if (skin.crown) {
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      metalness: 0.95,
      roughness: 0.12,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 24), crownMat);
    ring.position.set(0, 0.34, 0.02);
    ring.rotation.x = Math.PI / 2;
    head.add(ring);
  }

  // Brown/styled spiky hair cap covering the full back & crown (main visual read from chase cam!)
  const hairBack = shadowify(
    new THREE.Mesh(new THREE.SphereGeometry(0.238, 18, 16), hairMat)
  );
  hairBack.scale.set(1.01, 1.02, 1.01);
  hairBack.position.set(0, 0.045, 0.035);
  head.add(hairBack);

  // Tapered nape hair down the back of head
  const hairNape = shadowify(
    new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.16, 12), hairMat)
  );
  hairNape.position.set(0, -0.085, 0.07);
  hairNape.scale.set(1.02, 1, 0.88);
  head.add(hairNape);

  // Layered spiky swept hair tufts (iconic silhouette from the user's image!)
  const spikeDefs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    scale: [number, number, number];
    light?: boolean;
  }> = [
    { pos: [0, 0.26, 0.02], rot: [-0.35, 0, 0], scale: [0.13, 0.2, 0.15], light: true },
    { pos: [-0.1, 0.23, 0.06], rot: [-0.45, 0.2, 0.35], scale: [0.11, 0.17, 0.12] },
    { pos: [0.11, 0.24, 0.05], rot: [-0.42, -0.2, -0.32], scale: [0.11, 0.18, 0.12], light: true },
    { pos: [0, 0.22, -0.08], rot: [-0.7, 0, 0], scale: [0.14, 0.19, 0.14], light: true },
    { pos: [-0.15, 0.13, 0.14], rot: [-0.95, 0.4, 0.45], scale: [0.095, 0.14, 0.1] },
    { pos: [0.15, 0.14, 0.14], rot: [-0.92, -0.4, -0.42], scale: [0.095, 0.14, 0.1] },
    { pos: [0, 0.11, 0.18], rot: [-1.15, 0, 0], scale: [0.11, 0.15, 0.1] },
    { pos: [-0.07, 0.02, 0.21], rot: [-1.45, 0.2, 0.1], scale: [0.08, 0.12, 0.08] },
    { pos: [0.07, 0.02, 0.21], rot: [-1.45, -0.2, -0.1], scale: [0.08, 0.12, 0.08] },
  ];
  const spikeGeo = new THREE.ConeGeometry(1, 1.5, 6);
  for (const sp of spikeDefs) {
    const spike = shadowify(new THREE.Mesh(spikeGeo, sp.light ? hairHighlightMat : hairMat));
    spike.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    spike.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
    spike.scale.set(sp.scale[0], sp.scale[1], sp.scale[2]);
    head.add(spike);
  }

  // --- ARTICULATED ARMS ---
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.285, 1.35, 0);
    body.add(pivot);

    // Shoulder cap
    const shoulder = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), hoodieMat));
    pivot.add(shoulder);

    // Upper sleeve
    const upper = shadowify(
      new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.29, 10), hoodieMat)
    );
    upper.position.y = -0.145;
    pivot.add(upper);

    // Forearm pivot at elbow
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.285, 0);
    pivot.add(forearm);

    const lower = shadowify(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.26, 10), hoodieMat)
    );
    lower.position.y = -0.13;
    forearm.add(lower);

    // Ribbed cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.055, 10), hoodieDarkMat);
    cuff.position.y = -0.26;
    forearm.add(cuff);

    // Fist hand
    const hand = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), skinMat));
    hand.position.y = -0.315;
    forearm.add(hand);

    return { pivot, forearm };
  };

  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);

  // --- ARTICULATED LEGS & GLOWING CYAN-HEEL SNEAKERS ---
  const buildLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.125, 0.81, 0);
    body.add(pivot);

    const thigh = shadowify(
      new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.37, 10), jeansMat)
    );
    thigh.position.y = -0.185;
    pivot.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.365, 0);
    pivot.add(shin);

    const calf = shadowify(
      new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.32, 10), jeansMat)
    );
    calf.position.y = -0.16;
    shin.add(calf);

    // Tapered cuff above sneaker
    const ankleCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.066, 0.055, 10),
      jeansDarkMat
    );
    ankleCuff.position.y = -0.31;
    shin.add(ankleCuff);

    // Athletic Sneaker facing -Z (away from camera)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.38, -0.05);
    shin.add(shoeGroup);

    // White chunky rubber sole
    const sole = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.055, 0.3), soleWhiteMat));
    sole.position.set(0, -0.035, 0);
    shoeGroup.add(sole);

    // Blue sneaker body
    const shoeUpper = shadowify(
      new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.1, 0.275), shoeBlueMat)
    );
    shoeUpper.position.set(0, 0.03, 0.005);
    shoeGroup.add(shoeUpper);

    // Sky-blue side & heel collar trim
    const heelCollar = new THREE.Mesh(
      new THREE.BoxGeometry(0.152, 0.055, 0.12),
      shoeSkyMat
    );
    heelCollar.position.set(0, 0.06, 0.09);
    shoeGroup.add(heelCollar);

    // Iconic glowing cyan air-cushion heel facing right at the camera!
    const heelGlow = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.038, 0.035), heelGlowMat);
    heelGlow.position.set(0, -0.025, 0.142);
    shoeGroup.add(heelGlow);

    return { pivot, shin };
  };

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);

  return {
    root,
    body,
    head,
    leftArm: leftArmRig.pivot,
    rightArm: rightArmRig.pivot,
    leftForearm: leftArmRig.forearm,
    rightForearm: rightArmRig.forearm,
    leftLeg: leftLegRig.pivot,
    rightLeg: rightLegRig.pivot,
    leftShin: leftLegRig.shin,
    rightShin: rightLegRig.shin,
    cape,
    scarf,
  };
}

export function createBarrierModel(stripeTex: THREE.CanvasTexture): BarrierRig {
  const group = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const plankMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.55 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Two A-frame steel legs resting flush at y = 0
  for (const sx of [-0.95, 0.95]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.72), legMat);
    foot.position.set(sx, 0.04, 0);
    foot.castShadow = true;
    group.add(foot);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.12), legMat);
    post.position.set(sx, 0.62, 0);
    post.castShadow = true;
    group.add(post);
  }

  // Striped horizontal plank
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.58, 0.18), plankMat);
  plank.position.set(0, 0.92, 0);
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);

  // Blinking warning beacons on top corners
  const beacons: THREE.Mesh[] = [];
  for (const sx of [-0.92, 0.92]) {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), beaconMat.clone());
    beacon.position.set(sx, 1.28, 0);
    group.add(beacon);
    beacons.push(beacon);
  }

  return { group, beacons };
}

export function createConesModel(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, emissive: 0x444444, emissiveIntensity: 0.15 });

  for (const ox of [-0.55, 0.55]) {
    const coneGroup = new THREE.Group();
    coneGroup.position.set(ox, 0, ox * 0.2);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), baseMat);
    base.position.y = 0.04;
    base.castShadow = true;
    coneGroup.add(base);

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.82, 14), orangeMat);
    body.position.y = 0.49;
    body.castShadow = true;
    coneGroup.add(body);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 0.16, 14), whiteMat);
    stripe.position.y = 0.54;
    coneGroup.add(stripe);

    group.add(coneGroup);
  }

  return group;
}

const CAR_COLORS = [
  { body: 0xef4444, roof: 0xfca5a5, taxi: false },
  { body: 0xfacc15, roof: 0xfef08a, taxi: true },
  { body: 0x0ea5e9, roof: 0xbae6fd, taxi: false },
  { body: 0x10b981, roof: 0xa7f3d0, taxi: false },
  { body: 0xf97316, roof: 0xfed7aa, taxi: false },
];

export function createCarModel(variant: number): CarRig {
  const pal = CAR_COLORS[variant % CAR_COLORS.length];
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: pal.body,
    roughness: 0.26,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.8,
  });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.4), bodyMat);
  chassis.position.set(0, 0.68, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.62, 2.35), bodyMat);
  cabin.position.set(0, 1.32, 0.15);
  cabin.castShadow = true;
  group.add(cabin);

  // Windows wrap (front/rear/sides)
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.08), glassMat);
  rearGlass.position.set(0, 1.32, 1.33);
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.08), glassMat);
  frontGlass.position.set(0, 1.32, -1.03);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.4, 1.9), glassMat);
  sideGlass.position.set(0, 1.32, 0.15);
  group.add(rearGlass, frontGlass, sideGlass);

  // Taxi roof sign
  if (pal.taxi) {
    const signBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.28), headMat);
    signBase.position.set(0, 1.72, 0.05);
    group.add(signBase);
  }

  // Front & rear bumpers
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 0.24), bumperMat);
  rearBumper.position.set(0, 0.42, 2.22);
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 0.24), bumperMat);
  frontBumper.position.set(0, 0.42, -2.22);
  group.add(rearBumper, frontBumper);

  // Bright red brake lights facing chase camera (+Z)
  for (const sx of [-0.72, 0.72]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), tailMat);
    tl.position.set(sx, 0.78, 2.21);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.08), headMat);
    hl.position.set(sx, 0.76, -2.21);
    group.add(tl, hl);
  }

  // Plate on rear bumper
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.18, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  plate.position.set(0, 0.62, 2.22);
  group.add(plate);

  // 4 chunky spinning wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [
    [-0.98, 1.32],
    [0.98, 1.32],
    [-0.98, -1.32],
    [0.98, -1.32],
  ] as Array<[number, number]>) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.36, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wGroup.add(tire, rim);
    group.add(wGroup);
    wheels.push(wGroup);
  }

  return { group, wheels };
}

const BUS_COLORS = [0x0284c7, 0x16a34a, 0xea580c, 0x2563eb];

export function createBusModel(variant: number): CarRig {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const mainColor = BUS_COLORS[variant % BUS_COLORS.length];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: mainColor,
    roughness: 0.32,
    metalness: 0.22,
    clearcoat: 0.6,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.8 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
  });

  // Tall boxy transit bus (must dodge left/right!)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.55, 7.2), bodyMat);
  hull.position.set(0, 1.72, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, 7.0), roofMat);
  roof.position.set(0, 3.05, 0);
  group.add(roof);

  // Roof AC pods
  for (const az of [-1.6, 1.4]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 1.35), roofMat);
    ac.position.set(0, 3.28, az);
    group.add(ac);
  }

  // Yellow wrap-around trim band
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 7.24), stripeMat);
  stripe.position.set(0, 1.18, 0);
  group.add(stripe);

  // Rear window + side panoramic windows
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.86, 0.08), glassMat);
  rearWin.position.set(0, 2.24, 3.61);
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.92, 6.2), glassMat);
  sideWin.position.set(0, 2.22, 0);
  group.add(rearWin, sideWin);

  // Tail lights facing player
  for (const sx of [-0.88, 0.88]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.08), tailMat);
    tl.position.set(sx, 0.86, 3.61);
    group.add(tl);
  }

  // 4 larger bus wheels
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.3, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12);
  rimGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [
    [-1.12, 2.1],
    [1.12, 2.1],
    [-1.12, -2.1],
    [1.12, -2.1],
  ] as Array<[number, number]>) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.46, wz);
    wGroup.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
    group.add(wGroup);
    wheels.push(wGroup);
  }

  return { group, wheels };
}

export function createOverheadModel(signTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 });

  // Vertical side gantry poles resting flush on the street
  for (const sx of [-1.24, 1.24]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.34), steelMat);
    base.position.set(sx, 0.07, 0);
    group.add(base);

    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.25, 0.14), steelMat);
    pole.position.set(sx, 1.625, 0);
    pole.castShadow = true;
    group.add(pole);
  }

  // Suspended yellow chevron hazard board — bottom edge at y = 1.26m so sliding clears cleanly!
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.18, 0.24), signMat);
  board.position.set(0, 1.85, 0);
  board.castShadow = true;
  group.add(board);

  // Top crossbar cap
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 0.28), steelMat);
  bar.position.set(0, 2.5, 0);
  group.add(bar);

  return group;
}

export function createCoinMesh(
  outerGeo: THREE.BufferGeometry,
  innerGeo: THREE.BufferGeometry,
  goldMat: THREE.Material,
  shineMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(outerGeo, goldMat);
  const inner = new THREE.Mesh(innerGeo, shineMat);
  g.add(outer, inner);
  return g;
}

export function createTreeModel(variant: number): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const greens = [0x22c55e, 0x16a34a, 0x4ade80];
  const leafMat = new THREE.MeshStandardMaterial({
    color: greens[variant % 2],
    roughness: 0.82,
  });
  const topLeafMat = new THREE.MeshStandardMaterial({
    color: greens[2],
    roughness: 0.78,
  });

  const planter = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.18, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 })
  );
  planter.position.y = 0.09;
  group.add(planter);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.1, 8), trunkMat);
  trunk.position.y = 1.15;
  trunk.castShadow = true;
  group.add(trunk);

  const mainCrown = new THREE.Mesh(new THREE.SphereGeometry(1.12, 12, 10), leafMat);
  mainCrown.position.y = 2.65;
  mainCrown.castShadow = true;
  group.add(mainCrown);

  const topPuff = new THREE.Mesh(new THREE.SphereGeometry(0.76, 10, 8), topLeafMat);
  topPuff.position.set(0.32, 3.35, -0.18);
  group.add(topPuff);

  const sidePuff = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), leafMat);
  sidePuff.position.set(-0.48, 2.95, 0.26);
  group.add(sidePuff);

  return group;
}

export function createLampModel(side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.35,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 10), poleMat);
  base.position.y = 0.225;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 5.2, 8), poleMat);
  pole.position.y = 2.8;
  pole.castShadow = true;
  group.add(pole);

  // Arm extending inward over the street edge
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.09, 0.09), poleMat);
  arm.position.set(-side * 0.62, 5.32, 0);
  group.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.26), poleMat);
  head.position.set(-side * 1.18, 5.26, 0);
  group.add(head);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
  bulb.scale.set(1.2, 0.65, 0.9);
  bulb.position.set(-side * 1.18, 5.16, 0);
  group.add(bulb);

  return group;
}
