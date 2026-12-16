import { useLingui } from "@lingui/react/macro";
import type { BotAvatarSet } from "@rakazo/contracts";
import { botAvatarPhoto } from "@rakazo/contracts";
import type { AvatarEyes, AvatarMotionMode, ClayEyes, LogoAvatarActivity } from "@rakazo/core";
import {
  AVATAR_LID_CLOSE,
  AVATAR_MOTION_UNITS,
  AVATAR_TYPING_DOTS,
  avatarClip,
  avatarClock,
  avatarFrame,
  avatarLifeState,
  avatarPokeFrame,
  avatarRestingBlink,
  avatarSchedulePose,
  avatarThinkingDot,
  avatarWorkingDot,
  CLAY_STAGE_SIZE,
  clayBody,
  clayEyes,
  clayMaterial,
  clayRamp,
  GUMMY_SHINE,
  isRunWorking,
  SHIPPED_BOT_AVATAR_EYES,
  SHIPPED_BOT_AVATAR_VIEWBOX,
} from "@rakazo/core";
import { illustratedAvatar } from "@rakazo/core/illustrated-avatar";
import { clay } from "@rakazo/ui-tokens/clay";
import { memo, useId, useSyncExternalStore } from "react";
import { Image, Pressable, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";
import Svg, { Circle, G, Rect, SvgXml } from "react-native-svg";
import type { AvatarLife } from "../../lib/bots/avatar-life";
import { useAvatarOnScreen, useLife, usePoke, useSettling } from "../../lib/bots/avatar-life";
import { mobileLogoAvatarActivity } from "../../lib/bots/logo-avatar-activity";
import { useMobileTokens } from "../../lib/native/native";
import { ClaySkin } from "../clay/clay-skin";
import { NativeSymbol } from "../native/native-symbol";
import { ActivityDots } from "./activity-dots";

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How far (0–1) the face has turned into the typing dots, for a morph of 0–1. */
function morphGrow(morph: number): number {
  "worklet";
  const t = Math.min(Math.max(morph, 0), 1);
  return t * t * (3 - 2 * t);
}
/** The face shrinks until it is the size of the middle typing dot. */
const MORPH_SHRINK = 1 - (2 * AVATAR_TYPING_DOTS.radius) / AVATAR_MOTION_UNITS;
/** How many units wide a view box is. */
function viewBoxUnits(viewBox: string): number {
  return Number(viewBox.split(" ")[2]);
}

/** The avatar's flat frame right now, a tap poke included; a worklet. */
function liveFrame(life: AvatarLife) {
  "worklet";
  const now = life.seconds.value;
  const segments = life.schedule.value;
  const pose = avatarSchedulePose(segments, now);
  const frame = avatarFrame(pose, life.awake.value);
  if (life.awake.value < 1) {
    // Resting and Reduce Motion blinks: the authored blink times, with the resting blink.
    let shut = 0;
    for (const segment of segments) {
      if (!segment.clip || segment.start > now) continue;
      const clip = avatarClip(segment.clip);
      for (const blink of clip.blinks ?? [])
        shut = Math.max(
          shut,
          avatarRestingBlink(now - segment.start + (segment.offset ?? 0) - blink),
        );
    }
    frame.lid = Math.min(frame.lid, 1 - AVATAR_LID_CLOSE * shut);
  }
  const poke = life.poke.value;
  if (poke) {
    const extra = avatarPokeFrame(poke, life.pokeProgress.value);
    frame.rotate += extra.rotate;
    frame.translateY += extra.translateY;
    frame.scaleY *= extra.scaleY;
    frame.eyeY += extra.eyeY;
  }
  // The face shrinks into the middle typing dot while the bot writes.
  const grow = morphGrow(life.morph.value);
  frame.scaleX *= 1 - MORPH_SHRINK * grow;
  frame.scaleY *= 1 - MORPH_SHRINK * grow;
  return { frame, grow };
}

/** The body transform for an avatar `size` points wide. */
function useBodyStyle(life: AvatarLife, size: number) {
  return useAnimatedStyle(() => {
    const { frame, grow } = liveFrame(life);
    return {
      opacity: 1 - grow,
      transform: [
        { translateX: frame.translateX * size },
        { translateY: frame.translateY * size },
        { rotate: `${frame.rotate}deg` },
        { scaleX: frame.scaleX },
        { scaleY: frame.scaleY },
      ],
    };
  });
}

/** An eye's offset (motion units), its height and whether it shows. */
function eyeState(life: AvatarLife) {
  "worklet";
  const { frame, grow } = liveFrame(life);
  return { x: frame.eyeX, y: frame.eyeY, lid: frame.lid, hidden: grow >= 0.5 };
}

export interface BotAvatarProps {
  color: string;
  size?: number;
  status?: string;
  identity?: string;
  avatarSet?: BotAvatarSet;
  activity?: LogoAvatarActivity;
  muted?: boolean;
  motion?: AvatarMotionMode;
  composing?: boolean;
  pokeable?: boolean;
}

export function AvatarArtwork({ xml, size }: { xml: string; size: number }) {
  return <SvgXml xml={xml} width={size} height={size} />;
}

/** Missing set metadata deliberately preserves every existing avatar. */
export const BotAvatar = memo(function BotAvatar(props: BotAvatarProps) {
  const portrait = illustratedAvatar(props.avatarSet, props.color, props.identity || props.color);
  if (portrait) {
    const { size = 54, muted = false, status } = props;
    const writing = props.composing || props.activity === "writing";
    if (writing && props.motion === "running") return <ActivityDots typing size={size} />;
    return (
      <View style={{ width: size, height: size }}>
        <AvatarArtwork xml={portrait} size={size} />
        {isRunWorking(status) && !writing ? <WorkingDot size={size} muted={muted} /> : null}
        {muted ? <MutedBadge size={size} /> : null}
      </View>
    );
  }
  return <LiveBotAvatar {...props} />;
});

/** Adds what the bot is doing right now; a picture shows only the paper and the badges. */
function LiveBotAvatar({ activity, composing, ...props }: BotAvatarProps) {
  const live = useSyncExternalStore(
    mobileLogoAvatarActivity.subscribe,
    () => mobileLogoAvatarActivity.getActivity(props.identity ?? "", props.status),
    (): LogoAvatarActivity => "idle",
  );
  const shown = activity ?? live;
  return (
    <DrawnBotAvatar
      {...props}
      composing={composing || shown === "writing"}
      waiting={shown === "waiting"}
    />
  );
}

/** The paper in its hand: this bot waits for you. Rows say so in words too. */
function PaperNote({ size }: { size: number }) {
  const width = size * 0.44;
  const line = { height: 1.5, borderRadius: 1, backgroundColor: clay.paperInkMuted };
  return (
    <View
      style={{
        position: "absolute",
        right: -size * 0.1,
        bottom: -size * 0.06,
        width,
        height: width * 0.87,
        paddingHorizontal: width * 0.18,
        gap: width * 0.1,
        justifyContent: "center",
        borderRadius: width * 0.14,
        backgroundColor: clay.paper,
        transform: [{ rotate: "7deg" }],
      }}
    >
      <View style={line} />
      <View style={line} />
      <View style={[line, { width: "60%" }]} />
    </View>
  );
}

function WorkingDot({ size, muted }: { size: number; muted: boolean }) {
  const tokens = useMobileTokens();
  const { t } = useLingui();
  const dot = avatarWorkingDot(size);
  return (
    <View
      accessibilityLabel={t`Working`}
      style={{
        position: "absolute",
        right: muted ? undefined : dot.inset - dot.ring,
        left: muted ? dot.inset - dot.ring : undefined,
        bottom: dot.inset - dot.ring,
        width: dot.diameter + dot.ring * 2,
        height: dot.diameter + dot.ring * 2,
        borderRadius: size,
        borderWidth: dot.ring,
        borderColor: tokens.background,
        backgroundColor: tokens.workingDot,
      }}
    />
  );
}

function MutedBadge({ size }: { size: number }) {
  const tokens = useMobileTokens();
  const { t } = useLingui();
  return (
    <View
      accessible
      accessibilityLabel={t`Notifications silenced`}
      style={{
        position: "absolute",
        right: -2,
        bottom: -2,
        width: Math.max(14, Math.round(size * 0.34)),
        height: Math.max(14, Math.round(size * 0.34)),
        borderRadius: size,
        borderWidth: 2,
        borderColor: tokens.background,
        // Opaque under the translucent fill, so the avatar does not show through the bell.
        backgroundColor: tokens.background,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          borderRadius: size,
          backgroundColor: tokens.secondary,
        }}
      />
      <NativeSymbol
        ios="bell.slash.fill"
        android="notifications-off"
        size={Math.max(8, Math.round(size * 0.17))}
        color={tokens.foreground}
      />
    </View>
  );
}

function DrawnBotAvatar({
  color,
  avatarSet,
  size = 54,
  status,
  identity,
  muted = false,
  motion = "static",
  composing = false,
  pokeable = false,
  waiting = false,
}: {
  color: string;
  avatarSet?: BotAvatarSet;
  size?: number;
  status?: string;
  identity?: string;
  muted?: boolean;
  /**
   * How the avatar may move: still (the default), lazy (inbox rows, pinned chats and the chat
   * header: still at rest, moving while the bot is busy), live (the call card: also blinks at rest) or
   * running (the activity mark in a chat).
   */
  motion?: AvatarMotionMode;
  /**
   * The bot is writing its reply: a moving avatar turns into the typing dots, and no avatar
   * shows the working dot.
   */
  composing?: boolean;
  /** A tap plays a little reaction (the activity mark). */
  pokeable?: boolean;
  waiting?: boolean;
}) {
  const tokens = useMobileTokens();
  const state = avatarLifeState(status, composing);
  // The working dot marks a bot at work, not one writing its reply; a running avatar is
  // itself that sign, so it carries none.
  const isWorking = isRunWorking(status) && !composing && motion !== "running";
  const photo = botAvatarPhoto(color);
  const fillColor = clayRamp(color, identity || color).main;
  const onScreen = useAvatarOnScreen();
  const reducedMotion = useReducedMotion();
  const settling = useSettling(state);
  const clock = avatarClock({
    mode: motion,
    onScreen,
    hasEyes: !photo,
    size,
    state,
    settling,
    reducedMotion,
  });
  const life = useLife(state, clock, size, motion, identity || color);
  const poke = usePoke(life, pokeable && clock === "running");
  const bodyStyle = useBodyStyle(life, size);
  const picture = photo ? (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        // A plain circle holds the photo's place while it loads, or if it fails to.
        backgroundColor: tokens.secondary,
      }}
    >
      <Image source={{ uri: photo }} style={{ width: size, height: size }} />
    </View>
  ) : (
    <ClayBody
      color={color}
      identity={identity || color}
      avatarSet={avatarSet}
      size={size}
      life={life}
      bodyStyle={bodyStyle}
    />
  );
  const avatar = (
    <View style={{ width: size, height: size }}>
      {picture}
      {!photo && clock !== "still" ? (
        <ThinkingDots color={fillColor} size={size} life={life} />
      ) : null}
      {isWorking ? <WorkingDot size={size} muted={muted} /> : null}
      {muted ? <MutedBadge size={size} /> : null}
      {waiting && !muted && size >= 24 ? <PaperNote size={size} /> : null}
    </View>
  );
  // A tap is a little toy, not an action, so it stays out of the accessibility tree.
  return pokeable ? (
    <Pressable accessible={false} onPress={poke}>
      {avatar}
    </Pressable>
  ) : (
    avatar
  );
}

/** The three typing dots a writing bot's avatar turns into; the middle one is its body. */
function ThinkingDots({ color, size, life }: { color: string; size: number; life: AvatarLife }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", width: size, height: size }}>
      <Dot slot={0} color={color} size={size} life={life} />
      <Dot slot={1} color={color} size={size} life={life} />
      <Dot slot={2} color={color} size={size} life={life} />
    </View>
  );
}

function Dot({
  slot,
  color,
  size,
  life,
}: {
  slot: 0 | 1 | 2;
  color: string;
  size: number;
  life: AvatarLife;
}) {
  const style = useAnimatedStyle(() => {
    const dot = avatarThinkingDot(slot, life.seconds.value, life.morph.value);
    const unit = size / AVATAR_MOTION_UNITS;
    const radius = dot.radius * unit;
    return {
      opacity: dot.opacity,
      width: radius * 2,
      height: radius * 2,
      borderRadius: radius,
      left: size / 2 + dot.x * unit - radius,
      top: size / 2 + dot.y * unit - radius,
    };
  });
  return <Animated.View style={[{ position: "absolute", backgroundColor: color }, style]} />;
}

type BodyStyle = ReturnType<typeof useAnimatedStyle>;

/** Bar eyes' live props: motion offsets scaled to the view box, closing about their centre. */
function useBarEyes(eyes: AvatarEyes, viewBox: string, life: AvatarLife) {
  const scale = viewBoxUnits(viewBox) / AVATAR_MOTION_UNITS;
  const eyeProps = (cx: number) => () => {
    "worklet";
    const state = eyeState(life);
    const height = state.hidden ? 0 : eyes.height * state.lid;
    return {
      x: cx - eyes.width / 2 + state.x * scale,
      y: eyes.cy - height / 2 + state.y * scale,
      height,
    };
  };
  return [useAnimatedProps(eyeProps(eyes.leftCx)), useAnimatedProps(eyeProps(eyes.rightCx))];
}

/** The wet spot on each eye: it moves with the eye, and goes while the eye is shut. */
function Glints({ eyes, life }: { eyes: ClayEyes; life: AvatarLife }) {
  const scale = viewBoxUnits(SHIPPED_BOT_AVATAR_VIEWBOX) / AVATAR_MOTION_UNITS;
  const { dx, dy, r } = eyes.glint;
  const { cy } = eyes;
  const glintProps = (cx: number) => () => {
    "worklet";
    const state = eyeState(life);
    return {
      cx: cx + dx + state.x * scale,
      cy: cy + dy + state.y * scale,
      opacity: state.hidden || state.lid < 0.7 ? 0 : 0.9,
    };
  };
  const left = useAnimatedProps(glintProps(eyes.leftCx));
  const right = useAnimatedProps(glintProps(eyes.rightCx));
  return (
    <G fill={GUMMY_SHINE.color}>
      <AnimatedCircle animatedProps={left} r={r} />
      <AnimatedCircle animatedProps={right} r={r} />
    </G>
  );
}

/** The bot in its clay. */
function ClayBody({
  color,
  identity,
  avatarSet,
  size,
  life,
  bodyStyle,
}: {
  color: string;
  identity: string;
  avatarSet?: BotAvatarSet;
  size: number;
  life: AvatarLife;
  bodyStyle: BodyStyle;
}) {
  const gradient = `clay-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const material = clayMaterial(avatarSet);
  const special = material === "clay" ? null : clayEyes(material, clayRamp(color, identity), size);
  const eyes = special ?? SHIPPED_BOT_AVATAR_EYES;
  const [leftEye, rightEye] = useBarEyes(eyes, SHIPPED_BOT_AVATAR_VIEWBOX, life);
  return (
    <Animated.View style={[{ width: size, height: size }, bodyStyle]}>
      <Svg width={size} height={size} viewBox={SHIPPED_BOT_AVATAR_VIEWBOX}>
        <ClaySkin
          id={gradient}
          color={color}
          identity={identity}
          avatarSet={avatarSet}
          body={clayBody(color, identity)}
          coat={size >= CLAY_STAGE_SIZE ? "fine" : "coarse"}
        />
        <G fill={special?.fill ?? clay.eye}>
          <AnimatedRect animatedProps={leftEye} width={eyes.width} rx={eyes.width / 2} />
          <AnimatedRect animatedProps={rightEye} width={eyes.width} rx={eyes.width / 2} />
        </G>
        {special ? <Glints eyes={special} life={life} /> : null}
      </Svg>
    </Animated.View>
  );
}
