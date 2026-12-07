import { useEffect, useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  createArmatureCoilCurve,
  createCommutatorSegmentGeometry,
  createCurvedBrushGeometry,
  createFieldCoilCurve,
  createPoleGeometry,
  createSlottedArmatureCoreGeometry,
  createYokeShellGeometry,
} from '../three/motorGeometry';
import { ProceduralMotorTextures } from '../three/proceduralTextures';
import { MOTOR_PARTS, MotorPartId } from '../types/motor';

interface DCMotorAssemblyProps {
  textures: ProceduralMotorTextures;
  isPlaying: boolean;
  speed: number;
  explode: number;
  xRayYoke: boolean;
  showLabels: boolean;
  selectedPart: MotorPartId | null;
  onSelectPart: (id: MotorPartId) => void;
  isSoftwareGl: boolean;
}

const SLOT_COUNT = 12;

function createPoleBadgeTexture(letter: 'N' | 'S', bg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function DCMotorAssembly({
  textures,
  isPlaying,
  speed,
  explode,
  xRayYoke,
  showLabels,
  selectedPart,
  onSelectPart,
  isSoftwareGl,
}: DCMotorAssemblyProps) {
  const dampedExplode = useRef(explode);
  const rotorAngle = useRef(0);

  // Refs for exploded-view part groups
  const yokeRef = useRef<THREE.Group>(null);
  const northPoleRef = useRef<THREE.Group>(null);
  const southPoleRef = useRef<THREE.Group>(null);
  const fieldWindingsRef = useRef<THREE.Group>(null);
  const shaftRef = useRef<THREE.Group>(null);
  const armatureCoreRef = useRef<THREE.Group>(null);
  const armatureWindingsRef = useRef<THREE.Group>(null);
  const commutatorRef = useRef<THREE.Group>(null);
  const brushesRef = useRef<THREE.Group>(null);
  const leftBrushRef = useRef<THREE.Group>(null);
  const rightBrushRef = useRef<THREE.Group>(null);

  // Geometries built procedurally once
  const geometries = useMemo(() => {
    const yokeShell = createYokeShellGeometry(1.98, 2.22, 2.75);
    const yokeCutaway = createYokeShellGeometry(
      1.98,
      2.22,
      2.75,
      Math.PI * 0.48,
      Math.PI * 1.48
    );
    const poleShoe = createPoleGeometry(1.98, 1.12, 1.85);
    const armatureCore = createSlottedArmatureCoreGeometry(0.96, 0.22, SLOT_COUNT, 0.22, 0.19, 1.66);
    const commSegment = createCommutatorSegmentGeometry(0.32, 0.48, 0.48);
    const brushBlock = createCurvedBrushGeometry(0.49, 0.3, 0.24, 0.34);

    // 6 Armature coil loops across opposite slots
    const armatureCoils: THREE.TubeGeometry[] = [];
    for (let i = 0; i < SLOT_COUNT / 2; i++) {
      const a1 = (i / SLOT_COUNT) * Math.PI * 2;
      const a2 = a1 + Math.PI;
      const curve = createArmatureCoilCurve(a1, a2, 0.84, 0.85, (i % 2) * 0.06);
      armatureCoils.push(new THREE.TubeGeometry(curve, 52, 0.046, 8, true));
    }

    // Field winding coils wrapped around pole necks
    const fieldCoilGeo = new THREE.TubeGeometry(
      createFieldCoilCurve(-1.92, -1.36, 0.44, 0.99, 6),
      84,
      0.048,
      8,
      false
    );

    // Coiled tension spring for brush holders
    const springPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      const a = t * Math.PI * 2 * 5;
      springPts.push(new THREE.Vector3(t * 0.22, Math.cos(a) * 0.045, Math.sin(a) * 0.045));
    }
    const brushSpring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 40, 0.012, 6, false);

    // Braided copper pigtail wire for brushes
    const pigtail = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.76, 0.04, 0.06),
        new THREE.Vector3(0.98, 0.22, 0.14),
        new THREE.Vector3(1.18, 0.16, 0.02),
        new THREE.Vector3(1.26, -0.04, 0.0),
      ]),
      24,
      0.018,
      8,
      false
    );

    return {
      yokeShell,
      yokeCutaway,
      poleShoe,
      armatureCore,
      commSegment,
      brushBlock,
      armatureCoils,
      fieldCoilGeo,
      brushSpring,
      pigtail,
    };
  }, []);

  const poleBadges = useMemo(
    () => ({
      n: createPoleBadgeTexture('N', '#b91c1c'),
      s: createPoleBadgeTexture('S', '#1d4ed8'),
    }),
    []
  );

  useEffect(() => {
    return () => {
      geometries.yokeShell.dispose();
      geometries.yokeCutaway.dispose();
      geometries.poleShoe.dispose();
      geometries.armatureCore.dispose();
      geometries.commSegment.dispose();
      geometries.brushBlock.dispose();
      geometries.armatureCoils.forEach((g) => g.dispose());
      geometries.fieldCoilGeo.dispose();
      geometries.brushSpring.dispose();
      geometries.pigtail.dispose();
      poleBadges.n.dispose();
      poleBadges.s.dispose();
    };
  }, [geometries, poleBadges]);

  // Smooth kinematics & exploded view damping
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    dampedExplode.current = THREE.MathUtils.damp(dampedExplode.current, explode, 8, dt);
    const ex = dampedExplode.current;

    if (isPlaying) {
      // Clockwise rotation viewed from front (+Z) matches Fleming's Left-Hand Rule
      const omega = 0.35 + speed * 5.2;
      rotorAngle.current -= omega * dt;
    }

    const applyOffset = (ref: React.RefObject<THREE.Group | null>, id: MotorPartId, rotate = false) => {
      if (!ref.current) return;
      const [ox, oy, oz] = MOTOR_PARTS[id].explodeOffset;
      ref.current.position.set(ox * ex, oy * ex, oz * ex);
      if (rotate) {
        ref.current.rotation.z = rotorAngle.current;
      }
    };

    applyOffset(yokeRef, 'yoke');
    applyOffset(northPoleRef, 'northPole');
    applyOffset(southPoleRef, 'southPole');
    applyOffset(fieldWindingsRef, 'fieldWindings');
    applyOffset(shaftRef, 'shaft', true);
    applyOffset(armatureCoreRef, 'armatureCore', true);
    applyOffset(armatureWindingsRef, 'armatureWindings', true);
    applyOffset(commutatorRef, 'commutator', true);
    applyOffset(brushesRef, 'brushes');
    if (leftBrushRef.current) leftBrushRef.current.position.x = -0.52 * ex;
    if (rightBrushRef.current) rightBrushRef.current.position.x = 0.52 * ex;
  });

  const makeHandlers = (id: MotorPartId) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > 5) return;
      onSelectPart(id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = 'auto';
    },
  });

  const hl = (id: MotorPartId) => ({
    emissive: selectedPart === id ? '#f59e0b' : '#000000',
    emissiveIntensity: selectedPart === id ? 0.38 : 0,
  });

  const renderPartTag = (id: MotorPartId, localPos: [number, number, number]) => {
    const isSelected = selectedPart === id;
    if (!showLabels && !isSelected) return null;
    return (
      <Html position={localPos} center distanceFactor={9.5}>
        <div
          className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap pointer-events-none transition-colors ${
            isSelected
              ? 'bg-amber-500 text-slate-950 font-semibold shadow-lg'
              : 'bg-[#10151f]/90 border border-white/15 text-slate-200'
          }`}
        >
          {MOTOR_PARTS[id].label}
        </div>
      </Html>
    );
  };

  const cast = !isSoftwareGl;

  return (
    <group>
      {/* 1. OUTER YOKE / FRAME */}
      <group ref={yokeRef} position={[0, 0, 0]} {...makeHandlers('yoke')}>
        <group position={[0, 0, -0.15]}>
          {xRayYoke ? (
            <>
              <mesh geometry={geometries.yokeShell} renderOrder={5}>
                <meshPhysicalMaterial
                  color="#94a3b8"
                  metalness={0.45}
                  roughness={0.22}
                  transparent
                  opacity={0.14}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  {...hl('yoke')}
                />
              </mesh>
              {/* Subtle cutaway structural rings so X-Ray frame reads cleanly */}
              {[-1.36, 1.36].map((zPos, i) => (
                <mesh key={i} position={[0, 0, zPos]}>
                  <torusGeometry args={[2.1, 0.045, 10, 48]} />
                  <meshStandardMaterial
                    color="#64748b"
                    metalness={0.85}
                    roughness={0.32}
                    transparent
                    opacity={0.55}
                    {...hl('yoke')}
                  />
                </mesh>
              ))}
            </>
          ) : (
            <mesh geometry={geometries.yokeShell} castShadow={cast} receiveShadow={cast}>
              <meshStandardMaterial
                color="#475569"
                map={textures.brushedMetalColor}
                roughnessMap={textures.brushedMetalRoughness}
                metalness={0.84}
                roughness={0.38}
                {...hl('yoke')}
              />
            </mesh>
          )}

          {/* Cooling ribs around top arc */}
          {[-0.65, -0.32, 0, 0.32, 0.65].map((angle, idx) => (
            <mesh
              key={idx}
              position={[Math.sin(angle) * 2.24, Math.cos(angle) * 2.24, 0]}
              rotation={[0, 0, -angle]}
              castShadow={cast && !xRayYoke}
            >
              <boxGeometry args={[0.07, 0.12, 2.35]} />
              <meshStandardMaterial
                color="#64748b"
                metalness={0.82}
                roughness={0.34}
                transparent={xRayYoke}
                opacity={xRayYoke ? 0.28 : 1}
                depthWrite={!xRayYoke}
                {...hl('yoke')}
              />
            </mesh>
          ))}

          {/* Mounting Feet */}
          {[-1.25, 1.25].map((xPos, idx) => (
            <group key={idx} position={[xPos, -2.14, 0]}>
              <mesh castShadow={cast} receiveShadow={cast}>
                <boxGeometry args={[0.72, 0.24, 2.55]} />
                <meshStandardMaterial
                  color="#334155"
                  metalness={0.8}
                  roughness={0.42}
                  {...hl('yoke')}
                />
              </mesh>
              {[-0.9, 0.9].map((zBolt, bIdx) => (
                <mesh key={bIdx} position={[0, 0.15, zBolt]}>
                  <cylinderGeometry args={[0.09, 0.09, 0.1, 6]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.22} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
        {renderPartTag('yoke', [0, 2.52, -0.15])}
      </group>

      {/* 2. NORTH POLE (Red, -X) */}
      <group ref={northPoleRef} {...makeHandlers('northPole')}>
        <group position={[0, 0, -0.18]}>
          <mesh geometry={geometries.poleShoe} castShadow={cast} receiveShadow={cast}>
            <meshStandardMaterial
              color="#b91c1c"
              roughness={0.48}
              metalness={0.28}
              {...hl('northPole')}
            />
          </mesh>
          {/* Mounting bolts through yoke */}
          {[-0.48, 0.48].map((zPos, i) => (
            <mesh key={i} position={[-2.08, 0, zPos]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 0.3, 6]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
            </mesh>
          ))}
          {/* Engraved N Badge on front pole face */}
          <mesh position={[-1.42, 0.48, 0.96]}>
            <planeGeometry args={[0.38, 0.38]} />
            <meshStandardMaterial map={poleBadges.n} roughness={0.4} metalness={0.1} />
          </mesh>
        </group>
        {showLabels && (
          <Html position={[-1.58, 1.05, 0.55]} center distanceFactor={9.5}>
            <div className="px-2 py-0.5 rounded bg-red-600/95 text-white text-xs font-bold shadow pointer-events-none">
              N
            </div>
          </Html>
        )}
        {selectedPart === 'northPole' && renderPartTag('northPole', [-1.7, 1.32, -0.18])}
      </group>

      {/* 3. SOUTH POLE (Blue, +X) */}
      <group ref={southPoleRef} {...makeHandlers('southPole')}>
        <group position={[0, 0, -0.18]}>
          <mesh
            geometry={geometries.poleShoe}
            rotation={[0, Math.PI, 0]}
            castShadow={cast}
            receiveShadow={cast}
          >
            <meshStandardMaterial
              color="#1d4ed8"
              roughness={0.48}
              metalness={0.28}
              {...hl('southPole')}
            />
          </mesh>
          {[-0.48, 0.48].map((zPos, i) => (
            <mesh key={i} position={[2.08, 0, zPos]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 0.3, 6]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
            </mesh>
          ))}
          {/* Engraved S Badge on front pole face */}
          <mesh position={[1.42, 0.48, 0.96]}>
            <planeGeometry args={[0.38, 0.38]} />
            <meshStandardMaterial map={poleBadges.s} roughness={0.4} metalness={0.1} />
          </mesh>
        </group>
        {showLabels && (
          <Html position={[1.58, 1.05, 0.55]} center distanceFactor={9.5}>
            <div className="px-2 py-0.5 rounded bg-blue-600/95 text-white text-xs font-bold shadow pointer-events-none">
              S
            </div>
          </Html>
        )}
        {selectedPart === 'southPole' && renderPartTag('southPole', [1.7, 1.32, -0.18])}
      </group>

      {/* 4. FIELD WINDINGS (Copper coils around both pole cores) */}
      <group ref={fieldWindingsRef} {...makeHandlers('fieldWindings')}>
        <group position={[0, 0, -0.18]}>
          {/* Left pole coil */}
          <mesh geometry={geometries.fieldCoilGeo} castShadow={cast}>
            <meshStandardMaterial
              color="#d97736"
              map={textures.copperWireColor}
              bumpMap={textures.copperWireBump}
              bumpScale={0.015}
              metalness={0.88}
              roughness={0.26}
              {...hl('fieldWindings')}
            />
          </mesh>
          {/* Left bobbin frame */}
          <mesh position={[-1.64, 0, 0]}>
            <boxGeometry args={[0.56, 0.86, 1.94]} />
            <meshStandardMaterial color="#1e222b" roughness={0.75} metalness={0.08} />
          </mesh>

          {/* Right pole coil */}
          <mesh geometry={geometries.fieldCoilGeo} rotation={[0, Math.PI, 0]} castShadow={cast}>
            <meshStandardMaterial
              color="#d97736"
              map={textures.copperWireColor}
              bumpMap={textures.copperWireBump}
              bumpScale={0.015}
              metalness={0.88}
              roughness={0.26}
              {...hl('fieldWindings')}
            />
          </mesh>
          {/* Right bobbin frame */}
          <mesh position={[1.64, 0, 0]}>
            <boxGeometry args={[0.56, 0.86, 1.94]} />
            <meshStandardMaterial color="#1e222b" roughness={0.75} metalness={0.08} />
          </mesh>
        </group>
        {renderPartTag('fieldWindings', [-1.64, -1.08, -0.18])}
      </group>

      {/* 5. CENTRAL BRUSHED STEEL SHAFT */}
      <group ref={shaftRef} {...makeHandlers('shaft')}>
        {/* Main shaft core */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.12]} castShadow={cast}>
          <cylinderGeometry args={[0.21, 0.21, 4.45, 28]} />
          <meshStandardMaterial
            color="#cbd5e1"
            map={textures.brushedMetalColor}
            roughnessMap={textures.brushedMetalRoughness}
            metalness={0.94}
            roughness={0.18}
            {...hl('shaft')}
          />
        </mesh>
        {/* Front stepped output drive shaft + keyway detail */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 2.52]} castShadow={cast}>
          <cylinderGeometry args={[0.16, 0.16, 0.65, 24]} />
          <meshStandardMaterial
            color="#e2e8f0"
            map={textures.brushedMetalColor}
            metalness={0.95}
            roughness={0.16}
            {...hl('shaft')}
          />
        </mesh>
        <mesh position={[0, 0.155, 2.56]}>
          <boxGeometry args={[0.06, 0.04, 0.42]} />
          <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.28} />
        </mesh>
        {/* Rear bearing collar */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -1.85]}>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 24]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.25} {...hl('shaft')} />
        </mesh>
        {renderPartTag('shaft', [0, 0.45, 2.45])}
      </group>

      {/* 6. LAMINATED ARMATURE CORE */}
      <group ref={armatureCoreRef} {...makeHandlers('armatureCore')}>
        <group position={[0, 0, -0.18]}>
          <mesh geometry={geometries.armatureCore} castShadow={cast} receiveShadow={cast}>
            <meshStandardMaterial
              color="#7c8798"
              map={textures.laminatedSteelColor}
              bumpMap={textures.laminatedSteelBump}
              bumpScale={0.025}
              metalness={0.8}
              roughness={0.42}
              {...hl('armatureCore')}
            />
          </mesh>
          {/* End-laminate dark clamping plates */}
          {[-0.84, 0.84].map((zEnd, idx) => (
            <mesh key={idx} position={[0, 0, zEnd]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.72, 0.72, 0.04, 24]} />
              <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.48} {...hl('armatureCore')} />
            </mesh>
          ))}
        </group>
        {renderPartTag('armatureCore', [0, 1.18, -0.18])}
      </group>

      {/* 7. ARMATURE WINDINGS (Copper conductor coils in slots) */}
      <group ref={armatureWindingsRef} {...makeHandlers('armatureWindings')}>
        <group position={[0, 0, -0.18]}>
          {geometries.armatureCoils.map((geo, idx) => (
            <mesh key={idx} geometry={geo} castShadow={cast}>
              <meshStandardMaterial
                color="#e07b39"
                map={textures.copperWireColor}
                bumpMap={textures.copperWireBump}
                bumpScale={0.014}
                metalness={0.9}
                roughness={0.22}
                {...hl('armatureWindings')}
              />
            </mesh>
          ))}
          {/* Copper riser leads connecting coil end-turns forward toward commutator */}
          {Array.from({ length: SLOT_COUNT }).map((_, i) => {
            const a = (i / SLOT_COUNT) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(a) * 0.56, Math.sin(a) * 0.56, 1.06]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.026, 0.026, 0.34, 8]} />
                <meshStandardMaterial
                  color="#ea8c49"
                  metalness={0.9}
                  roughness={0.24}
                  {...hl('armatureWindings')}
                />
              </mesh>
            );
          })}
        </group>
        {renderPartTag('armatureWindings', [0, -1.16, 0.45])}
      </group>

      {/* 8. SPLIT-RING COMMUTATOR */}
      <group ref={commutatorRef} {...makeHandlers('commutator')}>
        <group position={[0, 0, 1.18]}>
          {/* Dark mica insulating core */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.45, 0.45, 0.52, 32]} />
            <meshStandardMaterial color="#181b22" roughness={0.78} metalness={0.06} />
          </mesh>
          {/* 12 Copper commutator segments */}
          {Array.from({ length: SLOT_COUNT }).map((_, i) => {
            const a = (i / SLOT_COUNT) * Math.PI * 2;
            return (
              <mesh
                key={i}
                geometry={geometries.commSegment}
                rotation={[0, 0, a]}
                castShadow={cast}
              >
                <meshStandardMaterial
                  color="#d97736"
                  metalness={0.92}
                  roughness={0.2}
                  {...hl('commutator')}
                />
              </mesh>
            );
          })}
        </group>
        {renderPartTag('commutator', [0, 0.72, 1.18])}
      </group>

      {/* 9. CARBON BRUSHES + HOLDERS + SPRINGS + TERMINALS */}
      <group ref={brushesRef} {...makeHandlers('brushes')}>
        <group position={[0, 0, 1.18]}>
          {[-1, 1].map((side) => {
            const isLeft = side === -1;
            return (
              <group
                key={side}
                ref={isLeft ? leftBrushRef : rightBrushRef}
                rotation={[0, isLeft ? Math.PI : 0, 0]}
              >
                {/* Carbon/graphite block */}
                <mesh geometry={geometries.brushBlock} castShadow={cast}>
                  <meshStandardMaterial
                    color="#2a2f3a"
                    map={textures.graphiteColor}
                    roughness={0.86}
                    metalness={0.08}
                    {...hl('brushes')}
                  />
                </mesh>

                {/* Brass brush holder sleeve */}
                <mesh position={[0.78, 0, 0]} castShadow={cast}>
                  <boxGeometry args={[0.28, 0.3, 0.4]} />
                  <meshStandardMaterial
                    color="#ca8a04"
                    metalness={0.88}
                    roughness={0.26}
                    {...hl('brushes')}
                  />
                </mesh>

                {/* Tension coil spring */}
                <mesh geometry={geometries.brushSpring} position={[0.88, 0, 0]}>
                  <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
                </mesh>

                {/* Braided copper pigtail wire */}
                <mesh geometry={geometries.pigtail}>
                  <meshStandardMaterial
                    color="#d97736"
                    metalness={0.86}
                    roughness={0.3}
                    {...hl('brushes')}
                  />
                </mesh>

                {/* Insulated terminal binding post */}
                <group position={[1.28, -0.06, 0]}>
                  <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.075, 0.075, 0.24, 16]} />
                    <meshStandardMaterial
                      color={isLeft ? '#dc2626' : '#1e293b'}
                      roughness={0.45}
                      metalness={0.15}
                    />
                  </mesh>
                  <mesh position={[0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.045, 0.045, 0.1, 12]} />
                    <meshStandardMaterial color="#eab308" metalness={0.92} roughness={0.2} />
                  </mesh>
                </group>
              </group>
            );
          })}
        </group>
        {renderPartTag('brushes', [1.05, 0.48, 1.18])}
      </group>
    </group>
  );
}
