import { useEffect } from "react";
import { pressJump, resetInput, setMoveInput } from "@/lib/player";

const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD"];

/** WASD로 걷고 스페이스바로 뛴다. 자판 배열이나 한글 입력 상태와 상관없이 글쇠의 자리로 읽는다. */
export function useKeyboardMovement() {
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const x = Number(held.has("KeyD")) - Number(held.has("KeyA"));
      const y = Number(held.has("KeyW")) - Number(held.has("KeyS"));
      const length = Math.hypot(x, y) || 1;
      setMoveInput(x / length, y / length);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (MOVE_KEYS.includes(event.code)) {
        held.add(event.code);
        apply();
        return;
      }
      // 글쇠로 고른 버튼에서는 스페이스바가 그 버튼을 누르는 데 쓰인다.
      if (event.code !== "Space" || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (!event.repeat) pressJump();
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (held.delete(event.code)) apply();
    };
    const handleBlur = () => {
      held.clear();
      resetInput();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
      resetInput();
    };
  }, []);
}
