// User-reported conditions are transient. Never infer combat state from a project.
export const conditions = [
  [
    'target',
    'No target lock',
    'Check hostile target, group autofire and tracking. A target inside the arc may still be ignored.',
  ],
  [
    'disabled',
    'Disabled mount',
    'Wait for repair or inspect the damaged section. A disabled mount can stop launching while earlier shots still hit.',
  ],
  [
    'cooldown',
    'Cooling down',
    'Check each mount separately. A Heavy Needler waited for cooldown in RC10. Another gun in the group can keep firing.',
  ],
  [
    'vent',
    'Venting',
    'Wait for venting to finish, then check target lock again. Both test ships stopped launching during venting.',
  ],
  [
    'overload',
    'Overloaded',
    'Let flux recover. Both test ships stopped launching during overload. Check whether shields or sustained fire are driving flux up.',
  ],
  [
    'ammo',
    'Empty ammunition',
    'For ammunition-limited weapons, check reserve and reload rate. An empty magazine may refill. Check the weapon definition.',
  ],
  [
    'burst',
    'Paused between shots',
    'Check burst spacing and group mode. An alternating group may fire a different mount on the next trigger.',
  ],
] as const;
export function activationAdvice(condition: string, reachable: boolean) {
  const match = conditions.find(([key]) => key === condition);
  if (!match) {
    return '';
  }
  return (reachable ? '' : 'Check range and arc first. ') + match[2];
}
