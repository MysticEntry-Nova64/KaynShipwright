import { lookup, matches, objectAction, type Action, type Tool } from './action-map';
import { validate, type Project, type IssueTarget } from './core';

export function checkDesign(project:Project) {
  const targets:{error:IssueTarget[];warning:IssueTarget[]}={error:[],warning:[]};
  const result=validate(project,(kind,index,target)=>{targets[kind][index]=target});
  function line(text:string,kind:'error'|'warning',index:number) {
    const target=targets[kind][index];
    const action=target && ('objectId' in target ? objectAction(target.objectId) : lookup(target.field));
    return {text,kind,action};
  }
  return {...result, lines:[
    ...result.errors.map((text,i)=>line(text,'error',i)),
    ...result.warnings.map((text,i)=>line(text,'warning',i))
  ]};
}
type Host = {
  ids:()=>string[];
  select:(id:string)=>void;
  reveal:()=>void;
  revealTools:()=>void;
};
export function createNavigation(host:Host) {
  const get=(id:string)=>document.getElementById(id)!;
  let highlighted:HTMLElement|undefined, timer:number|undefined;
  function show(node:HTMLElement) {
    node.focus({preventScroll:true});
    node.scrollIntoView({block:node.closest('.object-sidebar')?'center':'nearest'});
    highlighted?.classList.remove('located');
    clearTimeout(timer);
    highlighted=node;
    node.classList.add('located');
    timer=window.setTimeout(()=>node.classList.remove('located'),1800);
  }
  function change(id:string,value:string){
    const select=get(id) as HTMLSelectElement;
    if(select.value===value)return;
    select.value=value;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function go(action:Action) {
    if(document.querySelector('dialog[open]'))return;
    const {id,tool,objectId}=action;
    if(objectId!==undefined&&!host.ids().includes(objectId))return;
    if(tool)change('editTool',tool);
    if(objectId!==undefined){
      host.select(objectId);
      host.reveal();
      return show(get('slotId'));
    }
    if(id===tool)return show(get(document.body.dataset.layout==='focus'?'focusTool':'editTool'));
    if(id==='inspector')host.reveal();
    const target=id.startsWith('.')?document.querySelector<HTMLElement>(id)!:get(id);
    if(target.closest('.object-sidebar'))host.revealTools();
    const details=target.closest('details');
    if(details&&!details.classList.contains('file-menu'))details.open=true;
    if(target instanceof HTMLDetailsElement)return show(target.querySelector('summary')!);
    if(target instanceof HTMLButtonElement){
      if(target.disabled)return;
      get('findAction').focus();
      return target.click();
    }
    show(target);
  }
  return {
    go,
    tool:(id:Tool)=>go(lookup(id)),
    search:(text:string)=>matches(text,text.trim()?host.ids():[])
  };
}
export type Navigation=ReturnType<typeof createNavigation>;
