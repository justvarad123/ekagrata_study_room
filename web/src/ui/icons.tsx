/** One small set of line icons, drawn on a 24-unit grid. They always sit beside a word, so they are hidden from screen readers. */
const PATHS = {
  seats: 'M4 5h6v5H4zM14 5h6v5h-6zM4 14h6v5H4zM14 14h6v5h-6z',
  chair: 'M6 4h12v9H6zM8 13v7M16 13v7M8 17h8',
  plan: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4M9 15h6',
  today: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v4l3 2',
  students: 'M9 4.5a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4M3 20c0-4 2.4-6 6-6s6 2 6 6M15.5 5a3 3 0 0 1 0 5.6M17.5 14.4c2.2.7 3.5 2.6 3.5 5.6',
  money: 'M7 5h10M7 9.5h10M7 5h3.5a4.2 4.2 0 0 1 0 8.5H7l7.5 6.5',
  find: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L20 20',
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
/** The sign of the app: one desk, lit. */
export const Mark = () => <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" /><rect x="8" y="7" width="16" height="12" rx="2.5" /><rect x="12" y="21" width="8" height="4" rx="1.5" /></svg>;
