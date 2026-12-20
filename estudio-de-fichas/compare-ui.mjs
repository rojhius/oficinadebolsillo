import {extractPage,readRows} from './extract.mjs?v=4';
import {loadProfiles} from './profiles.mjs?v=3';
import {readGrid,gridExample} from './grid.mjs?v=3';
import {compareRows,labels} from './comparison.mjs?v=4';
import {createEditorialDesk} from './editorial-review.mjs?v=6';
const $=s=>document.querySelector(s);
const el=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!==undefined)a.textContent=t;return a};
const msg={added:'Nueva',changed:'Modificada',missing:'No aparece',review:'Por revisar',same:'Sin cambios'};
export function startComparator({pdfLibrary,drawPage,cropImage,findImage,assets,savePDF,indesign}){
 const oldInput=$('#older-pdf'),newInput=$('#newer-pdf'),run=$('#compare-run'),demo=$('#compare-demo'),section=$('#compare-mode'),area=$('#compare-results'),out=$('#compare-export'),idOut=$('#compare-indesign'),filterbar=$('#compare-tabs'),list=$('#compare-list'),status=$('#compare-status'),sel=$('#compare-profile');
 let running=false,result=null,filter='all',selected=new Set(),reviewSession=null;
 const desk=createEditorialDesk({drawPage,cropImage,indesign,savePDF});
 async function closeReviewSource(){const prev=reviewSession;reviewSession=null;desk.clear();if(prev)await prev.task.destroy().catch(()=>{});}
 const note=(s,error=false)=>{status.textContent=s;status.classList.toggle('error',error)};
 const optionRefresh=()=>{
  const existing=sel.value;const ps=loadProfiles();sel.replaceChildren(new Option('Detectar campos automáticamente',''));
  for(const p of ps)sel.add(new Option(p.name,p.id));
  if(ps.some(p=>p.id===existing))sel.value=existing;
 };
 function switchView(show){
  section.hidden=!show;$('#fiches-mode').hidden=show;$('#mode-compare').setAttribute('aria-pressed',String(show));$('#mode-fiches').setAttribute('aria-pressed',String(!show));
  if(show)optionRefresh();
 }
 $('#mode-fiches').onclick=()=>switchView(false);$('#mode-compare').onclick=()=>switchView(true);
 function ready(){
  const both=!!oldInput.files?.[0]&&!!newInput.files?.[0]; run.disabled=running||!both;
 }
 function stateRunning(flag){
  running=flag;demo.disabled=flag;oldInput.disabled=flag;newInput.disabled=flag;sel.disabled=flag;section.setAttribute('aria-busy',String(flag));ready();
 }
 function selectionState(){
  out.disabled=!selected.size||running;idOut.disabled=out.disabled;
  out.textContent='Descargar seleccionadas'+(selected.size?' · '+selected.size:'');
 }
 [oldInput,newInput,sel].forEach(e=>e.onchange=()=>{area.hidden=true;result=null;selected.clear();closeReviewSource();ready();note('')});
 function makeTabs(){
  const types=[['all','Todas',result.rows.length],...Object.entries(labels).map(([k,t])=>[k,t,result.counts[k]])];
  filterbar.replaceChildren();
  for(const [k,t,n] of types){
   const b=el('button','compare-tab');b.type='button';b.setAttribute('aria-pressed',String(filter===k));b.append(el('span','',t),el('b','',String(n)));b.onclick=()=>{filter=k;Array.from(filterbar.children).forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));render();};filterbar.append(b);
  }
 }
 function render(){
  list.replaceChildren();
  const shown=filter==='all'?result.rows:result.rows.filter(r=>r.status===filter);
  if(!shown.length){list.append(el('p','same-summary','No hay referencias en este grupo.'));return}
  for(const r of shown){
   const card=el('article'),top=el('div','compare-row'),main=el('div'),id=el('p','meta');
   id.textContent=r.ref+' · '+(r.oldPages.length?'Anterior: p. '+r.oldPages.join(', '):'Sin página anterior')+' · '+(r.newPages.length?'Nuevo: p. '+r.newPages.join(', '):'Sin página nueva');
   main.append(el('h3','',r.name),id);
   if(r.status==='added'||r.status==='changed'){
    const check=el('input');check.type='checkbox';check.checked=selected.has(r.key);
    check.setAttribute('aria-label','Incluir '+r.ref+' en el PDF');
    check.onchange=()=>{if(check.checked)selected.add(r.key);else selected.delete(r.key);selectionState()};
    const lab=el('label','compare-select');lab.append(check,el('span','badge '+r.status,msg[r.status]));top.append(main,lab);
   }else top.append(main,el('span','badge '+r.status,msg[r.status]));
   card.append(top);
   for(const f of r.fields){
    const row=el('div','field-diff');row.append(el('h4','',f.label+(f.uncertain?' · Confirmar':'')));
    for(const [name,value] of [['Antes',f.before],['Ahora',f.after]]){const box=el('div');box.append(el('small','',name),el('span','',value||'No detectado'));row.append(box)}
    card.append(row);
   }
   if(r.reason)card.append(el('p','same-summary',r.reason));
   else if(r.status==='added')card.append(el('p','same-summary',[r.after.fields.family,r.after.fields.material,r.after.fields.size].filter(Boolean).join(' · ')||'Solo aparece en el PDF nuevo.'));
   else if(r.status==='missing')card.append(el('p','same-summary','Está en el PDF anterior, pero no se ha detectado en el nuevo.'));
   list.append(card);
  }
 }
 function options(lib,buffer){return lib.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useSystemFonts:true,standardFontDataUrl:assets('vendor/standard_fonts/'),cMapUrl:assets('vendor/cmaps/'),cMapPacked:true,maxImageSize:8000000,stopAtErrors:false})}
 function validName(f){return f?.size>0&&(f.type==='application/pdf'||/\.pdf$/i.test(f.name))}
 async function readInput(lib,source,mapped,label){
   let buffer;
   if(typeof source==='string'){
    const response=await fetch(assets(source));if(!response.ok)throw Error('No se pudo cargar el PDF de ejemplo.');buffer=await response.arrayBuffer();
   }else{
    if(!validName(source))throw Error('Selecciona un PDF '+label+'.');
    if(source.size>15*1024*1024)throw Error('El PDF '+label+' supera los 15 MB.');
    buffer=await source.arrayBuffer();
   }
   const task=options(lib,buffer);
   try{
    const doc=await task.promise;
    if(doc.numPages>30)throw Error('El PDF '+label+' tiene más de 30 páginas. Prueba con un extracto.');
    const data=[],sizes=new Map();let skipped=0,skippedCells=0;
    for(let n=1;n<=doc.numPages;n++){
     const pg=await doc.getPage(n);const vp=pg.getViewport({scale:1}),size={w:vp.width,h:vp.height};
     const rows=readRows(await pg.getTextContent(),vp);
     const found=mapped?readGrid(rows,n,size,mapped):extractPage(rows,n,size);
     if(!found.length)skipped++;
     else if(mapped?.grid)skippedCells+=mapped.grid.cols*mapped.grid.rows-found.length;
     if(!mapped&&label==='nuevo'&&found.length===1){try{found[0].imageBox=await findImage(pg,vp)}catch{}}
     sizes.set(n,vp);data.push(...found);
     if(data.length>120)throw Error('El PDF '+label+' supera las 120 fichas detectadas. Divide el catálogo en dos lotes.');
    }
    if(!data.some(p=>p.fields.ref?.trim()))throw Error('No encontré referencias en el PDF '+label+'. Comprueba que tiene texto o elige el formato guardado del proveedor.');
    return {task,doc,data,skipped,skippedCells,sizes};
   }catch(e){await task.destroy().catch(()=>{});throw e}
 }
 async function calculate(useDemo){
  if(running)return;
  const previous=useDemo?'catalogo-cuadricula.pdf':oldInput.files?.[0],current=useDemo?'catalogo-comparador-nuevo.pdf':newInput.files?.[0];
  const mapped=useDemo?gridExample():loadProfiles().find(p=>p.id===sel.value);
  const titleOld=useDemo?'Taller Norte · Edición inicial':previous?.name,titleNew=useDemo?'Taller Norte · Edición revisada':current?.name;
  if(!previous||!current){note('Elige los dos PDF.',true);return}
  let a,b;
  result=null;selected.clear();area.hidden=true;stateRunning(true);note('Leyendo el catálogo anterior…');
  try{
   await closeReviewSource();
   const lib=await pdfLibrary();a=await readInput(lib,previous,mapped,'anterior');await a.task.destroy();
   note('Leyendo el catálogo nuevo…');b=await readInput(lib,current,mapped,'nuevo');
   result=compareRows(a.data,b.data);
   const exports=result.rows.filter(x=>x.status==='added'||x.status==='changed');
   note('Preparando el antes y el después…');
   let last=-1,canvas=null;
   for(const item of exports){
     const x=item.after;selected.add(item.key);
     try{
      const dims=b.sizes.get(x.page);
      const box=x.imageBox||(!x.profile&&x.fixture?{x:58/dims.width,y:(dims.height-581)/dims.height,w:192/dims.width,h:135/dims.height}:null);
      if(!box)continue;
      if(last!==x.page||!canvas){canvas=await drawPage(await b.doc.getPage(x.page),dims);last=x.page}
      x.image=cropImage(canvas,box);
     }catch{}
   }
   $('#compare-files').textContent=titleOld+' → '+titleNew;
   const warnings=[];
   if(a.skipped||b.skipped)warnings.push('Sin referencias detectadas: '+a.skipped+' páginas del anterior y '+b.skipped+' del nuevo.');
   if(a.skippedCells||b.skippedCells)warnings.push('Casillas sin ficha: '+a.skippedCells+' en el anterior y '+b.skippedCells+' en el nuevo.');
   if(result.unkeyed)warnings.push(result.unkeyed+' fichas sin referencia no se pudieron cruzar.');
   if(warnings.length)warnings.push('Comprueba estos huecos antes de dar una referencia por retirada.');
   $('#compare-warnings').textContent=warnings.join(' ');
   filter='all';makeTabs();render();area.hidden=false;note(result.rows.length+' referencias comparadas por código.');
   desk.setContext(result,b.doc,titleNew);reviewSession=b;
  }catch(e){result=null;note(e?.name==='PasswordException'?'Uno de los PDF está protegido con contraseña.':e instanceof Error&&/(?:PDF|referencias|Divide|catálogo)/i.test(e.message)?e.message:'No se pudieron leer los dos PDF. Comprueba los archivos y vuelve a probar.',true);}
  finally{if(b&&reviewSession!==b)await b.task.destroy().catch(()=>{});stateRunning(false);selectionState()}
 }
 demo.onclick=()=>calculate(true);run.onclick=()=>calculate(false);
 out.onclick=()=>{if(!result)return;const chosen=result.rows.filter(x=>selected.has(x.key)).map(x=>x.after);if(chosen.length)savePDF(chosen,note)};
 idOut.onclick=()=>{if(!result)return;const chosen=result.rows.filter(x=>selected.has(x.key)).map(x=>x.after);if(chosen.length)indesign(chosen,note)};
 ready();
}
