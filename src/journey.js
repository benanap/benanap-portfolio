// The page runs along +Z: Home is at the top (z = 0) and each later section
// sits further down the page, so scrolling moves the camera down it.
export const PAGE_SPACING = 57;
// The river is flat. It sits slightly below the land so banks and buildings
// are always above the waterline. The "curl" is a visual effect in boston.js.
export const LAND_Y = 0;
export const WATER_Y = -0.08;
export const centerX = z => 3.6 * Math.sin(z / 39) + 2 * Math.sin(z / 67);
export const pageY = () => WATER_Y;

const destinations = [
  ['home', 'Home', 'Boston Harbor'],
  ['about', 'About', 'The Charles River'],
  ['projects', 'Work', 'Back Bay'],
  ['resume', 'Resume', 'Boston University'],
  ['contact', 'Contact', 'The Esplanade'],
];
export const STOPS = destinations.map(([id, label, place], index) => {
  const z = index * PAGE_SPACING;
  return {
    id, label, place, z,
    // Camera sits on the lower (+Z) side, high and tilted, looking up the page.
    eye: [centerX(z), WATER_Y + 29, z + 27],
    look: [centerX(z), WATER_Y, z - 3],
  };
});
export function chapterAt(progress) {
  return Math.min(STOPS.length - 1, Math.max(0, Math.round(progress * (STOPS.length - 1))));
}
export function clampProgress(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
