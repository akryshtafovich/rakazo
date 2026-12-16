import { botLookWithShape, SHIPPED_BOT_AVATAR_SHAPE_KEYS } from "@rakazo/core";
import { ClayAvatar } from "../../clay/clay-avatar.js";
import { cn } from "../../lib/utils.js";

export function BotShapePreview({
  shapeIndex,
  color,
  selected,
  onClick,
}: {
  shapeIndex: number;
  color: string;
  selected?: boolean;
  onClick?: () => void;
}) {
  const key = SHIPPED_BOT_AVATAR_SHAPE_KEYS[shapeIndex % SHIPPED_BOT_AVATAR_SHAPE_KEYS.length];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={key}
      aria-pressed={selected ?? false}
      className={cn(
        "relative flex aspect-square w-full max-w-10 items-center justify-center rounded-xl outline-none transition-transform hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "ring-2 ring-foreground" : "",
      )}
    >
      <ClayAvatar color={botLookWithShape(color, shapeIndex)} identity="" size={30} />
    </button>
  );
}
