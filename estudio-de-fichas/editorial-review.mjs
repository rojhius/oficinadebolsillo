import {specs} from './extract.mjs?v=4';
const $=q=>document.querySelector(q);
const div=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!==undefined)a.textContent=t;return a};
const labels={todo:'Por revisar',approved:'Aprobada',pending:'Pendiente'};
const fieldKeys=['name','family','material','size','notes'];
const valid=s=>typeof s==='string'&&s.trim().length>0;
export function createQueue(result){
 return result.rows.filter(x=>x.after&&['changed','added','review'].includes(x.status)).map(x=>({
   key:x.key,current:{...x.after,fields:{...x.after.fields}},r:x,state:'todo',
   ambiguous:x.oldPages.length>1||x.newPages.length>1,edits:new Set()
 }));
}
export function approvalBlock(entry){
 if(entry.ambiguous)return 'La referencia está duplicada; corrige el catálogo antes de aprobarla.';
 const needed=new Set(['ref','name','material','size']);
 for(const f of entry.r.fields)if(f.uncertain)needed.add(f.key);
 const missing=[...needed].filter(key=>!valid(entry.current.fields[key]));
 return missing.length?'Por confirmar: '+missing.map(k=>specs[k].title.toLowerCase()).join(', ')+'. Puedes dejarla pendiente o indicar «No aplica» si corresponde.':'';
}
export function nextReview(queue,index){for(let i=1;i<queue.length;i++){const j=(index+i)%queue.length;if(queue[j].state==='todo')return j}return index}
export function createEditorialDesk({drawPage,cropImage,indesign,savePDF}){
 const section=$('#editorial-desk'),home=$('#compare-home'),entry=$('#review-open'),marker=$('#review-marker'),paper=$('#review-paper');
 const accept=$('#review-approve'),pend=$('#review-pending'),pdf=$('#review-pdf'),zip=$('#review-indesign'),status=$('#review-status');
 let model=null,queue=[],i=0,paintVersion=0,shown=null;
 const note=(s='',bad=false)=>{status.textContent=s;status.classList.toggle('error',bad)};
 function close(focus=true){
    ++paintVersion;section.hidden=true;home.hidden=false;
    if(focus&&!entry.disabled)entry.focus();
 }
 function clear(){model=null;queue=[];i=0;shown=null;entry.disabled=true;entry.textContent='Abrir mesa de revisión';close(false)}
 function setContext(result,doc,title){
   close(false);shown=null;model={doc,title};queue=createQueue(result);i=0;
   entry.disabled=!queue.length;entry.textContent='Abrir mesa de revisión'+(queue.length?' · '+queue.length:'');
 }
 function count(){
   const a=queue.filter(x=>x.state==='approved').length,p=queue.filter(x=>x.state==='pending').length;
   $('#review-count').textContent=a+' '+(a===1?'aprobada':'aprobadas')+' · '+p+' '+(p===1?'pendiente':'pendientes')+' · '+(queue.length-a-p)+' por revisar';
   const prog=$('#review-progress');prog.max=Math.max(1,queue.length);prog.value=a;
   zip.disabled=pdf.disabled=!a;zip.textContent='Exportar aprobadas a InDesign'+(a?' · '+a:'');pdf.textContent='PDF de aprobadas'+(a?' · '+a:'');
 }
 function sync(){
  count();
  const x=queue[i];if(!x)return;
  const badge=$('#review-item-status');badge.textContent=labels[x.state];badge.className='badge '+(x.state==='approved'?'ok':x.state==='pending'?'pending':'');
  $('#review-block').textContent=approvalBlock(x);
  accept.disabled=x.state==='approved'||!!approvalBlock(x);pend.disabled=x.state==='pending';
  const dock=$('#review-queue');const focus=dock.contains(document.activeElement)?Number(document.activeElement.dataset.i):null;
  dock.replaceChildren();
  queue.forEach((y,j)=>{
   const b=div('button','tab');b.type='button';b.dataset.i=String(j);b.setAttribute('aria-pressed',String(j===i));b.setAttribute('aria-label',y.r.ref+' · '+(y.current.fields.name||'Sin nombre')+' · '+labels[y.state]);b.append(div('span','qdot '+y.state),document.createTextNode(y.r.ref));
   b.onclick=()=>choose(j,true);dock.append(b);
  });
  if(focus!==null&&Number.isInteger(focus))dock.children[focus]?.focus({preventScroll:true});
 }
 function activeBox(key,manual=false){
   const x=queue[i];const b=x?.current.source?.[key];marker.hidden=true;
   if(!b){$('#review-origin-msg').textContent='Este dato no está localizado en el PDF.';return}
   for(const [k,v] of Object.entries({left:b.x,top:b.y,width:b.w,height:b.h}))marker.style[k]=(v*100)+'%';
   marker.hidden=false;$('#review-origin-msg').textContent=specs[key].title+' · señalada en la página '+x.current.page+' del catálogo nuevo.';
   if(shown===x.current.page){$('.review-split .paper-stage').scrollTop=Math.max(0,b.y*paper.clientHeight-85);if(manual&&matchMedia('(max-width:640px)').matches)marker.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 }
 async function showSource(x){
   const ticket=++paintVersion;const key=x.r.fields.find(f=>x.current.source?.[f.key])?.key||(x.current.source?.ref?'ref':null);
   $('#review-page').textContent='Página '+x.current.page+' / '+model.doc.numPages;
   if(shown!==x.current.page||!paper.querySelector('canvas')?.dataset.ready){
      $('#review-origin-msg').textContent='Abriendo la página…';marker.hidden=true;
      try{
       const p=await model.doc.getPage(x.current.page),c=await drawPage(p,p.getViewport({scale:1}));if(ticket!==paintVersion||queue[i]!==x)return;
       c.id='review-canvas';c.dataset.ready='true';c.setAttribute('aria-label','Página '+x.current.page+' del catálogo nuevo');paper.querySelector('canvas').replaceWith(c);shown=x.current.page;
      }catch{if(ticket===paintVersion)$('#review-origin-msg').textContent='No se pudo mostrar la página del PDF.';return}
   }
   if(!x.current.image&&x.current.imageBox){try{x.current.image=cropImage(paper.querySelector('canvas'),x.current.imageBox);const wrap=$('#review-form .review-card-title');if(wrap&&!wrap.querySelector('img')){const pic=div('img');pic.alt='Imagen del producto';pic.src=x.current.image;wrap.prepend(pic)}}catch{}}
   if(key)activeBox(key);else $('#review-origin-msg').textContent='No hay un campo localizado automáticamente en esta página.';
 }
 function renderForm(x){
   const form=$('#review-form');form.replaceChildren();
   const title=div('div','review-card-title'),text=div('div');
   if(x.current.image){const img=div('img');img.src=x.current.image;img.alt='Imagen del producto';title.append(img)}
   const heading=div('h4','',x.current.fields.name||x.r.name);heading.id='review-name';heading.tabIndex=-1;
   text.append(heading,div('p','',x.r.ref+' · '+(x.r.status==='added'?'Producto nuevo':x.r.status==='review'?'Dato por comprobar':'Producto modificado')));title.append(text);form.append(title);
   if(x.r.reason)form.append(div('p','same-summary',x.r.reason));
   for(const k of fieldKeys){
    const changed=x.r.fields.find(f=>f.key===k),row=div('div','review-field');row.dataset.different=String(!!changed);
    const group=div('div'),lab=div('label','',specs[k].title); lab.htmlFor='review-field-'+k;
    const field=div(k==='notes'?'textarea':'input');field.id='review-field-'+k;field.maxLength=specs[k].max;field.value=x.current.fields[k]||'';field.placeholder='Sin dato';
    group.append(lab);
    if(changed)group.append(div('small','before','Antes: '+(changed.before||'No detectado')+' · Nuevo PDF: '+(changed.after||'No detectado')));
    group.append(field);
    const change=value=>{
      x.current.fields[k]=value;x.edits.add(k);
      if(x.state==='approved'){x.state='todo';note('Has editado una ficha aprobada. Revísala y apruébala otra vez.')}
      if(k==='name')heading.textContent=value||'Producto sin nombre';
      sync();
    };
    field.oninput=()=>change(field.value);
    const tools=div('div','field-tools');
    if(x.current.source?.[k]){
      const src=div('button','small','Ver origen');src.type='button';src.setAttribute('aria-label','Ver origen de '+specs[k].title.toLowerCase());src.onclick=()=>activeBox(k,true);tools.append(src);
    }
    if(k!=='name'&&(k==='material'||k==='size'||changed?.uncertain)){
      const na=div('button','small','No aplica');na.type='button';na.setAttribute('aria-label',specs[k].title+': no aplica');na.onclick=()=>{field.value='No aplica';change(field.value);field.focus()};tools.append(na);
    }
    row.append(group,tools);form.append(row);
   }
 }
 function choose(j,focus=false){
   const x=queue[j];if(!x||!model)return;
   i=j;sync();renderForm(x);showSource(x);
   if(focus)$('#review-name')?.focus({preventScroll:true});
 }
 function decide(state){
   const x=queue[i];if(!x)return;if(state==='approved'&&approvalBlock(x))return;
   x.state=state;
   const dest=nextReview(queue,i);
   note((state==='approved'?'Aprobada: ':'Pendiente: ')+x.r.ref+'.'+(dest===i?' No quedan fichas sin decidir.':''));
   if(dest===i)sync();else choose(dest,true);
 }
 accept.onclick=()=>decide('approved');pend.onclick=()=>decide('pending');
 const approved=()=>queue.filter(y=>y.state==='approved'&&!approvalBlock(y)).map(y=>y.current);
 zip.onclick=()=>{const a=approved();if(a.length)indesign(a,note)};
 pdf.onclick=()=>{const a=approved();if(a.length)savePDF(a,note,'Fichas-aprobadas.pdf')};
 entry.onclick=()=>{if(!queue.length||!model)return;home.hidden=true;section.hidden=false;$('#review-catalog').textContent=model.title;note();choose(i);$('#review-title').focus()};
 $('#review-close').onclick=()=>close();
 clear();
 return {setContext,clear};
}
