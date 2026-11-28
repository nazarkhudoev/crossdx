/*
 * Orientation letters for the edges of a viewport, from the camera's view-up
 * and view-plane normal in patient coordinates (LPS: +x left, +y posterior,
 * +z head).
 */

type V = [number, number, number];

const LETTERS: [string, string][] = [
  ["L", "R"],
  ["P", "A"],
  ["H", "F"],
];

export function directionLabel(v: number[]): string {
  const parts = v
    .map((value, axis) => ({ axis, value }))
    .filter((c) => Math.abs(c.value) > 0.25)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 2);
  return parts.map(({ axis, value }) => LETTERS[axis]![value > 0 ? 0 : 1]).join("");
}

const neg = (v: number[]): V => [-v[0]!, -v[1]!, -v[2]!];
const cross = (a: number[], b: number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];

export function edgeLabels(viewUp: number[], viewPlaneNormal: number[]) {
  const right = cross(viewUp, viewPlaneNormal);
  return {
    top: directionLabel(viewUp),
    bottom: directionLabel(neg(viewUp)),
    right: directionLabel(right),
    left: directionLabel(neg(right)),
  };
}
