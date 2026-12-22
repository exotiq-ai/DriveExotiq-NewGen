const symbols = {
  arrow: "M5 19 19 5M5 5h14v14",
  forward: "M1 12h22m-8-8 8 8-8 8",
  menu: "M2 8h20M2 16h20",
  close: "M5 5l14 14M5 19 19 5",
  next: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
  heart: "M12 21 3 12C-2 5 6 0 12 6 18 0 26 5 21 12Z",
  pin: "M19.5 10C19.5 14.5 12 22 12 22S4.5 14.5 4.5 10a7.5 7.5 0 1 1 15 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
  date: "M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM3 10h18M7 3v4M17 3v4",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5",
  filters: "M3 7h18M3 17h18M8 4v6m8 4v6",
};
export function Icon({ name }: { name: keyof typeof symbols }) {
  return (
    <svg
      aria-hidden="true"
      className="dx-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}
