export function previewStatus(issues: readonly string[]): string {
  if (!issues.length) {
    return 'Ready to add an independent copy to your library.';
  }
  const advice = [];
  if (issues.some((issue) => issue.startsWith('Mount IDs must'))) {
    advice.push('Give each mount a unique ID and check its variant references.');
  }
  if (issues.some((issue) => issue.startsWith('bounds:'))) {
    advice.push('Check the collision outline in a separate copy.');
  }
  return ['Preview only. The original file is unchanged.', ...issues, ...advice].join(' ');
}
