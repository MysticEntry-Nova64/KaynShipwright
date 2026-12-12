// Ordered routes. Search aliases stay separate from the names of visible controls.
export const routes = [
  ['shipDetails','Ship definition & scale','name class resize identity'],
  ['layerControls','Layers','labels outline visibility'],
  ['placementControls','Add weapon mounts','place mirror'],
  ['mountSearch','Find mount','search list'],
  ['.tool-help','Tool help & colors','guide controls'],
  ['compareScale','Compare size','reference scale'],
  ['starsectorImport','Import from Starsector','folder library game'],
  ['reviewExport','Review export','package layout ship'],
  ['inspector','Inspector & export checks','properties warnings errors validation'],
  ['layoutMode','Change workspace layout','focus studio'],
] as const;
export type Route = typeof routes[number];
export function matches(query:string) {
  const words=query.trim().toLowerCase().split(/\s+/);
  return routes.filter(([,name,aliases])=>words.every(w=>(name+' '+aliases).toLowerCase().includes(w)));
}
