export type CatVariant = "peeking" | "chef" | "eating" | "sleeping" | "black" | "nap";

const BASE = import.meta.env.BASE_URL;

export function CatSticker({
  variant,
  className = "h-16 w-16",
}: {
  variant: CatVariant;
  className?: string;
}) {
  return (
    <img
      src={`${BASE}cats/cat-${variant}.svg`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`pointer-events-none select-none object-contain drop-shadow-[0_6px_12px_rgba(45,30,18,0.12)] ${className}`}
    />
  );
}
