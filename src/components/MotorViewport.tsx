import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;
import { createProceduralMotorTextures } from '../three/proceduralTextures';
import { MotorPartId, MotorVisualizerState } from '../types/motor';
import { StudioEnvironment } from './StudioEnvironment';
import { DCMotorAssembly } from './DCMotorAssembly';
import { PhysicsOverlays } from './PhysicsOverlays';

interface MotorViewportProps {
  state: MotorVisualizerState;
  resetCounter: number;
  onSelectPart: (id: MotorPartId | null) => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(5.2, 2.8, 5.8);
const DEFAULT_TARGET = new THREE.Vector3(0, -0.1, 0.25);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface CameraRigProps {
  resetCounter: number;
  isSoftwareGl: boolean;
}

function CameraRig({ resetCounter, isSoftwareGl }: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const resetting = useRef(false);

  useEffect(() => {
    if (resetCounter > 0) {
      resetting.current = true;
    }
  }, [resetCounter]);

  useFrame((_, delta) => {
    if (!resetting.current || !controlsRef.current) return;
    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-7 * dt);

    camera.position.lerp(DEFAULT_CAM_POS, alpha);
    controlsRef.current.target.lerp(DEFAULT_TARGET, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(DEFAULT_CAM_POS) < 0.03 &&
      controlsRef.current.target.distanceTo(DEFAULT_TARGET) < 0.03
    ) {
      camera.position.copy(DEFAULT_CAM_POS);
      controlsRef.current.target.copy(DEFAULT_TARGET);
      controlsRef.current.update();
      resetting.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.07}
      minDistance={2.8}
      maxDistance={18}
      maxPolarAngle={Math.PI * 0.62}
      onStart={() => {
        resetting.current = false;
      }}
    />
  );
}

function MotorSceneContent({
  state,
  resetCounter,
  onSelectPart,
  isSoftwareGl,
}: MotorViewportProps & { isSoftwareGl: boolean }) {
  const { gl } = useThree();

  const textures = useMemo(() => {
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return createProceduralMotorTextures(maxAniso);
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  return (
    <>
      <StudioEnvironment
        isSoftwareGl={isSoftwareGl}
        contactShadowTexture={textures.contactShadow}
      />

      <DCMotorAssembly
        textures={textures}
        isPlaying={state.isPlaying}
        speed={state.speed}
        explode={state.explode}
        xRayYoke={state.xRayYoke}
        showLabels={state.showLabels}
        selectedPart={state.selectedPart}
        onSelectPart={(id) => onSelectPart(state.selectedPart === id ? null : id)}
        isSoftwareGl={isSoftwareGl}
      />

      <PhysicsOverlays
        isPlaying={state.isPlaying}
        speed={state.speed}
        explode={state.explode}
        showLabels={state.showLabels}
        showFlux={state.showFlux}
        showForceTorque={state.showForceTorque}
        showBackEmf={state.showBackEmf}
      />

      <CameraRig resetCounter={resetCounter} isSoftwareGl={isSoftwareGl} />
    </>
  );
}

export function MotorViewport({ state, resetCounter, onSelectPart }: MotorViewportProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [contextLost, setContextLost] = useState(false);

  return (
    <div className="relative w-full h-full bg-[#0b0e14]">
      {contextLost ? (
        <div className="w-full h-full flex items-center justify-center text-slate-300 text-sm">
          3D Viewport Paused
        </div>
      ) : (
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{
            position: [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z],
            fov: 42,
            near: 0.1,
            far: 80,
          }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onPointerMissed={() => onSelectPart(null)}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <MotorSceneContent
            state={state}
            resetCounter={resetCounter}
            onSelectPart={onSelectPart}
            isSoftwareGl={isSoftwareGl}
          />
        </Canvas>
      )}
    </div>
  );
}
