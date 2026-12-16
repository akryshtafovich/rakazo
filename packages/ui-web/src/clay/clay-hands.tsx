import type { BotAvatarSet } from "@rakazo/contracts";
import { CLAY_HAND_BODY, clayMaterial, clayRamp, SHIPPED_BOT_AVATAR_VIEWBOX } from "@rakazo/core";
import { useId } from "react";
import { ClayMaterialSkin } from "./clay-material-skin.js";

/** The two hands a big character puts over an edge it holds, made of what the bot is made of. */
export function ClayHands({
  color,
  identity,
  avatarSet,
}: {
  color?: string;
  identity: string;
  avatarSet?: BotAvatarSet;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const material = clayMaterial(avatarSet);
  return ["start", "end"].map((side) => (
    <i key={side} className="clay-hand" data-material={material} aria-hidden="true">
      {material === "clay" ? null : (
        <svg viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
          <ClayMaterialSkin
            material={material}
            body={CLAY_HAND_BODY}
            ramp={clayRamp(color, identity)}
            id={`${id}-${side}`}
            coat="hand"
          />
        </svg>
      )}
    </i>
  ));
}
