export const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10];
export function stepFor(value: string | null) {
  const n = Number(value);
  return steps.includes(n) ? n : 1;
}
