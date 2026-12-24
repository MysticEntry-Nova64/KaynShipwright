// Measured fixtures only. Do not extrapolate timings to an open design.
export const trials = [
  [
    'Structural grid',
    '256 sections on one hull took about 18 seconds for 4 seconds of simulation. Eight hulls with 32 each took about 4 seconds in the same 4.68 test.',
  ],
  [
    'Idle versus firing',
    'Four ships with 12 fitted autocannons. None fired on hold. All 12 fired together under forced fire.',
  ],
  [
    'Opposing fleets',
    'Two ships per side, two sections each. Mixed AI combat peaked at 28 firing weapons, 8 beams, 8 missiles and 12 active shields. Peaks can occur at different times.',
  ],
  [
    'Support loss',
    'Two controlled losses left the parent at 6,300 of 9,000 flux capacity. The same layout without support links retained 9,000.',
  ],
] as const;
