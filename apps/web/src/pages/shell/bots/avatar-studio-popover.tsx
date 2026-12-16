import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { BotAvatarSet } from "@rakazo/contracts";
import { isIllustratedSet, parseWardrobe } from "@rakazo/contracts";
import {
  botLookState,
  botLookWithColor,
  botLookWithShape,
  clayShapeIndex,
  SHIPPED_BOT_AVATAR_SHAPE_KEYS,
} from "@rakazo/core";
import { wardrobeChoices } from "@rakazo/core/illustrated-avatar";
import { avatarLabel, wardrobeSummaryLabel } from "@rakazo/i18n/avatar-label";
import {
  BOT_COLORS,
  BotAvatar,
  clayVars,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Disclosure,
  defaultBotAvatarValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@rakazo/ui-web";
import { BotShapePreview } from "@rakazo/ui-web/components/ui/bot-shape-preview";
import { Button } from "@rakazo/ui-web/components/ui/button";
import { Check, Pencil, Sparkles, Upload, X } from "lucide-react";
import type { ClipboardEvent, DragEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import { AvatarPackPicker, CustomAvatarAction } from "./avatar-pack-picker";

/** The shape grid and color row for a bot's look. `isNew` folds what a first look can do without. */
export function BotLookPicker({
  value,
  identity,
  isNew = false,
  avatarSet = "organic",
  onAvatarSetChange,
  onGenerate,
  onChange,
}: {
  value: string;
  identity?: string;
  isNew?: boolean;
  avatarSet?: BotAvatarSet;
  onGenerate?: () => void;
  onAvatarSetChange?: (set: BotAvatarSet, value: string) => void;
  onChange: (value: string) => void;
}) {
  const { photo, color: currentColor } = botLookState(value);
  const clay = !isIllustratedSet(avatarSet);
  const shape = photo ? null : clayShapeIndex(value, identity ?? "");
  const wardrobe = wardrobeChoices(avatarSet, value, identity ?? "");
  const wardrobeSummary = wardrobeSummaryLabel(avatarSet);

  return (
    <div className="space-y-4">
      {/* Only one bot's own editor overrides the account's set; a new bot takes the default. */}
      {onAvatarSetChange ? (
        <div className="flex items-center justify-between text-label">
          <Trans>Icon set</Trans>
          <AvatarPackPicker
            label={t`Icon set`}
            value={avatarSet}
            onChange={(next) =>
              onAvatarSetChange(next, parseWardrobe(value) ? value : defaultBotAvatarValue(value))
            }
          >
            {onGenerate ? (
              <CustomAvatarAction onClick={onGenerate}>
                <Trans>Generate a portrait</Trans>
              </CustomAvatarAction>
            ) : null}
          </AvatarPackPicker>
        </div>
      ) : null}
      {clay ? (
        <div>
          <div className="mb-2 text-label text-muted-foreground">
            <Trans>Shape</Trans>
          </div>
          <div className="-mx-1 grid max-w-84 grid-cols-8">
            {SHIPPED_BOT_AVATAR_SHAPE_KEYS.map((key, index) => (
              <BotShapePreview
                key={key}
                shapeIndex={index}
                color={currentColor}
                avatarSet={avatarSet}
                selected={shape === index}
                onClick={() => {
                  if (shape !== index) onChange(botLookWithShape(currentColor, index));
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <div className="mb-2 text-label text-muted-foreground">
          <Trans>Color</Trans>
        </div>
        <div className="flex flex-wrap gap-x-3.5 gap-y-3 pl-0.5">
          {BOT_COLORS.map((color) => {
            const selected = currentColor.toLowerCase() === color.toLowerCase() && !photo;
            return (
              <button
                key={color}
                type="button"
                onClick={() => onChange(botLookWithColor(value, color))}
                aria-label={t`Color ${color}`}
                aria-pressed={selected}
                className={cn(
                  "size-6 rounded-full outline-none transition-transform hover:scale-110 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring",
                  clay &&
                    "bg-[radial-gradient(circle_at_34%_22%,var(--clay-light),var(--clay-main)_55%,var(--clay-deep))]",
                  selected ? "ring-2 ring-foreground ring-offset-3 ring-offset-dialog" : "",
                )}
                style={clay ? clayVars(color, "") : { backgroundColor: color }}
              />
            );
          })}
        </div>
      </div>
      {wardrobe.length > 0 ? (
        <Disclosure
          defaultOpen={!isNew}
          summary={wardrobeSummary}
          summaryClassName="text-caption text-muted-foreground"
          contentClassName="mt-3 space-y-4"
        >
          {wardrobe.map(({ key, items }) => (
            <div key={key}>
              {wardrobe.length > 1 ? (
                <div className="mb-1 text-caption text-muted-foreground">{avatarLabel(key)}</div>
              ) : null}
              <div className="grid grid-cols-7 gap-1">
                {items.map((option) => (
                  <button
                    key={option.item}
                    type="button"
                    title={avatarLabel(option.item, key)}
                    aria-label={avatarLabel(option.item, key)}
                    aria-pressed={option.selected}
                    className="grid aspect-square place-items-center rounded-lg bg-secondary/50 hover:bg-accent aria-pressed:bg-secondary aria-pressed:ring-1 aria-pressed:ring-foreground"
                    onClick={option.selected ? undefined : () => onChange(option.value)}
                  >
                    <img
                      width={33}
                      height={33}
                      alt=""
                      src={`data:image/svg+xml,${encodeURIComponent(option.art)}`}
                    />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Disclosure>
      ) : null}
    </div>
  );
}

export interface AvatarStudioPopoverProps {
  value: string;
  identity?: string;
  status?: string;
  avatarSet?: BotAvatarSet;
  size?: number;
  onChange: (value: string, avatarSet?: BotAvatarSet) => void;
  disabled?: boolean;
  /** Lies over an avatar drawn elsewhere, which this then only opens. */
  className?: string;
  children?: ReactNode;
  /** Asks the bot for pictures of itself in its chat; offered when its bots can make images. */
  onGenerate?: () => void;
}

export function AvatarStudioPopover({
  value,
  identity,
  status,
  avatarSet = "organic",
  size = 72,
  onChange,
  disabled = false,
  className,
  children,
  onGenerate,
}: AvatarStudioPopoverProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"bot" | "upload">("bot");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function generatePortrait() {
    setOpen(false);
    onGenerate?.();
  }

  function restoreDefaultAvatar() {
    const next = defaultBotAvatarValue(value);
    if (next !== value) onChange(next);
  }

  function processImageFile(file: File) {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const targetSize = 256;
        canvas.width = targetSize;
        canvas.height = targetSize;
        if (!ctx) return;

        ctx.beginPath();
        ctx.arc(targetSize / 2, targetSize / 2, targetSize / 2, 0, Math.PI * 2);
        ctx.clip();

        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

        onChange(canvas.toDataURL("image/webp", 0.9));
        setOpen(false);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processImageFile(file);
  }

  function handlePaste(event: ClipboardEvent<HTMLButtonElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item?.type.startsWith("image/")) continue;
      const file = item.getAsFile();
      if (file) {
        processImageFile(file);
        break;
      }
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "group relative cursor-pointer rounded-2xl outline-none transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        aria-label={t`Customize bot avatar`}
        data-testid="avatar-studio-trigger"
      >
        {children ?? (
          <BotAvatar
            color={value}
            identity={identity}
            size={size}
            status={status}
            avatarSet={avatarSet}
          />
        )}
        <div className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border-2 border-background bg-secondary text-foreground shadow-md opacity-0 transition group-hover:scale-110 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
          <Pencil size={12} strokeWidth={2.2} />
        </div>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[90dvh] overflow-y-auto w-[380px] max-w-full gap-4 rounded-3xl p-5 sm:max-w-[380px]"
          data-testid="avatar-studio"
        >
          <DialogHeader className="flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-body font-semibold tracking-tight">
              <Trans>Avatar Studio</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>Choose a bot shape, color, or upload an image</Trans>
            </DialogDescription>
            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full text-muted-foreground"
              aria-label={t`Close`}
            >
              <X size={16} />
            </Button>
          </DialogHeader>

          <div className="flex flex-col items-center justify-center py-2">
            <BotAvatar
              color={value}
              identity={identity}
              size={92}
              status={status}
              avatarSet={avatarSet}
            />
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(next) => setActiveTab(next as "bot" | "upload")}
            className="gap-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-1">
              <TabsList className="rounded-full">
                <TabsTrigger value="bot" className="rounded-full px-3 text-label">
                  <Trans>Bot</Trans>
                </TabsTrigger>
                <TabsTrigger value="upload" className="rounded-full px-3 text-label">
                  <Trans>Upload</Trans>
                </TabsTrigger>
              </TabsList>

              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={restoreDefaultAvatar}
                className="text-label text-muted-foreground"
              >
                <Trans>Reset</Trans>
              </Button>
            </div>

            <TabsContent value="bot" className="pt-1" data-testid="avatar-studio-bot-tab">
              <BotLookPicker
                value={value}
                identity={identity}
                avatarSet={avatarSet}
                onChange={(next) => onChange(next)}
                onGenerate={onGenerate && generatePortrait}
                onAvatarSetChange={(set, next) => onChange(next, set)}
              />
            </TabsContent>
            <TabsContent value="upload">
              <button
                type="button"
                aria-label={t`Image upload area`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onPaste={handlePaste}
                onClick={() => fileInputRef.current?.click()}
                className={`flex w-full flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
                  dragOver
                    ? "border-primary bg-primary/10"
                    : "border-border bg-muted hover:border-foreground/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) processImageFile(file);
                  }}
                />
                <div className="mb-2 grid size-10 place-items-center rounded-full bg-secondary text-muted-foreground">
                  <Upload size={18} strokeWidth={1.8} />
                </div>
                <p className="text-body-sm font-medium text-muted-foreground">
                  <Trans>Drag, drop, or paste an image</Trans>
                </p>
                <span className="mt-3 rounded-lg bg-secondary px-3 py-1.5 text-label font-medium text-foreground">
                  <Trans>Choose file</Trans>
                </span>
              </button>
            </TabsContent>
          </Tabs>

          <DialogFooter className="border-border sm:justify-end">
            {activeTab === "upload" && onGenerate ? (
              <Button variant="ghost" size="sm" type="button" onClick={generatePortrait}>
                <Sparkles size={14} />
                <Trans>Generate</Trans>
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" type="button" onClick={() => setOpen(false)}>
              <Check size={14} />
              <Trans>Done</Trans>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
