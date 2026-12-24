import { useEffect, useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { HalfFloatType, Vector2, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GACHA_BLOOM } from "@/grok/constants/gachaScene";

/** /grok 전용 저강도 블룸. 별·전구·캡슐 개봉 광선만 은은하게 빛나게 한다. */
export default function GachaBloom() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);

  const composer = useMemo(() => {
    const initialWidth = Math.max(1, Math.floor(size.width * dpr));
    const initialHeight = Math.max(1, Math.floor(size.height * dpr));
    const target = new WebGLRenderTarget(initialWidth, initialHeight, { type: HalfFloatType, samples: 4 });
    const result = new EffectComposer(gl, target);
    result.setPixelRatio(dpr);
    result.setSize(size.width, size.height);
    result.addPass(new RenderPass(scene, camera));
    result.addPass(
      new UnrealBloomPass(
        new Vector2(initialWidth, initialHeight),
        GACHA_BLOOM.strength,
        GACHA_BLOOM.radius,
        GACHA_BLOOM.threshold,
      ),
    );
    result.addPass(new OutputPass());
    return result;
    // size/dpr 변경은 아래 useLayoutEffect에서 리사이즈만 수행한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useLayoutEffect(() => {
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
  }, [composer, dpr, size]);

  useEffect(
    () => () => {
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
    },
    [composer],
  );

  useFrame((_, delta) => composer.render(delta), 1);

  return null;
}
