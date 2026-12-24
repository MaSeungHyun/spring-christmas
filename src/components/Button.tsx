import type { ButtonHTMLAttributes, MouseEvent } from "react";
import { cn } from "@/lib/style";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** 켜고 끄는 버튼이 켜져 있는가. 넘기지 않으면 일반 버튼이다. */
  pressed?: boolean;
};

export default function Button({ pressed, className, type = "button", onClick, ...props }: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // 마우스로 누른 뒤에는 초점을 놓아, 스페이스바가 버튼 대신 점프에 쓰이게 한다.
    if (event.detail > 0) event.currentTarget.blur();
    onClick?.(event);
  };

  return (
    <button
      {...props}
      type={type}
      onClick={handleClick}
      aria-pressed={pressed}
      className={cn(
        "cursor-pointer rounded-full border border-line bg-surface-1/80 min-h-11 touch-manipulation px-4 py-2 text-sm text-text-secondary outline-none transition-colors",
        "hover:text-text-primary focus-visible:ring-2 focus-visible:ring-brand-primary",
        "disabled:cursor-default disabled:opacity-40",
        pressed && "border-brand-primary text-brand-primary hover:text-brand-primary",
        className,
      )}
    />
  );
}
