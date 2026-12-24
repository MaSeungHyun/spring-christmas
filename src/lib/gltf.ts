import type { WebGLRenderer } from "three";
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

let ktx2Loader: KTX2Loader | null = null;

/** 압축한 메시(meshopt)와 GPU가 바로 읽는 텍스처(KTX2)를 읽을 수 있게 한다. */
export function setupGltfLoader(loader: GLTFLoader, gl: WebGLRenderer) {
  // 기기가 지원하는 텍스처 형식은 처음 한 번만 알아본다.
  ktx2Loader ??= new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(gl);
  loader.setKTX2Loader(ktx2Loader);
  loader.setMeshoptDecoder(MeshoptDecoder);
}
