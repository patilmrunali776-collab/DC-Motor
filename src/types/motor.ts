export type MotorPartId =
  | 'yoke'
  | 'northPole'
  | 'southPole'
  | 'fieldWindings'
  | 'shaft'
  | 'armatureCore'
  | 'armatureWindings'
  | 'commutator'
  | 'brushes';

export interface MotorPartMeta {
  id: MotorPartId;
  label: string;
  /** Default anchor position [x, y, z] in local motor space before explode offset */
  anchor: [number, number, number];
  /** Exploded offset [x, y, z] multiplied by explode factor (0..1) */
  explodeOffset: [number, number, number];
}

export const MOTOR_PARTS: Record<MotorPartId, MotorPartMeta> = {
  yoke: {
    id: 'yoke',
    label: 'Outer Yoke',
    anchor: [0, 2.28, -0.15],
    explodeOffset: [0, 0, -2.75],
  },
  northPole: {
    id: 'northPole',
    label: 'Pole Shoe',
    anchor: [-1.55, 0.95, -0.18],
    explodeOffset: [-0.55, 0, -1.45],
  },
  southPole: {
    id: 'southPole',
    label: 'Pole Shoe',
    anchor: [1.55, 0.95, -0.18],
    explodeOffset: [0.55, 0, -1.45],
  },
  fieldWindings: {
    id: 'fieldWindings',
    label: 'Field Windings',
    anchor: [-1.62, -1.05, -0.18],
    explodeOffset: [-0.95, 0, -0.55],
  },
  shaft: {
    id: 'shaft',
    label: 'Steel Shaft',
    anchor: [0, 0.25, 2.35],
    explodeOffset: [0, 0, 3.55],
  },
  armatureCore: {
    id: 'armatureCore',
    label: 'Armature Core',
    anchor: [0, 1.05, -0.18],
    explodeOffset: [0, 0, 0.45],
  },
  armatureWindings: {
    id: 'armatureWindings',
    label: 'Armature Coils',
    anchor: [0, -1.05, 0.65],
    explodeOffset: [0, 0, 1.48],
  },
  commutator: {
    id: 'commutator',
    label: 'Commutator',
    anchor: [0, 0.65, 1.18],
    explodeOffset: [0, 0, 2.35],
  },
  brushes: {
    id: 'brushes',
    label: 'Carbon Brushes',
    anchor: [0.95, 0.42, 1.18],
    explodeOffset: [0, 0, 2.95],
  },
};

export interface MotorVisualizerState {
  isPlaying: boolean;
  /** Normalized speed 0.05 (slow-mo) to 1.0 (full speed) */
  speed: number;
  /** Exploded view separation 0..1 */
  explode: number;
  xRayYoke: boolean;
  showLabels: boolean;
  showFlux: boolean;
  showForceTorque: boolean;
  showBackEmf: boolean;
  selectedPart: MotorPartId | null;
}
