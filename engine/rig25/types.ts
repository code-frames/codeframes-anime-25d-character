// 2.5D character rig (MIT, Code Frames): the data written by tools/rig_build.py into characters/<name>/rig.json.
// The full format is described in references/rig-format.md.
export type V2 = [number, number];

export type PartRole =
  | 'arm' | 'armUpper' | 'armInk' | 'armCap' | 'armCrease' | 'armFore' | 'hand' | 'grip' | 'pendant' | 'blush'
  | 'eyeWhite' | 'iris' | 'highlight' | 'star' | 'lashLower' | 'lashUpper' | 'eyeClosed' | 'eyeSmile'
  | 'mouthCavity' | 'mouthTeeth' | 'mouthTongue' | 'mouthClosed' | 'brow';

export type MaskChannel = 'R' | 'G' | 'B' | 'A';

export type RigPart = {
  id: string;
  src: string;                                 // path under the rig folder
  group: 'body' | 'head' | 'armR' | 'armL' | 'grip';   // grip: placed by the scene, not by the body
  depth: number;                               // head-turn parallax
  depthRamp?: V2;                              // depth fades from 0.1 at y0 to `depth` at y1 (hair)
  mesh: [number, number];                      // grid columns, rows
  bounds: [number, number, number, number];    // x, y, w, h on the model canvas
  role?: PartRole;
  mask?: MaskChannel;                          // writes its alpha into this mask channel
  clip?: MaskChannel;                          // is clipped by this mask channel
  bend?: V2;                                   // [y where it starts to bend, y of the tip]
  bendPivot?: V2;
  phys?: string;                               // key into Rig.physics
  pivot?: V2;                                  // arms: shoulder
  hand?: number;                               // hand pose index (handR param picks one)
  alpha?: number;
};

export type PhysCfg = {f: number; z: number; gain: number; grav: number; max: number};

export type Landmarks = {
  headCenter: V2; headRadius: V2; neckPivot: V2; hipPivot: V2;
  chestTop: number; chestBottom: number;
  eyeR: V2; eyeL: V2; lidMeetY: number; mouth: V2;
  shoulderR: V2; shoulderL: V2;
  elbowR?: V2; wristR?: V2;                    // only for a jointed right arm (armUpper / armFore / hand parts)
  waist?: number;                              // y of the waist: where the scene stands the character
};

export type Rig = {
  modelName: string;
  canvas: V2;
  landmarks: Landmarks;
  physics: Record<string, PhysCfg>;
  parts: RigPart[];
};
