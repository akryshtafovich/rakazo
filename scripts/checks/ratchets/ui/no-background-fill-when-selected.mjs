export const message =
  "`background` is darker than a `muted` track in both themes, so a selected item filled with it looks sunken. Use `bg-secondary`, or the shared Tabs or segmented Toggle.";

export const include = ["apps/web/src/**/*.{ts,tsx}", "packages/ui-web/src/**/*.{ts,tsx}"];

export const exclude = ["**/*.{test,spec}.*"];

export const pattern =
  /(?<!dark:)\b(?:aria-(?:pressed|checked|selected)|data-(?:active|pressed|checked|selected)|has-checked):bg-background\b/g;
