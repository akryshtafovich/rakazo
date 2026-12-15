import { SectionHeading } from "@rakazo/ui-web";
import type { ReactNode } from "react";

export function FileSheet({ label, large }: { label: string; large?: boolean }) {
  return (
    <span
      className={`grid place-items-end justify-center rounded-md border border-(--page-icon-edge) bg-(--page-icon-sheet) pb-2 text-caption font-semibold text-muted-foreground ${large ? "h-28 w-21" : "h-19 w-14.5"}`}
    >
      {label}
    </span>
  );
}

export function FileIcon({ mimeType, small }: { mimeType: string; small?: boolean }) {
  const size = small ? 12 : 16;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {mimeType === "text/html" ? (
        <>
          <polyline points="8 6 2 12 8 18" />
          <polyline points="16 6 22 12 16 18" />
        </>
      ) : (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </>
      )}
    </svg>
  );
}

export function DetailsHeading({
  icon,
  name,
  detail,
}: {
  icon: ReactNode;
  name: string;
  detail?: string;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      {icon}
      <SectionHeading as="h2" variant="heading" className="mt-5 max-w-full wrap-anywhere">
        {name}
      </SectionHeading>
      {detail ? <p className="text-body-sm text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

export function Facts({ facts }: { facts: [label: string, value: string][] }) {
  return (
    <dl className="divide-y divide-border border-y border-border text-body-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 truncate text-foreground" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
