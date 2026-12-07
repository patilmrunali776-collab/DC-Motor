import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

interface PhysicsOverlaysProps {
  isPlaying: boolean;
  speed: number;
  explode: number;
  showLabels: boolean;
  showFlux: boolean;
  showForceTorque: boolean;
  showBackEmf: boolean;
}

const FLUX_COUNT = 7;
const FLUX_DOTS_PER_LINE = 2;
const ARMATURE_DOT_COUNT = 16;
const FIELD_DOT_COUNT = 12;

export function PhysicsOverlays({
  isPlaying,
  speed,
  explode,
  showLabels,
  showFlux,
  showForceTorque,
  showBackEmf,
}: PhysicsOverlaysProps) {
  const dampedExplode = useRef(explode);
  const dampedSpeed = useRef(speed);
  const flowTime = useRef(0);

  // Groups for smooth exploded axial alignment
  const fluxGroupRef = useRef<THREE.Group>(null);
  const forceGroupRef = useRef<THREE.Group>(null);
  const emfGroupRef = useRef<THREE.Group>(null);
  const armatureCurrentGroupRef = useRef<THREE.Group>(null);
  const fieldCurrentLeftRef = useRef<THREE.Group>(null);
  const fieldCurrentRightRef = useRef<THREE.Group>(null);

  // InstancedMesh refs for zero-GC animated particles
  const fluxDotsRef = useRef<THREE.InstancedMesh>(null);
  const armatureDotsRef = useRef<THREE.InstancedMesh>(null);
  const fieldDotsLeftRef = useRef<THREE.InstancedMesh>(null);
  const fieldDotsRightRef = useRef<THREE.InstancedMesh>(null);

  // Dynamic Back EMF & Force arrow scale refs
  const ebLeftRef = useRef<THREE.Group>(null);
  const ebRightRef = useRef<THREE.Group>(null);
  const forceLeftArrowRef = useRef<THREE.Group>(null);
  const forceRightArrowRef = useRef<THREE.Group>(null);

  // Reusable math helpers (zero allocation in useFrame)
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempPos = useMemo(() => new THREE.Vector3(), []);

  // 1. Magnetic Flux Curves (North -X -> South +X)
  const fluxCurves = useMemo(() => {
    const curves: THREE.CatmullRomCurve3[] = [];
    const yOffsets = [-0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66];
    const zOffsets = [-0.45, 0.35, -0.2, 0.0, 0.25, -0.35, 0.45];

    for (let i = 0; i < FLUX_COUNT; i++) {
      const y = yOffsets[i];
      const z = zOffsets[i] * 0.65;
      const bow = y * 0.22;
      curves.push(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.18, y * 0.85, z),
          new THREE.Vector3(-0.62, y + bow, z),
          new THREE.Vector3(0, y + bow * 1.25, z),
          new THREE.Vector3(0.62, y + bow, z),
          new THREE.Vector3(1.18, y * 0.85, z),
        ])
      );
    }
    return curves;
  }, []);

  const fluxTubeGeometries = useMemo(
    () => fluxCurves.map((c) => new THREE.TubeGeometry(c, 32, 0.014, 8, false)),
    [fluxCurves]
  );

  // 2. Armature Current Flow Loop (Left -X flows OUT +Z, Right +X flows IN -Z)
  const armatureCurrentCurve = useMemo(() => {
    const r = 0.88;
    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-r, 0.14, -0.82),
        new THREE.Vector3(-r, 0.14, 0.82),
        new THREE.Vector3(-0.42, 0.56, 1.04),
        new THREE.Vector3(0.42, 0.56, 1.04),
        new THREE.Vector3(r, -0.14, 0.82),
        new THREE.Vector3(r, -0.14, -0.82),
        new THREE.Vector3(0.42, -0.56, -1.04),
        new THREE.Vector3(-0.42, -0.56, -1.04),
      ],
      true
    );
  }, []);

  // 3. Field Winding Current Loop (steady excitation current)
  const fieldLoopCurve = useMemo(() => {
    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.32, 0.42, 0.96),
        new THREE.Vector3(-0.32, 0.42, -0.96),
        new THREE.Vector3(-0.32, -0.42, -0.96),
        new THREE.Vector3(-0.32, -0.42, 0.96),
      ],
      true
    );
  }, []);

  // 4. Curved Torque Arc Tubes around the front of the armature (clockwise in +Z view)
  const torqueArcGeometry = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const r = 1.22;
    const steps = 24;
    // Top-left to top-right clockwise arc: angle 145 deg -> 35 deg
    const startA = THREE.MathUtils.degToRad(142);
    const endA = THREE.MathUtils.degToRad(38);
    for (let i = 0; i <= steps; i++) {
      const a = THREE.MathUtils.lerp(startA, endA, i / steps);
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.032, 10, false);
  }, []);

  const particleSphereGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 10), []);

  useEffect(() => {
    return () => {
      fluxTubeGeometries.forEach((g) => g.dispose());
      torqueArcGeometry.dispose();
      particleSphereGeo.dispose();
    };
  }, [fluxTubeGeometries, torqueArcGeometry, particleSphereGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    dampedExplode.current = THREE.MathUtils.damp(dampedExplode.current, explode, 8, dt);
    dampedSpeed.current = THREE.MathUtils.damp(dampedSpeed.current, speed, 8, dt);

    const ex = dampedExplode.current;
    const sp = dampedSpeed.current;

    // Back EMF grows linearly with speed; Net Armature Current Ia = (V - Eb) / R shrinks!
    const ebRatio = 0.14 + 0.84 * sp; // 0.18 at slow-mo -> 0.98 at full speed
    const iaRatio = Math.max(0.16, 1.05 - 0.85 * sp); // 1.0 at low speed -> 0.20 at full speed

    if (isPlaying) {
      flowTime.current += dt * (0.45 + sp * 1.45);
    }

    // Track exploded positions of host assemblies
    if (fluxGroupRef.current) {
      fluxGroupRef.current.position.z = -1.45 * ex * 0.45;
    }
    if (forceGroupRef.current) {
      forceGroupRef.current.position.z = 0.45 * ex;
    }
    if (armatureCurrentGroupRef.current) {
      armatureCurrentGroupRef.current.position.z = 1.48 * ex;
    }
    if (emfGroupRef.current) {
      emfGroupRef.current.position.z = 2.95 * ex;
    }
    if (fieldCurrentLeftRef.current) {
      fieldCurrentLeftRef.current.position.set(-1.32 - 0.95 * ex, 0, -0.18 - 0.55 * ex);
    }
    if (fieldCurrentRightRef.current) {
      fieldCurrentRightRef.current.position.set(1.32 + 0.95 * ex, 0, -0.18 - 0.55 * ex);
    }

    // Dynamic scale for Back EMF orange arrows (Eb grows with speed)
    const ebArrowLen = 0.35 + ebRatio * 0.95;
    if (ebLeftRef.current) {
      ebLeftRef.current.scale.set(ebArrowLen, 0.75 + ebRatio * 0.45, 0.75 + ebRatio * 0.45);
    }
    if (ebRightRef.current) {
      ebRightRef.current.scale.set(ebArrowLen, 0.75 + ebRatio * 0.45, 0.75 + ebRatio * 0.45);
    }

    // Dynamic scale for Force arrows (F proportional to Ia)
    const forceLen = 0.65 + iaRatio * 0.55;
    if (forceLeftArrowRef.current) {
      forceLeftArrowRef.current.scale.set(1, forceLen, 1);
    }
    if (forceRightArrowRef.current) {
      forceRightArrowRef.current.scale.set(1, forceLen, 1);
    }

    // Animate Magnetic Flux pulses (N -> S)
    if (showFlux && fluxDotsRef.current) {
      let idx = 0;
      for (let l = 0; l < FLUX_COUNT; l++) {
        const curve = fluxCurves[l];
        for (let d = 0; d < FLUX_DOTS_PER_LINE; d++) {
          const t = (flowTime.current * 0.45 + l * 0.13 + d / FLUX_DOTS_PER_LINE) % 1;
          curve.getPointAt(t, tempPos);
          dummy.position.copy(tempPos);
          dummy.scale.setScalar(0.032);
          dummy.updateMatrix();
          fluxDotsRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
      fluxDotsRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animate Armature Current dots (Ia shrinks as Eb rises!)
    if (armatureDotsRef.current) {
      const dotRadius = 0.022 + iaRatio * 0.044;
      const iaFlowSpeed = 0.25 + iaRatio * 0.85;
      for (let i = 0; i < ARMATURE_DOT_COUNT; i++) {
        const t = (flowTime.current * iaFlowSpeed + i / ARMATURE_DOT_COUNT) % 1;
        armatureCurrentCurve.getPointAt(t, tempPos);
        dummy.position.copy(tempPos);
        dummy.scale.setScalar(dotRadius);
        dummy.updateMatrix();
        armatureDotsRef.current.setMatrixAt(i, dummy.matrix);
      }
      armatureDotsRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animate Field Winding Current dots (steady excitation)
    if (fieldDotsLeftRef.current && fieldDotsRightRef.current) {
      for (let i = 0; i < FIELD_DOT_COUNT; i++) {
        const t = (flowTime.current * 0.6 + i / FIELD_DOT_COUNT) % 1;
        fieldLoopCurve.getPointAt(t, tempPos);
        dummy.position.copy(tempPos);
        dummy.scale.setScalar(0.034);
        dummy.updateMatrix();
        fieldDotsLeftRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(-tempPos.x, tempPos.y, tempPos.z);
        dummy.updateMatrix();
        fieldDotsRightRef.current.setMatrixAt(i, dummy.matrix);
      }
      fieldDotsLeftRef.current.instanceMatrix.needsUpdate = true;
      fieldDotsRightRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 1. MAGNETIC FLUX LINES (B: North -> South) */}
      {showFlux && (
        <group ref={fluxGroupRef}>
          {fluxTubeGeometries.map((geo, i) => (
            <mesh key={i} geometry={geo}>
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
            </mesh>
          ))}
          <instancedMesh
            ref={fluxDotsRef}
            args={[particleSphereGeo, undefined, FLUX_COUNT * FLUX_DOTS_PER_LINE]}
            frustumCulled={false}
          >
            <meshBasicMaterial color="#7dd3fc" />
          </instancedMesh>
          {showLabels && (
            <Html position={[0, 0.92, 0]} center distanceFactor={9}>
              <div className="px-2 py-0.5 rounded bg-[#0c121d]/90 border border-sky-400/50 text-sky-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                Flux (B)
              </div>
            </Html>
          )}
        </group>
      )}

      {/* 2. CURRENT FLOW DOTS (I on Field & Armature + Dot/Cross symbols) */}
      <group ref={armatureCurrentGroupRef}>
        <instancedMesh
          ref={armatureDotsRef}
          args={[particleSphereGeo, undefined, ARMATURE_DOT_COUNT]}
          frustumCulled={false}
        >
          <meshBasicMaterial color="#fde047" />
        </instancedMesh>

        {/* Left Conductor: Current OUT (+Z, Dot ⊙) */}
        <group position={[-0.92, 0.14, 1.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.09, 0.016, 8, 24]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.036, 12, 12]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          {showLabels && (
            <Html position={[-0.22, -0.22, 0.08]} center distanceFactor={9}>
              <div className="px-1.5 py-0.5 rounded bg-[#0c121d]/90 border border-yellow-400/40 text-yellow-200 text-[10px] font-mono-tabular whitespace-nowrap pointer-events-none">
                I Out (⊙)
              </div>
            </Html>
          )}
        </group>

        {/* Right Conductor: Current IN (-Z, Cross ⊗) */}
        <group position={[0.92, -0.14, 1.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.09, 0.016, 8, 24]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.13, 0.024, 0.02]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI / 4]}>
            <boxGeometry args={[0.13, 0.024, 0.02]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          {showLabels && (
            <Html position={[0.22, 0.22, 0.08]} center distanceFactor={9}>
              <div className="px-1.5 py-0.5 rounded bg-[#0c121d]/90 border border-yellow-400/40 text-yellow-200 text-[10px] font-mono-tabular whitespace-nowrap pointer-events-none">
                I In (⊗)
              </div>
            </Html>
          )}
        </group>
      </group>

      {/* Field Winding steady current dots */}
      <group ref={fieldCurrentLeftRef}>
        <instancedMesh
          ref={fieldDotsLeftRef}
          args={[particleSphereGeo, undefined, FIELD_DOT_COUNT]}
          frustumCulled={false}
        >
          <meshBasicMaterial color="#fbbf24" />
        </instancedMesh>
      </group>
      <group ref={fieldCurrentRightRef}>
        <instancedMesh
          ref={fieldDotsRightRef}
          args={[particleSphereGeo, undefined, FIELD_DOT_COUNT]}
          frustumCulled={false}
        >
          <meshBasicMaterial color="#fbbf24" />
        </instancedMesh>
      </group>

      {/* 3. MECHANICAL FORCE ARROWS (F) & TORQUE ARROWS (τ) */}
      {showForceTorque && (
        <group ref={forceGroupRef}>
          {/* Left Conductor: Force UP (+Y) */}
          <group ref={forceLeftArrowRef} position={[-0.98, 0.22, 0.1]}>
            <mesh position={[0, 0.36, 0]}>
              <cylinderGeometry args={[0.036, 0.036, 0.72, 12]} />
              <meshStandardMaterial
                color="#22c55e"
                emissive="#16a34a"
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
            <mesh position={[0, 0.8, 0]}>
              <coneGeometry args={[0.095, 0.24, 16]} />
              <meshStandardMaterial
                color="#4ade80"
                emissive="#22c55e"
                emissiveIntensity={0.95}
                roughness={0.2}
              />
            </mesh>
            {showLabels && (
              <Html position={[-0.1, 1.05, 0]} center distanceFactor={9}>
                <div className="px-2 py-0.5 rounded bg-[#0c121d]/90 border border-emerald-400/50 text-emerald-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                  Force UP
                </div>
              </Html>
            )}
          </group>

          {/* Right Conductor: Force DOWN (-Y) */}
          <group ref={forceRightArrowRef} position={[0.98, -0.22, 0.1]}>
            <mesh position={[0, -0.36, 0]}>
              <cylinderGeometry args={[0.036, 0.036, 0.72, 12]} />
              <meshStandardMaterial
                color="#22c55e"
                emissive="#16a34a"
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
            <mesh position={[0, -0.8, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.095, 0.24, 16]} />
              <meshStandardMaterial
                color="#4ade80"
                emissive="#22c55e"
                emissiveIntensity={0.95}
                roughness={0.2}
              />
            </mesh>
            {showLabels && (
              <Html position={[0.1, -1.05, 0]} center distanceFactor={9}>
                <div className="px-2 py-0.5 rounded bg-[#0c121d]/90 border border-emerald-400/50 text-emerald-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                  Force DOWN
                </div>
              </Html>
            )}
          </group>

          {/* Curved Torque Arrows (τ) around the armature */}
          <group position={[0, 0, 1.15]}>
            {/* Top clockwise torque arc */}
            <mesh geometry={torqueArcGeometry}>
              <meshStandardMaterial
                color="#a3e635"
                emissive="#84cc16"
                emissiveIntensity={0.8}
                roughness={0.25}
              />
            </mesh>
            <mesh
              position={[Math.cos(THREE.MathUtils.degToRad(36)) * 1.22, Math.sin(THREE.MathUtils.degToRad(36)) * 1.22, 0]}
              rotation={[0, 0, THREE.MathUtils.degToRad(-54)]}
            >
              <coneGeometry args={[0.085, 0.22, 14]} />
              <meshStandardMaterial
                color="#bef264"
                emissive="#84cc16"
                emissiveIntensity={0.9}
                roughness={0.2}
              />
            </mesh>

            {/* Bottom clockwise torque arc */}
            <group rotation={[0, 0, Math.PI]}>
              <mesh geometry={torqueArcGeometry}>
                <meshStandardMaterial
                  color="#a3e635"
                  emissive="#84cc16"
                  emissiveIntensity={0.8}
                  roughness={0.25}
                />
              </mesh>
              <mesh
                position={[Math.cos(THREE.MathUtils.degToRad(36)) * 1.22, Math.sin(THREE.MathUtils.degToRad(36)) * 1.22, 0]}
                rotation={[0, 0, THREE.MathUtils.degToRad(-54)]}
              >
                <coneGeometry args={[0.085, 0.22, 14]} />
                <meshStandardMaterial
                  color="#bef264"
                  emissive="#84cc16"
                  emissiveIntensity={0.9}
                  roughness={0.2}
                />
              </mesh>
            </group>

            {showLabels && (
              <Html position={[0, 1.46, 0]} center distanceFactor={9}>
                <div className="px-2 py-0.5 rounded bg-[#0c121d]/90 border border-lime-400/50 text-lime-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                  Torque (τ)
                </div>
              </Html>
            )}
          </group>
        </group>
      )}

      {/* 4. BACK EMF (Eb) vs SUPPLY VOLTAGE (V) */}
      {showBackEmf && (
        <group ref={emfGroupRef}>
          {/* Left Brush: Supply Voltage V entering inward (+X) */}
          <group position={[-1.45, 0.22, 1.18]}>
            <mesh position={[0.25, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.032, 0.52, 12]} />
              <meshStandardMaterial
                color="#06b6d4"
                emissive="#0891b2"
                emissiveIntensity={0.95}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0.56, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.085, 0.2, 14]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1}
                roughness={0.2}
              />
            </mesh>
            {showLabels && (
              <Html position={[0.25, 0.22, 0]} center distanceFactor={9}>
                <div className="px-1.5 py-0.5 rounded bg-[#0c121d]/90 border border-cyan-400/55 text-cyan-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                  Supply V
                </div>
              </Html>
            )}
          </group>

          {/* Right Brush: Supply Voltage V returning outward (+X) */}
          <group position={[0.85, 0.22, 1.18]}>
            <mesh position={[0.25, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.032, 0.52, 12]} />
              <meshStandardMaterial
                color="#06b6d4"
                emissive="#0891b2"
                emissiveIntensity={0.95}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0.56, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.085, 0.2, 14]} />
              <meshStandardMaterial
                color="#22d3ee"
                emissive="#06b6d4"
                emissiveIntensity={1}
                roughness={0.2}
              />
            </mesh>
          </group>

          {/* Opposing Back EMF (Eb) arrows pushing BACK from armature against V! */}
          <group position={[-0.65, -0.24, 1.18]}>
            <group ref={ebLeftRef}>
              <mesh position={[-0.28, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.034, 0.034, 0.56, 12]} />
                <meshStandardMaterial
                  color="#f97316"
                  emissive="#ea580c"
                  emissiveIntensity={1.05}
                  roughness={0.2}
                />
              </mesh>
              <mesh position={[-0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <coneGeometry args={[0.09, 0.22, 14]} />
                <meshStandardMaterial
                  color="#fb923c"
                  emissive="#f97316"
                  emissiveIntensity={1.1}
                  roughness={0.2}
                />
              </mesh>
            </group>
            {showLabels && (
              <Html position={[-0.45, -0.24, 0]} center distanceFactor={9}>
                <div className="px-1.5 py-0.5 rounded bg-[#0c121d]/90 border border-orange-400/55 text-orange-300 text-[11px] font-semibold whitespace-nowrap pointer-events-none">
                  Back EMF (Eb)
                </div>
              </Html>
            )}
          </group>

          <group position={[1.45, -0.24, 1.18]}>
            <group ref={ebRightRef}>
              <mesh position={[-0.28, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.034, 0.034, 0.56, 12]} />
                <meshStandardMaterial
                  color="#f97316"
                  emissive="#ea580c"
                  emissiveIntensity={1.05}
                  roughness={0.2}
                />
              </mesh>
              <mesh position={[-0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <coneGeometry args={[0.09, 0.22, 14]} />
                <meshStandardMaterial
                  color="#fb923c"
                  emissive="#f97316"
                  emissiveIntensity={1.1}
                  roughness={0.2}
                />
              </mesh>
            </group>
          </group>
        </group>
      )}
    </group>
  );
}
