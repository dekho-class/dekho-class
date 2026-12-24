// Line icons from Tabler Icons (MIT licence), kept here so nothing is loaded from the internet.
const PATHS = {
  again: ["M20 11a8.1 8.1 0 0 0-15.5-2m-.5-4v4h4", "M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"],
  hand: ["M8 13V5.5a1.5 1.5 0 0 1 3 0V12", "M11 5.5v-2a1.5 1.5 0 1 1 3 0V12", "M14 5.5a1.5 1.5 0 0 1 3 0V12",
    "M17 7.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L3.3 13.3a1.5 1.5 0 0 1 .5-2 1.9 1.9 0 0 1 2.3.3L8 13"],
  download: ["M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2", "M7 11l5 5l5-5", "M12 4v12"],
  mic: ["M9 5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z", "M5 10a7 7 0 0 0 14 0", "M8 21h8", "M12 17v4"],
  clock: ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0", "M12 7v5l3 3"],
  camera: ["M5 7h1a2 2 0 0 0 2-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2", "M9 13a3 3 0 1 0 6 0a3 3 0 0 0-6 0"],
  tick: ["M5 12l5 5L20 7"],
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name].map(d => <path key={d} d={d} />)}
    </svg>
  );
}
