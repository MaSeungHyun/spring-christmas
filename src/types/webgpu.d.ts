/** TypeScript의 DOM 타입에 아직 없는 WebGPU 상수. */
declare const GPUBufferUsage: { readonly STORAGE: number; readonly UNIFORM: number; readonly COPY_DST: number };
declare const GPUShaderStage: { readonly COMPUTE: number };

interface HTMLCanvasElement {
  getContext(contextId: "webgpu"): GPUCanvasContext | null;
}
