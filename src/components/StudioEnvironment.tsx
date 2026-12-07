import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface StudioEnvironmentProps {
  isSoftwareGl: boolean;
  contactShadowTexture: THREE.Texture;
}

export function StudioEnvironment({
  isSoftwareGl,
  contactShadowTexture,
}: StudioEnvironmentProps) {
  const { gl, scene } = useThree();

  // Generate procedural studio PMREM environment reflections for realistic metals
  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = null;
      envRT.dispose();
    };
  }, [gl, scene]);

  const floorGrid = useMemo(() => {
    const grid = new THREE.GridHelper(24, 24, 0x263142, 0x161c26);
    grid.position.y = -2.43;
    const mat = grid.material as THREE.Material;
    mat.transparent = true;
    mat.opacity = 0.45;
    return grid;
  }, []);

  useEffect(() => {
    return () => {
      floorGrid.geometry.dispose();
      (floorGrid.material as THREE.Material).dispose();
    };
  }, [floorGrid]);

  return (
    <>
      <color attach="background" args={['#0b0e14']} />
      <fog attach="fog" args={['#0b0e14', 14, 34]} />

      {/* Balanced 3-point studio lighting with warm/cool contrast */}
      <hemisphereLight args={['#a5c4eb', '#181c24', 0.55]} />

      <directionalLight
        position={[6, 8, 6]}
        intensity={2.1}
        color="#fff4e6"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      <directionalLight position={[-6, 4, 4]} intensity={0.95} color="#bfdbfe" />
      <directionalLight position={[0, 3, -7]} intensity={1.15} color="#e2e8f0" />

      {/* Grounding floor & soft radial contact shadow */}
      <primitive object={floorGrid} />
      <mesh
        position={[0, -2.41, 0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={!isSoftwareGl}
      >
        <planeGeometry args={[9.5, 9.5]} />
        <meshBasicMaterial
          map={contactShadowTexture}
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
