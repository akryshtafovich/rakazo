import { eyeFill, parseBotAvatar } from "@rakazo/ui-web";

/** A bot's folder has its color and eyes, a `plain` one inside it the color only; others are gray. */
export function FolderIcon({
  color,
  plain,
  className,
}: {
  color: string | null;
  plain?: boolean;
  className?: string;
}) {
  const body = color === null ? null : parseBotAvatar(color).color;
  const fill = body ?? "var(--page-icon-line)";
  return (
    <svg aria-hidden="true" viewBox="0 0 96 78" className={className}>
      <path
        d="M6 8a7 7 0 0 1 7-7h21c3 0 5 1 7 3l5 5h37a7 7 0 0 1 7 7v20H6z"
        style={{ fill: `color-mix(in srgb, ${fill} 72%, black)` }}
      />
      <rect x="3" y="17" width="90" height="59" rx="8" style={{ fill }} />
      {body === null || plain ? null : (
        <g className={eyeFill(body)}>
          <rect x="38" y="39" width="6" height="13" rx="3" />
          <rect x="52" y="39" width="6" height="13" rx="3" />
        </g>
      )}
    </svg>
  );
}
