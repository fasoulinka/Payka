import type { ReactNode } from "react";

/** One consistent line-icon set (24px grid, 2px round strokes). Uses the text colour. */
const PATHS: Record<string, ReactNode> = {
  camera: (<><path d="M4 8h3l2-2h6l2 2h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>),
  mic: (<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>),
  stop: <rect x="7" y="7" width="10" height="10" rx="2" />,
  bills: (<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  pencil: (<><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3" /></>),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  users: (<><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19c.5-3 3-5 5.5-5s5 2 5.5 5" /><circle cx="17" cy="10" r="2.5" /><path d="M16 14.2c2.5 0 4.2 1.7 4.5 4.3" /></>),
  send: <path d="M21 4L3 11l7 3 3 7z M21 4L10 14" />,
  copy: (<><rect x="8" y="8" width="11" height="12" rx="2" /><path d="M5 16V6a2 2 0 0 1 2-2h8" /></>),
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  image: (<><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M5 17l5-5 4 4 2-2 3 3" /></>),
  back: <path d="M15 5l-7 7 7 7" />,
  bell: (<><path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" /></>),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
