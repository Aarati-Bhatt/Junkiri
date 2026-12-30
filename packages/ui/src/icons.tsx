// Simple line icons, drawn for Junkiri (24px grid, 1.75 stroke, currentColor).
// Always shown next to a word, never alone.

const PATHS = {
  plus: "M12 5v14M5 12h14",
  handover: "M3 8.5 12 4l9 4.5v7L12 20l-9-4.5v-7ZM3 8.5l9 4.5 9-4.5M12 13v7",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.6-4.6",
  check: "m5 12.5 4.5 4.5L19 7.5",
  offline: "M3 3l18 18M8.5 16.5a4.5 4.5 0 0 1 7 0M5 12.6a10 10 0 0 1 3.2-2.1M16 10.6a10 10 0 0 1 3 2M2 8.8a14.5 14.5 0 0 1 4-2.4M12 6a14.5 14.5 0 0 1 10 2.8M12 20h.01",
  sync: "M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0",
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  alert: "M12 8v5M12 16.5h.01M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  minus: "M5 12h14",
  chevron: "m9 5 7 7-7 7",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h9",
  // Relief items, drawn for the stock lines: a tied sack, a sheet pitched as a shelter, a bucket.
  food: "M8 3h8l-1.5 3.5c3 1.5 4.5 5 4.5 9 0 3-2 5.5-7 5.5s-7-2.5-7-5.5c0-4 1.5-7.5 4.5-9L8 3ZM9.5 6.5h5M9 14h6",
  tarp: "M2.5 19.5 12 5l9.5 14.5ZM12 5v14.5M8 19.5l4-6.5 4 6.5",
  hygiene: "M4.5 9h15l-1.6 10.2a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8L4.5 9ZM7 9a5 5 0 0 1 10 0M8.5 13.5h7",
  // How a token reaches a family: a basic phone with a message, or a paper slip with a cut line.
  phone: "M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM9 6h6v5H9ZM9.5 14h.01M12 14h.01M14.5 14h.01M9.5 17h.01M12 17h.01M14.5 17h.01",
  paper: "M5 3h14v18H5ZM8 7h8M8 10.5h5M5 15h2M9 15h2M13 15h2M17 15h2M8 18.5h5",
  // Scanning a slip: three finder squares and a few modules.
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14",
  qr: "M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2.5v2.5H14ZM17.5 17.5H20V20h-2.5ZM14 20h2M20 14v2",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
