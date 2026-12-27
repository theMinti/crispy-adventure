declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Scene } from 'three';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    configuration: { aoSamples: number; aoRadius: number; denoiseSamples: number; denoiseRadius: number; denoiseIterations: number; distanceFalloff: number; intensity: number; halfRes: boolean; color: Color; gammaCorrection: boolean; transparencyAware: boolean; depthMips: boolean };
    autoDetectTransparency: boolean;
    setQualityMode(m: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
  }
}
