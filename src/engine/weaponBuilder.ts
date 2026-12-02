import * as THREE from 'three';
import {
  OperatorSpec,
  SidearmId,
  WeaponAttachments,
  WeaponId,
} from '../types/game';
import { WEAPONS } from '../data/gameData';
import {
  getGunmetalBumpTexture,
  getKevlarTexture,
  getRealisticFaceTexture,
  getTacticalCamoTexture,
} from './proceduralTextures';

export interface BuiltWeapon {
  group: THREE.Group;
  muzzlePoint: THREE.Vector3;
  opticEyeOffset: THREE.Vector3;
  laserPoint: THREE.Vector3;
  flashlightPoint: THREE.Vector3;
  muzzleFlashMesh: THREE.Mesh;
  reticleMesh: THREE.Mesh | null;
}

export function buildWeaponModel(
  weaponId: WeaponId | SidearmId,
  attachments: WeaponAttachments,
  isFirstPerson = false
): BuiltWeapon {
  const spec = WEAPONS[weaponId];
  const group = new THREE.Group();
  const bump = getGunmetalBumpTexture(4);

  const matReceiver = new THREE.MeshPhysicalMaterial({
    color: spec.receiverColor,
    metalness: 0.82,
    roughness: 0.34,
    anisotropy: 0.65,
    bumpMap: bump,
    bumpScale: 0.002,
  });

  const matPolymer = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    metalness: 0.08,
    roughness: 0.78,
    bumpMap: bump,
    bumpScale: 0.004,
  });

  const matBarrel = new THREE.MeshPhysicalMaterial({
    color: 0x16181c,
    metalness: 0.92,
    roughness: 0.22,
    anisotropy: 0.8,
  });

  const matBrassAccent = new THREE.MeshStandardMaterial({
    color: 0xc8a454,
    metalness: 0.88,
    roughness: 0.25,
  });

  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x99d5ff,
    metalness: 0.1,
    roughness: 0.05,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    clearcoat: 1.0,
  });

  let muzzleZ = -0.44;
  let opticY = 0.072;
  let opticZ = -0.02;

  if (weaponId === 'g19') {
    // --- TACTICAL PISTOL G19 ---
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.19), matPolymer);
    frame.position.set(0, 0.0, -0.04);
    group.add(frame);

    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.028, 0.205), matReceiver);
    slide.position.set(0, 0.026, -0.045);
    group.add(slide);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 12), matBarrel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.026, -0.16);
    group.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.105, 0.046), matPolymer);
    grip.position.set(0, -0.055, 0.032);
    grip.rotation.x = 0.22;
    group.add(grip);

    const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.045), matPolymer);
    triggerGuard.position.set(0, -0.024, -0.018);
    group.add(triggerGuard);

    // Glow tritium iron sights
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.012), matBarrel);
    rearSight.position.set(0, 0.044, 0.045);
    group.add(rearSight);

    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.011, 0.01), matBarrel);
    frontSight.position.set(0, 0.044, -0.135);
    group.add(frontSight);

    const dotMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 });
    const frontDot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 8), dotMat);
    frontDot.position.set(0, 0.047, -0.13);
    group.add(frontDot);

    muzzleZ = -0.18;
    opticY = 0.048;
    opticZ = 0.02;

    if (attachments.muzzle === 'suppressor') {
      const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 16), matBarrel);
      sup.rotation.x = Math.PI / 2;
      sup.position.set(0, 0.026, -0.24);
      group.add(sup);
      muzzleZ = -0.31;
    }

    if (attachments.underbarrel === 'flashlight' || attachments.underbarrel === 'peq15') {
      const lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.055), matBarrel);
      lightBox.position.set(0, -0.02, -0.11);
      group.add(lightBox);
    }
  } else {
    // --- PRIMARY RIFLES / SMG / SHOTGUN ---
    const isSmg = weaponId === 'mp5';
    const isShotgun = weaponId === 'm870';
    const bodyLen = isSmg ? 0.24 : isShotgun ? 0.34 : 0.27;
    const barrelLen = isSmg ? 0.22 : isShotgun ? 0.44 : weaponId === 'hk416' ? 0.36 : 0.29;

    // Upper & Lower Receiver
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, bodyLen), matReceiver);
    upper.position.set(0, 0.026, 0);
    group.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, bodyLen * 0.85), matPolymer);
    lower.position.set(0, -0.012, 0.01);
    group.add(lower);

    // Top Picatinny Rail
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, bodyLen + (isSmg ? 0.12 : 0.24)), matBarrel);
    topRail.position.set(0, 0.056, isSmg ? -0.05 : -0.11);
    group.add(topRail);

    // Pistol Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.105, 0.044), matPolymer);
    grip.position.set(0, -0.072, 0.075);
    grip.rotation.x = 0.28;
    group.add(grip);

    // Buffer tube + Tactical Buttstock
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.19, 12), matBarrel);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.018, 0.21);
    group.add(bufferTube);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.115, 0.14), matPolymer);
    stock.position.set(0, -0.008, 0.275);
    group.add(stock);

    // Handguard / Shroud
    const hgLen = isSmg ? 0.17 : isShotgun ? 0.24 : 0.23;
    const handguard = new THREE.Mesh(
      isSmg ? new THREE.CylinderGeometry(0.026, 0.026, hgLen, 12) : new THREE.BoxGeometry(0.048, 0.054, hgLen),
      isShotgun ? matPolymer : matReceiver
    );
    if (isSmg) handguard.rotation.x = Math.PI / 2;
    handguard.position.set(0, 0.022, -bodyLen / 2 - hgLen / 2 + 0.02);
    group.add(handguard);

    // Barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(isShotgun ? 0.014 : 0.0105, isShotgun ? 0.014 : 0.0105, barrelLen, 14),
      matBarrel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, -bodyLen / 2 - barrelLen / 2 + 0.03);
    group.add(barrel);

    // Shotgun under-tube
    if (isShotgun) {
      const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, barrelLen * 0.88, 12), matBarrel);
      magTube.rotation.x = Math.PI / 2;
      magTube.position.set(0, -0.004, -bodyLen / 2 - barrelLen * 0.44 + 0.03);
      group.add(magTube);
    }

    // Charging handle / Ejection port accent
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.055), matBrassAccent);
    bolt.position.set(0.023, 0.028, -0.02);
    group.add(bolt);

    muzzleZ = -bodyLen / 2 - barrelLen + 0.02;
    opticY = 0.068;
    opticZ = -0.03;

    // --- MAGAZINE ---
    if (!isShotgun) {
      const isExt = attachments.magazine === 'extended';
      const magHeight = isExt ? 0.19 : 0.13;
      const magWidth = isSmg ? 0.024 : 0.03;
      const magDepth = isSmg ? 0.034 : 0.058;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(magWidth, magHeight, magDepth), matPolymer);
      mag.position.set(0, -0.075 - (isExt ? 0.028 : 0), -0.055);
      mag.rotation.x = isSmg ? -0.18 : -0.1;
      group.add(mag);
    }

    // --- MUZZLE ATTACHMENT ---
    if (attachments.muzzle === 'suppressor') {
      const supLen = isSmg ? 0.17 : 0.16;
      const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, supLen, 16), matBarrel);
      sup.rotation.x = Math.PI / 2;
      sup.position.set(0, 0.024, muzzleZ - supLen / 2 + 0.02);
      group.add(sup);
      muzzleZ -= supLen - 0.02;
    } else if (attachments.muzzle === 'compensator') {
      const comp = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.065), matBarrel);
      comp.position.set(0, 0.024, muzzleZ - 0.025);
      group.add(comp);
      muzzleZ -= 0.055;
    } else {
      const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.045, 10), matBarrel);
      flashHider.rotation.x = Math.PI / 2;
      flashHider.position.set(0, 0.024, muzzleZ - 0.015);
      group.add(flashHider);
      muzzleZ -= 0.035;
    }

    // --- UNDERBARREL / RAIL ATTACHMENT ---
    const railZ = -bodyLen / 2 - hgLen * 0.55;
    if (attachments.underbarrel === 'grip') {
      const vfg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.095, 12), matPolymer);
      vfg.position.set(0, -0.048, railZ);
      group.add(vfg);
    }
    if (attachments.underbarrel === 'laser' || attachments.underbarrel === 'peq15') {
      const peq = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.026, 0.075), matPolymer);
      peq.position.set(0.036, 0.036, railZ - 0.02);
      group.add(peq);
      const emitter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.01, 10),
        new THREE.MeshBasicMaterial({ color: 0xff2222 })
      );
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(0.042, 0.036, railZ - 0.06);
      group.add(emitter);
    }
    if (attachments.underbarrel === 'flashlight' || attachments.underbarrel === 'peq15') {
      const flashBody = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.11, 12), matBarrel);
      flashBody.rotation.x = Math.PI / 2;
      flashBody.position.set(-0.036, 0.022, railZ - 0.02);
      group.add(flashBody);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.013, 12),
        new THREE.MeshBasicMaterial({ color: 0xeaf6ff })
      );
      lens.rotation.y = Math.PI;
      lens.position.set(-0.036, 0.022, railZ - 0.076);
      group.add(lens);
    }
  }

  // --- OPTICS ---
  let reticleMesh: THREE.Mesh | null = null;
  let eyeAlignY = opticY + 0.028;

  if (weaponId !== 'g19') {
    if (attachments.optic === 'iron') {
      const rearPost = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.024), matBarrel);
      rearPost.position.set(0, opticY + 0.008, 0.085);
      group.add(rearPost);
      const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.018), matBarrel);
      frontPost.position.set(0, opticY + 0.008, -0.25);
      group.add(frontPost);
      eyeAlignY = opticY + 0.014;
    } else if (attachments.optic === 'holo') {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.042, 0.072), matBarrel);
      hood.position.set(0, opticY + 0.018, opticZ);
      // Hollow look via side pillars & top arch
      hood.visible = false;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.076), matBarrel);
      base.position.set(0, opticY, opticZ);
      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.068), matBarrel);
      leftWall.position.set(-0.018, opticY + 0.022, opticZ);
      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.068), matBarrel);
      rightWall.position.set(0.018, opticY + 0.022, opticZ);
      const topArch = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.068), matBarrel);
      topArch.position.set(0, opticY + 0.04, opticZ);
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.028), matGlass);
      glassPane.position.set(0, opticY + 0.022, opticZ);
      group.add(base, leftWall, rightWall, topArch, glassPane);

      // Holographic ring + center dot reticle
      const retGroup = new THREE.Mesh(
        new THREE.RingGeometry(0.0055, 0.007, 24),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide })
      );
      retGroup.position.set(0, opticY + 0.022, opticZ - 0.005);
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.0014, 12),
        new THREE.MeshBasicMaterial({ color: 0xff5a4f })
      );
      retGroup.add(dot);
      group.add(retGroup);
      reticleMesh = retGroup;
      eyeAlignY = opticY + 0.022;
    } else if (attachments.optic === 'reddot') {
      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.042), matBarrel);
      riser.position.set(0, opticY + 0.004, opticZ);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.062, 16, 1, true), matBarrel);
      tube.rotation.x = Math.PI / 2;
      tube.material = matBarrel.clone();
      tube.material.side = THREE.DoubleSide;
      tube.position.set(0, opticY + 0.026, opticZ);
      const glassPane = new THREE.Mesh(new THREE.CircleGeometry(0.016, 16), matGlass);
      glassPane.position.set(0, opticY + 0.026, opticZ);
      group.add(riser, tube, glassPane);

      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.0018, 12),
        new THREE.MeshBasicMaterial({ color: 0xff2222, side: THREE.DoubleSide })
      );
      dot.position.set(0, opticY + 0.026, opticZ);
      group.add(dot);
      reticleMesh = dot;
      eyeAlignY = opticY + 0.026;
    } else if (attachments.optic === 'acog') {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.07), matBarrel);
      mount.position.set(0, opticY + 0.004, opticZ);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.017, 0.135, 16, 1, true), matReceiver);
      body.rotation.x = Math.PI / 2;
      body.material = matReceiver.clone();
      body.material.side = THREE.DoubleSide;
      body.position.set(0, opticY + 0.027, opticZ - 0.01);
      const fiber = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.06, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3b1f })
      );
      fiber.rotation.x = Math.PI / 2;
      fiber.position.set(0, opticY + 0.048, opticZ - 0.01);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 16), matGlass);
      lens.position.set(0, opticY + 0.027, opticZ - 0.04);
      group.add(mount, body, fiber, lens);

      // Illuminated chevron reticle
      const ret = new THREE.Mesh(
        new THREE.RingGeometry(0.004, 0.0052, 3),
        new THREE.MeshBasicMaterial({ color: 0xff4020, side: THREE.DoubleSide })
      );
      ret.position.set(0, opticY + 0.027, opticZ - 0.02);
      group.add(ret);
      reticleMesh = ret;
      eyeAlignY = opticY + 0.027;
    }
  }

  // --- MUZZLE FLASH STAR ---
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashGeo = new THREE.PlaneGeometry(0.18, 0.18);
  const muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
  const crossPlane = new THREE.Mesh(flashGeo, flashMat);
  crossPlane.rotation.z = Math.PI / 2;
  muzzleFlashMesh.add(crossPlane);
  muzzleFlashMesh.position.set(0, 0.024, muzzleZ - 0.05);
  muzzleFlashMesh.visible = false;
  group.add(muzzleFlashMesh);

  if (isFirstPerson) {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  } else {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
      }
    });
  }

  return {
    group,
    muzzlePoint: new THREE.Vector3(0, 0.024, muzzleZ),
    opticEyeOffset: new THREE.Vector3(0, eyeAlignY, opticZ),
    laserPoint: new THREE.Vector3(0.042, 0.036, muzzleZ * 0.6),
    flashlightPoint: new THREE.Vector3(-0.036, 0.022, muzzleZ * 0.6),
    muzzleFlashMesh,
    reticleMesh,
  };
}

function createTorsoPlateShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-0.14, -0.19);
  s.lineTo(0.14, -0.19);
  s.lineTo(0.17, 0.11);
  s.lineTo(0.1, 0.2);
  s.lineTo(-0.1, 0.2);
  s.lineTo(-0.17, 0.11);
  s.closePath();
  return s;
}

export function buildOperatorShowcaseModel(
  operator: OperatorSpec,
  weaponId: WeaponId,
  attachments: WeaponAttachments
): THREE.Group {
  const root = new THREE.Group();
  const vestHex = '#' + operator.vestColor.toString(16).padStart(6, '0');
  const uniformHex = '#' + operator.uniformColor.toString(16).padStart(6, '0');
  const isCamo = operator.id === 'komando';

  const kevlarTex = getKevlarTexture(vestHex, 4);
  const fabricTex = getTacticalCamoTexture(uniformHex, isCamo, 4);
  const faceTex = getRealisticFaceTexture(0, true, 4);

  const matUniform = new THREE.MeshStandardMaterial({
    map: fabricTex.map,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.86,
    metalness: 0.04,
  });
  const matVest = new THREE.MeshStandardMaterial({
    map: kevlarTex,
    roughness: 0.74,
    metalness: 0.12,
  });
  const matHelmet = new THREE.MeshPhysicalMaterial({
    color: operator.helmetColor,
    roughness: 0.45,
    metalness: 0.2,
    clearcoat: 0.18,
  });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x131519, roughness: 0.58, metalness: 0.14 });
  const matGlove = new THREE.MeshStandardMaterial({ color: operator.gloveColor, roughness: 0.75 });
  const matFace = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 });
  const matVisor = new THREE.MeshPhysicalMaterial({
    color: 0x101c28,
    roughness: 0.08,
    metalness: 0.88,
    clearcoat: 1.0,
  });
  const matNvgLens = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // Sculpted Tactical Boots & Anatomical Legs (grounded at y = 0)
  [-0.125, 0.125].forEach((x) => {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.035, 0.255), matBoot);
    sole.position.set(x, 0.018, 0.035);
    root.add(sole);

    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.17, 12), matBoot);
    bootUpper.position.set(x, 0.11, 0.0);
    bootUpper.castShadow = true;
    root.add(bootUpper);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), matBoot);
    toeCap.scale.set(1, 0.72, 1.35);
    toeCap.position.set(x, 0.055, 0.09);
    root.add(toeCap);

    // Calf + Knee Pad + Thigh
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.06, 0.34, 12), matUniform);
    calf.position.set(x, 0.35, 0);
    calf.castShadow = true;
    root.add(calf);

    const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), matUniform);
    kneeJoint.position.set(x, 0.52, 0);
    root.add(kneeJoint);

    const kneePad = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.11, 10, 1, false, -0.9, 1.8), matBoot);
    kneePad.position.set(x, 0.52, 0.018);
    root.add(kneePad);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.078, 0.4, 12), matUniform);
    thigh.position.set(x, 0.72, 0);
    thigh.castShadow = true;
    root.add(thigh);
  });

  // Drop-leg Pistol Holster on right thigh
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.11), matBoot);
  holster.position.set(-0.22, 0.72, 0.02);
  root.add(holster);

  // Pelvis & Tactical Duty Belt + Pouches
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.16, 14), matUniform);
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.set(0, 0.91, 0);
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.065, 0.26), matBoot);
  belt.position.set(0, 0.96, 0);
  root.add(belt);

  const medPouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.08), matVest);
  medPouch.position.set(0, 0.96, -0.15);
  root.add(medPouch);

  // Anatomical Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.175, 0.48, 14), matUniform);
  torso.scale.set(1.12, 1, 0.68);
  torso.position.set(0, 1.2, 0);
  torso.castShadow = true;
  root.add(torso);

  // Bevelled SAPI Ballistic Plate Carrier (front & back)
  const plateGeo = new THREE.ExtrudeGeometry(createTorsoPlateShape(), {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  const frontPlate = new THREE.Mesh(plateGeo, matVest);
  frontPlate.position.set(0, 1.21, 0.11);
  frontPlate.castShadow = true;
  root.add(frontPlate);

  const backPlate = new THREE.Mesh(plateGeo, matVest);
  backPlate.position.set(0, 1.21, -0.16);
  backPlate.castShadow = true;
  root.add(backPlate);

  // Side Cummerbund + Triple Rifle Mag Pouches
  const cummerbund = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.25), matVest);
  cummerbund.position.set(0, 1.13, 0);
  root.add(cummerbund);

  [-0.09, 0, 0.09].forEach((px) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.13, 0.048), matVest);
    pouch.position.set(px, 1.11, 0.18);
    root.add(pouch);
  });

  // Tactical Radio + Whip Antenna on left shoulder
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.035), matBoot);
  radio.position.set(0.15, 1.32, 0.13);
  root.add(radio);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.22, 6), matBoot);
  antenna.position.set(0.16, 1.46, 0.12);
  root.add(antenna);

  // Neck + Anatomical Head with Realistic Balaclava Face Texture
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.11, 12), matBoot);
  neck.position.set(0, 1.47, 0);
  root.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 16), matFace);
  head.scale.set(0.92, 1.06, 0.98);
  head.rotation.y = -Math.PI / 2; // Align texture face center (+U=0.5) to +Z
  head.position.set(0, 1.58, 0);
  head.castShadow = true;
  root.add(head);

  // Ballistic Goggles
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.048, 0.052), matVisor);
  goggles.position.set(0, 1.595, 0.1);
  root.add(goggles);

  // FAST Helmet + ARC Side Rails + ComTac Ear Cups + Dual-Tube NVG
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHelmet
  );
  helmet.scale.set(0.95, 1.0, 1.06);
  helmet.position.set(0, 1.585, -0.006);
  helmet.castShadow = true;
  root.add(helmet);

  [-0.128, 0.128].forEach((ex) => {
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 12), matBoot);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(ex, 1.565, -0.005);
    root.add(earCup);
  });

  // Dual-Tube NVG Shroud & Tubes (flipped up at ready angle)
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.045), matBoot);
  nvgMount.position.set(0, 1.65, 0.135);
  root.add(nvgMount);

  [-0.034, 0.034].forEach((nx) => {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.095, 10), matBoot);
    tube.rotation.x = Math.PI / 3;
    tube.position.set(nx, 1.70, 0.16);
    root.add(tube);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), matNvgLens);
    lens.position.set(nx, 1.725, 0.2);
    root.add(lens);
  });

  // Articulated Arms + Gloved Hands holding customized weapon
  [-0.24, 0.24].forEach((sx) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), matUniform);
    shoulder.position.set(sx, 1.38, 0);
    root.add(shoulder);
  });

  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.045, 0.44, 10), matUniform);
  rightArm.position.set(-0.22, 1.24, 0.14);
  rightArm.rotation.x = -1.05;
  rightArm.rotation.z = 0.22;
  root.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.045, 0.46, 10), matUniform);
  leftArm.position.set(0.18, 1.22, 0.22);
  leftArm.rotation.x = -1.18;
  leftArm.rotation.z = -0.35;
  root.add(leftArm);

  const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), matGlove);
  rGlove.position.set(-0.14, 1.15, 0.31);
  const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), matGlove);
  lGlove.position.set(0.06, 1.18, 0.39);
  root.add(rGlove, lGlove);

  // Customized Weapon held across chest
  const built = buildWeaponModel(weaponId, attachments, false);
  built.group.position.set(-0.04, 1.22, 0.34);
  built.group.rotation.set(0.15, 0.45, -0.1);
  root.add(built.group);

  return root;
}

export interface CharacterActorRig {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  weaponGroup: THREE.Group | null;
  muzzleWorldOffset: THREE.Vector3;
}

export function buildCharacterActor(isSuspect: boolean, variant: number): CharacterActorRig {
  const group = new THREE.Group();

  const jacketHexes = isSuspect
    ? ['#282c32', '#3d2d26', '#212b22', '#33343a']
    : ['#3c5a78', '#756450', '#4d5e4b', '#5e4047'];
  const pantsHexes = isSuspect ? ['#181a1f', '#25221f'] : ['#2b3440', '#393631'];

  const fabricTop = getTacticalCamoTexture(
    jacketHexes[variant % jacketHexes.length],
    isSuspect && variant % 3 === 1,
    4
  );
  const fabricPants = getTacticalCamoTexture(pantsHexes[variant % pantsHexes.length], false, 4);
  const hasMask = isSuspect && variant % 2 === 0;
  const faceTex = getRealisticFaceTexture(variant, hasMask, 4);
  const vestTex = getKevlarTexture('#181b20', 4);

  const matTop = new THREE.MeshStandardMaterial({
    map: fabricTop.map,
    bumpMap: fabricTop.bumpMap,
    bumpScale: 0.008,
    roughness: 0.85,
    metalness: 0.04,
  });
  const matPants = new THREE.MeshStandardMaterial({
    map: fabricPants.map,
    bumpMap: fabricPants.bumpMap,
    bumpScale: 0.007,
    roughness: 0.88,
  });
  const matFace = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 });
  const matGear = new THREE.MeshStandardMaterial({ map: vestTex, roughness: 0.72, metalness: 0.16 });
  const matSteel = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.35, metalness: 0.8 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.65 });

  // Sculpted Legs with Boots (pivot at hip y = 0.84 for walk stride animation)
  const makeLeg = (x: number) => {
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.064, 0.72, 10), matPants);
    legMesh.geometry.translate(0, -0.36, 0);
    legMesh.position.set(x, 0.84, 0);
    legMesh.castShadow = true;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.14, 0.22), matGear);
    boot.position.set(0, -0.76, 0.03);
    legMesh.add(boot);

    if (isSuspect) {
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.04), matGear);
      knee.position.set(0, -0.36, 0.072);
      legMesh.add(knee);
    }
    group.add(legMesh);
    return legMesh;
  };

  const leftLeg = makeLeg(-0.115);
  const rightLeg = makeLeg(0.115);

  // Pelvis & Belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.24), matGear);
  belt.position.set(0, 0.87, 0);
  group.add(belt);

  // Anatomical Torso (serves as main torso hitbox)
  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.54, 12), matTop);
  torsoMesh.scale.set(1.12, 1, 0.68);
  torsoMesh.position.set(0, 1.13, 0);
  torsoMesh.castShadow = true;
  group.add(torsoMesh);

  if (isSuspect) {
    // Tactical Plate Carrier / Chest Rig + Mag Pouches
    const rig = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.34, 0.26), matGear);
    rig.position.set(0, 1.15, 0);
    group.add(rig);
    [-0.085, 0, 0.085].forEach((px) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 0.04), matGear);
      pouch.position.set(px, 1.09, 0.14);
      group.add(pouch);
    });
  } else {
    // Civilian Collar Detail
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 10), matTop);
    collar.position.set(0, 1.4, 0);
    group.add(collar);
  }

  // Neck + Anatomical Head with Realistic Eyes/Face/Mask Texture (headshot hitbox)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), matFace);
  neck.position.set(0, 1.44, 0);
  group.add(neck);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.124, 16, 14), matFace);
  headMesh.scale.set(0.92, 1.08, 0.98);
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.position.set(0, 1.56, 0);
  headMesh.castShadow = true;
  group.add(headMesh);

  if (isSuspect && variant % 3 === 2) {
    // Tactical Cap / Helmet on some suspects
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.134, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matGear
    );
    cap.position.set(0, 1.57, 0);
    group.add(cap);
  }

  // Articulated Arms with Shoulders & Hands (pivot at shoulder y=1.36)
  const makeArm = (x: number) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 8), matTop);
    shoulder.position.set(x, 1.36, 0);
    group.add(shoulder);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.44, 10), matTop);
    arm.geometry.translate(0, -0.21, 0);
    arm.position.set(x, 1.36, 0);
    arm.castShadow = true;

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 8),
      isSuspect ? matGear : matFace
    );
    hand.position.set(0, -0.44, 0);
    arm.add(hand);

    group.add(arm);
    return arm;
  };

  const leftArm = makeArm(-0.25);
  const rightArm = makeArm(0.25);

  let weaponGroup: THREE.Group | null = null;
  if (isSuspect) {
    // Detailed Suspect Assault Rifle (AK/Carbine silhouette)
    const gun = new THREE.Group();
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.07, 0.3), matSteel);
    rec.position.set(0, 0, 0.14);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, 0.18), matWood);
    stock.position.set(0, -0.015, -0.08);
    const hg = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.054, 0.2), matWood);
    hg.position.set(0, 0.005, 0.36);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.28, 8), matSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, 0.56);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.054), matSteel);
    mag.position.set(0, -0.1, 0.22);
    mag.rotation.x = 0.28;
    gun.add(rec, stock, hg, barrel, mag);
    gun.position.set(0.11, 1.18, 0.22);
    group.add(gun);
    weaponGroup = gun;

    rightArm.rotation.x = -1.25;
    leftArm.rotation.x = -1.15;
    leftArm.rotation.z = 0.35;
  }

  return {
    group,
    headMesh,
    torsoMesh,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponGroup,
    muzzleWorldOffset: new THREE.Vector3(0.11, 1.22, 0.72),
  };
}
