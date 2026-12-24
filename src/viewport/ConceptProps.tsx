import { Suspense } from "react";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { TREE_LIGHT_STEPS } from "@/constants/scene";
import ChristmasTree from "@/models/ChristmasTree";
import GiftBox from "@/models/GiftBox";
import Sori from "@/models/Sori";
import Usagi from "@/models/usagi/Usagi";
import { useCelebrationStore } from "@/stores/useCelebrationStore";
import { useSceneStore } from "@/stores/useSceneStore";
import type { Concept } from "@/types/scene";
import ModelErrorBoundary from "@/viewport/ModelErrorBoundary";

interface ConceptPropsProps {
  concept: Concept;
}

/** 모든 컨셉에 나오는 트리와 선물, 캐릭터를 그 컨셉의 자리에 놓는다. */
export default function ConceptProps({ concept }: ConceptPropsProps) {
  const celebrate = useCelebrationStore((state) => state.celebrate);
  const character = useSceneStore((state) => state.character);
  const litSteps = useSceneStore((state) => state.litSteps);
  const openedGifts = useSceneStore((state) => state.openedGifts);
  const openGift = useSceneStore((state) => state.openGift);
  const { tree, treeScale, gifts } = CONCEPT_SETTINGS[concept];

  return (
    <>
      <group position={tree} scale={treeScale}>
        <ChristmasTree litSteps={concept === "forest" ? litSteps : TREE_LIGHT_STEPS} />
      </group>
      {gifts.map(({ id, ...gift }) => (
        <GiftBox
          key={id}
          {...gift}
          opened={openedGifts.includes(id)}
          onOpen={concept === "room" ? () => openGift(id) : undefined}
        />
      ))}
      {character === "sori" ? (
        <Sori concept={concept} onClick={celebrate} />
      ) : (
        <ModelErrorBoundary>
          <Suspense fallback={null}>
            <Usagi concept={concept} onClick={celebrate} />
          </Suspense>
        </ModelErrorBoundary>
      )}
    </>
  );
}
