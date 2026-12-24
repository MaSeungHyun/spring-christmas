import { useProgress } from "@react-three/drei";

export default function LoadingNotice() {
  const active = useProgress((state) => state.active);
  const failed = useProgress((state) => state.errors.length > 0);

  if (failed) return <p role="alert">캐릭터를 불러오지 못했어요. 새로고침해 주세요.</p>;
  if (active) return <p role="status">캐릭터를 불러오는 중…</p>;
  return null;
}
