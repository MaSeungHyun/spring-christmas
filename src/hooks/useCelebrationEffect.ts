import { useEffect, useRef } from "react";
import { useCelebrationStore } from "@/stores/useCelebrationStore";

/** 축하할 때마다 부른다. 장면이 새로 나타난 것만으로는 부르지 않는다. */
export function useCelebrationEffect(onCelebrate: () => void) {
  const callbackRef = useRef(onCelebrate);

  useEffect(() => {
    callbackRef.current = onCelebrate;
  }, [onCelebrate]);

  useEffect(
    () =>
      useCelebrationStore.subscribe((state, previous) => {
        if (state.count !== previous.count) callbackRef.current();
      }),
    [],
  );
}
