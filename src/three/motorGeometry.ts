import * as THREE from 'three';

/**
 * Creates a cylindrical yoke shell with open front/rear ends, extruded along Z.
 */
export function createYokeShellGeometry(
  innerR = 1.98,
  outerR = 2.22,
  length = 2.75,
  arcStart = 0,
  arcLength = Math.PI * 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const segments = 64;

  // Outer arc
  for (let i = 0; i <= segments; i++) {
    const a = arcStart + (i / segments) * arcLength;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  // Inner arc (reverse)
  for (let i = segments; i >= 0; i--) {
    const a = arcStart + (i / segments) * arcLength;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 48,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a curved pole core + pole shoe extruded along Z.
 * Built for the left (-X) side; mirror or rotate PI around Y/Z for right (+X).
 */
export function createPoleGeometry(
  yokeInnerR = 1.98,
  airGapR = 1.12,
  length = 1.85
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const halfNeckY = 0.36;
  const shoeStartX = -1.36;
  const shoeTipAngle = 0.78; // ~45 deg half-span around armature

  // Start at top-outer corner meeting yoke
  const outerYokeX = -Math.sqrt(Math.max(0.1, yokeInnerR * yokeInnerR - halfNeckY * halfNeckY));
  shape.moveTo(outerYokeX, halfNeckY);

  // Along top of pole core toward shoe
  shape.lineTo(shoeStartX, halfNeckY);

  // Flare out to top shoe tip
  const topTipX = -Math.cos(shoeTipAngle) * (airGapR + 0.14);
  const topTipY = Math.sin(shoeTipAngle) * (airGapR + 0.14);
  shape.lineTo(topTipX, topTipY);

  const innerTopTipX = -Math.cos(shoeTipAngle) * airGapR;
  const innerTopTipY = Math.sin(shoeTipAngle) * airGapR;
  shape.lineTo(innerTopTipX, innerTopTipY);

  // Concave inner arc hugging armature
  const arcSteps = 24;
  for (let i = 0; i <= arcSteps; i++) {
    const a = shoeTipAngle - (i / arcSteps) * (shoeTipAngle * 2);
    const x = -Math.cos(a) * airGapR;
    const y = Math.sin(a) * airGapR;
    shape.lineTo(x, y);
  }

  // Bottom shoe tip outward
  const botTipX = -Math.cos(-shoeTipAngle) * (airGapR + 0.14);
  const botTipY = Math.sin(-shoeTipAngle) * (airGapR + 0.14);
  shape.lineTo(botTipX, botTipY);

  // Back to bottom neck
  shape.lineTo(shoeStartX, -halfNeckY);
  shape.lineTo(outerYokeX, -halfNeckY);

  // Outer arc following yoke inner wall
  const neckAngle = Math.asin(halfNeckY / yokeInnerR);
  for (let i = 0; i <= 12; i++) {
    const a = -neckAngle + (i / 12) * (neckAngle * 2);
    const x = -Math.cos(a) * yokeInnerR;
    const y = Math.sin(a) * yokeInnerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a slotted laminated armature core with `slotCount` peripheral U-slots.
 */
export function createSlottedArmatureCoreGeometry(
  outerR = 0.96,
  shaftR = 0.22,
  slotCount = 12,
  slotDepth = 0.22,
  slotWidthAngle = 0.19,
  length = 1.66
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / slotCount;
  const innerSlotR = outerR - slotDepth;

  for (let i = 0; i < slotCount; i++) {
    const centerA = i * step;
    const toothStart = centerA + slotWidthAngle * 0.5;
    const nextSlotStart = (i + 1) * step - slotWidthAngle * 0.5;

    // Slot bottom left -> tooth outer start
    const s1x = Math.cos(toothStart) * innerSlotR;
    const s1y = Math.sin(toothStart) * innerSlotR;
    if (i === 0) shape.moveTo(s1x, s1y);
    else shape.lineTo(s1x, s1y);

    // Tooth outer arc
    const toothArcSteps = 4;
    for (let t = 0; t <= toothArcSteps; t++) {
      const a = toothStart + (t / toothArcSteps) * (nextSlotStart - toothStart);
      shape.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
    }

    // Into next slot
    const s2x = Math.cos(nextSlotStart) * innerSlotR;
    const s2y = Math.sin(nextSlotStart) * innerSlotR;
    shape.lineTo(s2x, s2y);

    // Slot floor arc
    const slotMidA = (i + 1) * step;
    const slotEndA = slotMidA + slotWidthAngle * 0.5;
    shape.lineTo(Math.cos(slotMidA) * (innerSlotR - 0.015), Math.sin(slotMidA) * (innerSlotR - 0.015));
    shape.lineTo(Math.cos(slotEndA) * innerSlotR, Math.sin(slotEndA) * innerSlotR);
  }
  shape.closePath();

  // Central shaft bore hole
  const bore = new THREE.Path();
  bore.absarc(0, 0, shaftR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates one copper commutator arc segment.
 */
export function createCommutatorSegmentGeometry(
  innerR = 0.34,
  outerR = 0.48,
  length = 0.48,
  arcAngle = (Math.PI * 2) / 12 - 0.045
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const half = arcAngle / 2;
  const steps = 8;

  for (let i = 0; i <= steps; i++) {
    const a = -half + (i / steps) * arcAngle;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = -half + (i / steps) * arcAngle;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -length / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded copper armature coil loop seated in opposite slots (slotA and slotB).
 */
export function createArmatureCoilCurve(
  slotAngleA: number,
  slotAngleB: number,
  slotRadius = 0.84,
  halfCoreLen = 0.85,
  endLoopRadiusOffset = 0.14
): THREE.CatmullRomCurve3 {
  const ax = Math.cos(slotAngleA) * slotRadius;
  const ay = Math.sin(slotAngleA) * slotRadius;
  const bx = Math.cos(slotAngleB) * slotRadius;
  const by = Math.sin(slotAngleB) * slotRadius;

  // Midpoint directions for front/rear end-turn overhangs so coils clear the shaft
  const midAngle = Math.atan2(ay + by, ax + bx);
  // If opposite slots (ay+by ≈ 0), pick perpendicular offset
  const isOpposite = Math.hypot(ax + bx, ay + by) < 0.05;
  const overhangAngle = isOpposite ? slotAngleA + Math.PI / 2 : midAngle;
  const midR = slotRadius * 0.62 + endLoopRadiusOffset;
  const mx = Math.cos(overhangAngle) * midR;
  const my = Math.sin(overhangAngle) * midR;

  const frontZ = halfCoreLen + 0.16;
  const rearZ = -halfCoreLen - 0.16;

  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(ax, ay, -halfCoreLen + 0.05),
      new THREE.Vector3(ax, ay, halfCoreLen - 0.05),
      new THREE.Vector3(ax * 0.9, ay * 0.9, frontZ),
      new THREE.Vector3(mx, my, frontZ + 0.12),
      new THREE.Vector3(bx * 0.9, by * 0.9, frontZ),
      new THREE.Vector3(bx, by, halfCoreLen - 0.05),
      new THREE.Vector3(bx, by, -halfCoreLen + 0.05),
      new THREE.Vector3(bx * 0.9, by * 0.9, rearZ),
      new THREE.Vector3(-mx * 0.9, -my * 0.9, rearZ - 0.12),
      new THREE.Vector3(ax * 0.9, ay * 0.9, rearZ),
    ],
    true,
    'catmullrom',
    0.35
  );
}

/**
 * Creates a rounded rectangular helical winding path wrapped around a pole core.
 */
export function createFieldCoilCurve(
  xInner: number,
  xOuter: number,
  halfY: number,
  halfZ: number,
  turns = 5
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const stepX = (xOuter - xInner) / turns;
  for (let i = 0; i < turns; i++) {
    const x = xInner + i * stepX;
    const xNext = x + stepX * 0.25;
    pts.push(new THREE.Vector3(x, halfY, halfZ));
    pts.push(new THREE.Vector3(x + stepX * 0.1, halfY, -halfZ));
    pts.push(new THREE.Vector3(xNext, -halfY, -halfZ));
    pts.push(new THREE.Vector3(x + stepX * 0.65, -halfY, halfZ));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
}

/**
 * Creates a curved carbon brush block hugging the commutator outer radius.
 */
export function createCurvedBrushGeometry(
  commutatorR = 0.49,
  thickness = 0.28,
  height = 0.24,
  depth = 0.36
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const halfH = height / 2;
  const outerX = commutatorR + thickness;
  const arcHalfAngle = Math.asin(Math.min(0.95, halfH / commutatorR));

  shape.moveTo(outerX, halfH);
  shape.lineTo(outerX, -halfH);

  // Inner concave arc matching commutator
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const a = -arcHalfAngle + (i / steps) * (arcHalfAngle * 2);
    shape.lineTo(Math.cos(a) * commutatorR, Math.sin(a) * commutatorR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}
