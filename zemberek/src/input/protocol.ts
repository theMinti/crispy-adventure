// İşçi ↔ ana iş parçacığı iletileri. El başına STRIDE sayı: [sağ mı 0/1, güven, 21×(x,y) görüntü 0..1, 21×(x,y,z) metre]
export const MAX_HANDS = 2, STRIDE = 2 + 42 + 63;
export type ToWorker = { k: 'init'; js: string; wasm: string; model: string; /** sınama: tek seçenek dene */ only?: 'GPU' | 'CPU' } | { k: 'frame'; t: number; bmp: ImageBitmap; buf: Float32Array };
export type FromWorker = { k: 'progress'; p: number; label: string } | { k: 'ready'; delegate: 'GPU' | 'CPU'; ms: number } | { k: 'error'; fatal: boolean; msg: string } | { k: 'hands'; t: number; n: number; buf: Float32Array; ms: number };
