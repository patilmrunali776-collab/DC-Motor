import { useCallback, useState } from 'react';
import { BottomToolbar } from './components/BottomToolbar';
import { MotorViewport } from './components/MotorViewport';
import { MotorPartId, MotorVisualizerState } from './types/motor';

export default function App() {
  const [state, setState] = useState<MotorVisualizerState>({
    isPlaying: true,
    speed: 0.45,
    explode: 0,
    xRayYoke: true,
    showLabels: true,
    showFlux: true,
    showForceTorque: true,
    showBackEmf: true,
    selectedPart: null,
  });

  const [resetCounter, setResetCounter] = useState(0);

  const handleSelectPart = useCallback((id: MotorPartId | null) => {
    setState((prev) => ({ ...prev, selectedPart: id }));
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0e14]">
      <MotorViewport
        state={state}
        resetCounter={resetCounter}
        onSelectPart={handleSelectPart}
      />

      <BottomToolbar
        state={state}
        onTogglePlay={() => setState((s) => ({ ...s, isPlaying: !s.isPlaying }))}
        onSpeedChange={(speed) => setState((s) => ({ ...s, speed }))}
        onExplodeChange={(explode) => setState((s) => ({ ...s, explode }))}
        onToggleXRay={() => setState((s) => ({ ...s, xRayYoke: !s.xRayYoke }))}
        onToggleLabels={() => setState((s) => ({ ...s, showLabels: !s.showLabels }))}
        onToggleFlux={() => setState((s) => ({ ...s, showFlux: !s.showFlux }))}
        onToggleForceTorque={() =>
          setState((s) => ({ ...s, showForceTorque: !s.showForceTorque }))
        }
        onToggleBackEmf={() => setState((s) => ({ ...s, showBackEmf: !s.showBackEmf }))}
        onResetCamera={() => setResetCounter((c) => c + 1)}
      />
    </main>
  );
}
