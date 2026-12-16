import type { ClayMaterial } from "@rakazo/core";
import { clayEyes, clayFur, clayShade, GUMMY_SHINE, gummyStops } from "@rakazo/core";
import type { ClayRamp } from "@rakazo/ui-tokens/clay";

type Special = Exclude<ClayMaterial, "clay">;

/** A body of fur or gummy, drawn where the clay body would be. */
export function ClayMaterialSkin({
  material,
  body,
  ramp,
  id,
  coat,
}: {
  material: Special;
  body: string;
  ramp: ClayRamp;
  id: string;
  coat: "fine" | "coarse" | "hand";
}) {
  if (material === "fuzz") {
    const fur = clayFur(body, ramp, coat);
    return (
      <g fill="none" strokeLinecap="round" strokeWidth={fur.width}>
        {/* The skin under the fur, smaller than the hairs reach. */}
        <path
          d={body}
          fill={ramp.deep}
          transform="translate(114 114) scale(.84) translate(-114 -114)"
        />
        {fur.strokes.map(({ d, color }, index) => (
          <path key={index} d={d} stroke={color} />
        ))}
      </g>
    );
  }
  const whole = coat === "fine";
  return (
    <>
      <defs>
        <radialGradient id={`gummy-${id}`} cx=".7" cy=".88" r=".95">
          {gummyStops(ramp).map((stop) => (
            <stop
              key={stop.offset}
              offset={stop.offset}
              stopColor={stop.color}
              stopOpacity={stop.opacity}
            />
          ))}
        </radialGradient>
        <clipPath id={`gummy-clip-${id}`}>
          <path d={body} />
        </clipPath>
        <filter id={`gummy-rim-${id}`}>
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id={`gummy-soft-${id}`}>
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <path d={body} fill={`url(#gummy-${id})`} />
      <g clipPath={`url(#gummy-clip-${id})`} fill="none">
        <path
          d={body}
          stroke={clayShade(ramp)}
          strokeOpacity=".3"
          strokeWidth="18"
          filter={`url(#gummy-rim-${id})`}
        />
        <path
          d={body}
          stroke={GUMMY_SHINE.color}
          strokeOpacity=".5"
          strokeWidth="5"
          filter={`url(#gummy-soft-${id})`}
        />
        {whole ? (
          <g
            fill={GUMMY_SHINE.color}
            fillOpacity=".28"
            stroke={GUMMY_SHINE.color}
            strokeOpacity=".5"
            strokeWidth="1.5"
          >
            {GUMMY_SHINE.bubbles.map((bubble) => (
              <circle key={bubble.cx} {...bubble} />
            ))}
          </g>
        ) : null}
        <path
          d={coat === "hand" ? GUMMY_SHINE.handArc : GUMMY_SHINE.arc}
          stroke={GUMMY_SHINE.color}
          strokeOpacity=".88"
          strokeWidth="13"
          strokeLinecap="round"
          filter={`url(#gummy-soft-${id})`}
        />
        {whole ? <circle {...GUMMY_SHINE.dot} fill={GUMMY_SHINE.color} opacity=".85" /> : null}
      </g>
    </>
  );
}

/** Open eyes that belong to the material, each with its wet spot. */
export function ClayMaterialEyes({
  material,
  ramp,
  size,
}: {
  material: Special;
  ramp: ClayRamp;
  size: number;
}) {
  const eyes = clayEyes(material, ramp, size);
  return [eyes.leftCx, eyes.rightCx].map((cx) => (
    <g key={cx}>
      <rect
        x={cx - eyes.width / 2}
        y={eyes.cy - eyes.height / 2}
        width={eyes.width}
        height={eyes.height}
        rx={eyes.width / 2}
        ry={material === "fuzz" ? eyes.height / 2 : undefined}
        fill={eyes.fill}
      />
      <circle
        cx={cx + eyes.glint.dx}
        cy={eyes.cy + eyes.glint.dy}
        r={eyes.glint.r}
        fill={GUMMY_SHINE.color}
        opacity=".9"
      />
    </g>
  ));
}
