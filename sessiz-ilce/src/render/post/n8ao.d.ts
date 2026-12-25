// n8ao paketinde tip dosyası yok; kullandığımız kadarı.
declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Scene } from 'three';
  export interface N8AOConfiguration {
    aoSamples: number; aoRadius: number; denoiseSamples: number; denoiseRadius: number; distanceFalloff: number; intensity: number;
    denoiseIterations: number; renderMode: number; color: Color; gammaCorrection: boolean; screenSpaceRadius: boolean; halfRes: boolean;
    colorMultiply: boolean; transparencyAware: boolean; accumulate: boolean; neuralDenoise: boolean; depthMips: boolean;
  }
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    configuration: N8AOConfiguration; autoDetectTransparency: boolean;
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
  }
}
