export function occupancy(cargo: number, people: number, hold: number, berths: number) {
  const excess = (n: number) => Math.max(0, n);
  return { cargo: excess(cargo - hold), people: excess(people - berths) };
}
