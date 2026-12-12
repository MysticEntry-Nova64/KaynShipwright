export const tools = [
  ['weapons','Weapons','mounts slots'],
  ['shield','Shield','radius center'],
  ['engines','Engines','exhaust thrusters'],
  ['bounds','Collision bounds','outline vertices']
] as const;
export type Tool = typeof tools[number][0];
export type Action = {
  id:string; name:string; aliases:string; area:string;
  tool?:Tool; objectId?:string;
};
export const routes:Action[] = [
  {id:'shipDetails',name:'Ship definition & scale',aliases:'name class resize identity',area:'Tools'},
  {id:'layerControls',name:'Layers',aliases:'labels outline visibility',area:'Tools'},
  {id:'placementControls',name:'Add weapon mounts',aliases:'place mirror',area:'Tools',tool:'weapons'},
  {id:'mountSearch',name:'Find mount',aliases:'search list',area:'Tools',tool:'weapons'},
  {id:'helpAction',name:'Tool help & colors',aliases:'guide controls help colours',area:'Dialog'},
  {id:'compareScale',name:'Compare size',aliases:'reference scale',area:'Dialog'},
  {id:'starsectorImport',name:'Import from Starsector',aliases:'ship folder library game',area:'Dialog'},
  {id:'reviewExport',name:'Review export',aliases:'package layout ship',area:'Dialog'},
  {id:'inspector',name:'Inspector & export checks',aliases:'properties warnings errors validation something is wrong',area:'Workspace'},
  {id:'resetWorkspace',name:'Reset workspace',aliases:'restore window size panels default layout studio start over',area:'Workspace'},
  {id:'showGrid',name:'Canvas grid',aliases:'hide grid show toggle',area:'Tools'},
  {id:'name',name:'Ship name',aliases:'change ship name rename',area:'Ship definition'},
  {id:'scale',name:'Scale factor',aliases:'make ship bigger smaller resize',area:'Ship definition'},
  {id:'hullId',name:'Hull ID',aliases:'identifier ship id',area:'Ship definition'},
  {id:'spritePath',name:'Sprite path',aliases:'change image png graphics',area:'Ship definition'},
  {id:'class',name:'Hull class',aliases:'ship size',area:'Ship definition'},
  ...tools.map(([tool,name,aliases])=>({id:tool,tool,name,aliases,area:'Editing tool'}))
];
export function lookup(id:string) {
  const item=routes.find(item=>item.id===id);
  if (!item) throw Error('Unknown action '+id);
  return item;
}
export function objectAction(id:string):Action {
  return {id:'object',name:id,objectId:id,tool:'weapons',aliases:'',area:'Selected design'};
}
export function matches(query:string, ids:readonly string[]=[]):Action[] {
  const text=query.trim().toLowerCase();
  const words=text.split(/\s+/);
  const hits=routes.filter(a=>words.every(w=>(a.name+' '+a.aliases).toLowerCase().includes(w)));
  if(!text)return hits;
  // Exact labels outrank aliases. Keep a huge design out of the default menu.
  const rank=(a:Action)=>a.name.toLowerCase()===text?0:a.name.toLowerCase().startsWith(text)?1:2;
  const objects=ids.filter(id=>id.toLowerCase().startsWith(text))
    .sort((a,b)=>Number(b.toLowerCase()===text)-Number(a.toLowerCase()===text))
    .slice(0,8).map(objectAction);
  return [...hits,...objects].sort((a,b)=>rank(a)-rank(b));
}
