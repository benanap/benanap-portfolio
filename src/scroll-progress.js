/** Map actual section offsets to equally spaced flight stops.
 * Long content and phone layouts must still land at the matching camera stop.
 */
export function scrollProgress(scrollTop, sectionOffsets) {
  if (sectionOffsets.length < 2) return 0;
  const last = sectionOffsets.length - 1;
  if (scrollTop <= sectionOffsets[0]) return 0;
  if (scrollTop >= sectionOffsets[last]) return 1;
  for (let i = 0; i < last; i++) {
    if (scrollTop <= sectionOffsets[i + 1]) {
      const gap = sectionOffsets[i + 1] - sectionOffsets[i];
      return (i + (gap > 0 ? (scrollTop - sectionOffsets[i]) / gap : 0)) / last;
    }
  }
  return 1;
}
