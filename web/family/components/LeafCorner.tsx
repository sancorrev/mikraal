import s from "./ui.module.css";

/** The leaves of docs/diseno/app/hojas.svg, row by row. Keycloak's pages read them from here. */
const LEAVES = [
  "M4.2 5.8A1.5 1.5 0 0 1 5.8 4.2A1.5 1.5 0 0 1 4.2 5.8ZM13.5 3.5A3 3 0 0 1 16.5 6.5A3 3 0 0 1 13.5 3.5ZM22.8 7.2A4.5 4.5 0 0 1 27.2 2.8A4.5 4.5 0 0 1 22.8 7.2ZM32 2A6 6 0 0 1 38 8A6 6 0 0 1 32 2ZM41.2 8.8A7.5 7.5 0 0 1 48.8 1.2A7.5 7.5 0 0 1 41.2 8.8ZM50.5 0.5A9 9 0 0 1 59.5 9.5A9 9 0 0 1 50.5 0.5ZM60 10A10 10 0 0 1 70 0A10 10 0 0 1 60 10Z",
  "M13.6 16.4A2.8 2.8 0 0 1 16.4 13.6A2.8 2.8 0 0 1 13.6 16.4ZM22.9 12.9A4.3 4.3 0 0 1 27.1 17.1A4.3 4.3 0 0 1 22.9 12.9ZM32.2 17.8A5.7 5.7 0 0 1 37.8 12.2A5.7 5.7 0 0 1 32.2 17.8ZM41.5 11.5A7 7 0 0 1 48.5 18.5A7 7 0 0 1 41.5 11.5ZM50.9 19.1A8.2 8.2 0 0 1 59.1 10.9A8.2 8.2 0 0 1 50.9 19.1ZM60.6 10.6A8.8 8.8 0 0 1 69.4 19.4A8.8 8.8 0 0 1 60.6 10.6Z",
  "M13.9 23.9A2.2 2.2 0 0 1 16.1 26.1A2.2 2.2 0 0 1 13.9 23.9ZM23.2 26.8A3.6 3.6 0 0 1 26.8 23.2A3.6 3.6 0 0 1 23.2 26.8ZM32.6 22.6A4.8 4.8 0 0 1 37.4 27.4A4.8 4.8 0 0 1 32.6 22.6ZM42 28A5.9 5.9 0 0 1 48 22A5.9 5.9 0 0 1 42 28ZM51.6 21.6A6.7 6.7 0 0 1 58.4 28.4A6.7 6.7 0 0 1 51.6 21.6ZM61.5 28.5A7.1 7.1 0 0 1 68.5 21.5A7.1 7.1 0 0 1 61.5 28.5Z",
  "M23.7 33.7A2.6 2.6 0 0 1 26.3 36.3A2.6 2.6 0 0 1 23.7 33.7ZM33.2 36.8A3.6 3.6 0 0 1 36.8 33.2A3.6 3.6 0 0 1 33.2 36.8ZM42.7 32.7A4.5 4.5 0 0 1 47.3 37.3A4.5 4.5 0 0 1 42.7 32.7ZM52.4 37.6A5.1 5.1 0 0 1 57.6 32.4A5.1 5.1 0 0 1 52.4 37.6ZM62.3 32.3A5.3 5.3 0 0 1 67.7 37.7A5.3 5.3 0 0 1 62.3 32.3Z",
  "M33.9 43.9A2.3 2.3 0 0 1 36.1 46.1A2.3 2.3 0 0 1 33.9 43.9ZM43.5 46.5A3 3 0 0 1 46.5 43.5A3 3 0 0 1 43.5 46.5ZM53.3 43.3A3.4 3.4 0 0 1 56.7 46.7A3.4 3.4 0 0 1 53.3 43.3ZM63.2 46.8A3.6 3.6 0 0 1 66.8 43.2A3.6 3.6 0 0 1 63.2 46.8Z",
  "M54.1 55.9A1.7 1.7 0 0 1 55.9 54.1A1.7 1.7 0 0 1 54.1 55.9ZM64.1 54.1A1.9 1.9 0 0 1 65.9 55.9A1.9 1.9 0 0 1 64.1 54.1Z",
];

/**
 * The leaf of the mosaic repeated in a corner, smaller the farther from it. Decorative, and tone on tone: on purple it is
 * darker than what is behind, so white is read over it even in small letters. `size` is the side of the biggest leaf.
 */
export function LeafCorner({ size = 28, onLight, className }: { size?: number; onLight?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 70 60" width={size * 7} height={size * 6} className={[s.leaves, onLight ? s.leavesOnLight : "", className].filter(Boolean).join(" ")}>
      {LEAVES.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
