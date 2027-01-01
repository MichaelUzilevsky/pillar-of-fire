const METRES_PER_POINT_AT_ZOOM_0 = 78_271.5;

/** A round distance that fits in `maxWidth` points at this zoom, and how wide to draw it. */
export function scaleBar(zoom: number, latitude: number, maxWidth: number): { metres: number; width: number } {
  const perPoint = (METRES_PER_POINT_AT_ZOOM_0 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
  const most = perPoint * maxWidth;
  const power = 10 ** Math.floor(Math.log10(most));
  const metres = ([5, 2, 1].find((lead) => lead * power <= most) ?? 1) * power;
  return { metres, width: metres / perPoint };
}
