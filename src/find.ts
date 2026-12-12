import { matches, type Route } from './action-map';

export function installFind(revealInspector:()=>void) {
  const get=(id:string)=>document.getElementById(id)!;
  const picker=(id:string)=>get(id) as HTMLSelectElement;
  const dialog=document.createElement('dialog');
  dialog.id='actionDialog';
  dialog.setAttribute('aria-labelledby','actionTitle');
  dialog.innerHTML='<div class="comparisonHeader"><h2 id="actionTitle">Find an action</h2><button id="actionClose">Close</button></div><label>Search tools and settings<input type="search" autocomplete="off" id="actionQuery" placeholder="Try layers, scale or folder"></label><p role="status" id="actionCount"></p><div id="actions"></div>';
  document.body.append(dialog);
  const input=get('actionQuery') as HTMLInputElement;
  function route([id]:Route) {
    dialog.close();
    if (id==='inspector') return revealInspector();
    const target=id.startsWith('.')?document.querySelector<HTMLElement>(id)!:get(id);
    if(target.closest('.object-sidebar')){
      const set=(el:HTMLSelectElement,value:string)=>{
        if(el.value!==value){el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}))}
      };
      set(picker('layoutMode'),'studio');
      if(['placementControls','mountSearch'].includes(id))set(picker('editTool'),'weapons');
    }
    if(target instanceof HTMLDetailsElement){
      target.open=true;
      target.querySelector('summary')!.focus();
      target.scrollIntoView({block:'start'});
    }else if(target instanceof HTMLButtonElement){
      get('findAction').focus();
      target.click();
    }else target.focus();
  }
  function populate(){
    const items=matches(input.value);
    get('actionCount').textContent=items.length?items.length+(items.length===1?' result':' results')+' · Enter opens the first match':'No matching action. Try a shorter word.';
    get('actions').replaceChildren(...items.map(item=>{
      const b=document.createElement('button');
      b.textContent=item[1]; b.onclick=()=>route(item);
      return b;
    }));
  }
  function open(){
    if(document.querySelector('dialog[open]'))return;
    const opener = document.activeElement;
    const menu = opener?.closest('.file-menu');
    if (menu) menu.querySelector('summary')?.focus();
    if (!get('geometryMenu').hidden) {
      get('geometryMenu').hidden=true;
      get(document.body.dataset.layout==='focus'?'focusTool':'editTool').focus();
    }
    document.querySelectorAll<HTMLDetailsElement>('.file-menu').forEach(m=>m.open=false);
    input.value='';populate();dialog.showModal();input.focus();
  }
  get('findAction').onclick=open;
  get('actionClose').onclick=()=>dialog.close();
  input.oninput=populate;
  dialog.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dialog.close();return}
    const buttons=Array.from(dialog.querySelectorAll<HTMLButtonElement>('#actions button'));
    if(e.key==='Enter'&&e.target===input){e.preventDefault();buttons[0]?.click()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const i=buttons.indexOf(e.target as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1);
      (buttons[i]??input).focus();
    }
  };
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented || e.isComposing || !e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.key.toLowerCase()!=='f') return;
    if (dialog.open) {
      e.preventDefault();
      if (!e.repeat) input.select();
    } else if (!document.querySelector('dialog[open]')) {
      e.preventDefault();
      if (!e.repeat) open();
    }
  });
  const search=get('mountSearch') as HTMLInputElement;
  search.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='Enter'){
      e.preventDefault();
      const first=document.querySelector<HTMLButtonElement>('#mountList button:not([hidden])');
      first?.focus();if(e.key==='Enter')first?.click();
    }
  });
}
