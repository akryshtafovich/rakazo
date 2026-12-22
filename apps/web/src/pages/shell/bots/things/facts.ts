import { i18n } from "@lingui/core";

/** What a thing is now, as one line: the facts that hold, listed the way the language lists them. */
export function factLine(facts: readonly (string | false | null | undefined)[]): string {
  const locale = i18n.locale || "en";
  const line = new Intl.ListFormat(locale, { type: "unit" }).format(
    facts.filter((fact): fact is string => Boolean(fact)),
  );
  return line.charAt(0).toLocaleUpperCase(locale) + line.slice(1);
}
