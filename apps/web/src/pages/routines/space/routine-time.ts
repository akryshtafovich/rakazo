import { useLingui } from "@lingui/react/macro";
import { useSpaceBots } from "./routines-data";

const WEEK = 6 * 86_400_000;

/** Dates and times as the owner reads them: their language, their time zone. */
export function useRoutineTime() {
  const { i18n } = useLingui();
  const { timezone } = useSpaceBots();
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.locale, { timeZone: timezone, ...options }).format(new Date(iso));
  const clock = { hour: "numeric", minute: "2-digit" } as const;
  return {
    /** "8:30" */
    time: (iso: string) => format(iso, clock),
    /** "Fri, Dec 18, 8:30" */
    dayTime: (iso: string) =>
      format(iso, { weekday: "short", month: "short", day: "numeric", ...clock }),
    /** "Friday, December 18, 8:30" */
    longDayTime: (iso: string) =>
      format(iso, { weekday: "long", month: "long", day: "numeric", ...clock }),
    /** "December 25" */
    day: (iso: string) => format(iso, { month: "long", day: "numeric" }),
    /** A coming run: "Monday 8:30" within the week, else "January 4, 8:30". */
    next: (iso: string, now = Date.now()) =>
      Date.parse(iso) - now < WEEK
        ? format(iso, { weekday: "long", ...clock })
        : format(iso, { month: "long", day: "numeric", ...clock }),
  };
}
