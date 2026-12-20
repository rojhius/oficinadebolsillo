import {extractPage,readRows,specs} from './extract.mjs?v=2';
import {slots,boxOK,zoneMatches,fromProfile,loadProfiles,stashProfiles} from './profiles.mjs?v=3';
import {hasGrid,rooms,readGrid,measureRepeat,gridExample} from './grid.mjs?v=3';
import {startComparator} from './compare-ui.mjs?v=6';
import {buildIndesign} from './indesign.mjs?v=5';
const $=s=>document.querySelector(s), asset=(name)=>new URL(name,import.meta.url).href;
const ref=$('#export'),single=$('#single'), status=$('#status'), paper=$('#paper'), marker=$('#highlight');
let shownPage=1,workRows=[],draft=null,zone=null,activePattern=null;
let profiles=loadProfiles();
let lib, doc, loadingTask, things=[], chosen=0, stamp=0, renderSerial=0, pageImage=null, activeBox=null, cropMode=false, start=null, usingSample=false;
const keys=Object.keys(specs);
const el=(tag,cls,value)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(value!==undefined)a.textContent=value;return a};
const note=(t,bad=false)=>{status.textContent=t;status.classList.toggle('error',bad)};
function busy(on){$('#sample').disabled=on;$('#sample-again').disabled=on;$('#sample-grid').disabled=on;$('#provider').disabled=on;$('#upload').disabled=on; $('#file').disabled=on;$('#drop').setAttribute('aria-busy',String(on))}
async function init(){
 if(!lib){lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=asset('vendor/pdf.worker.min.mjs')}
}
function changeTemplate(){ref.textContent='Descargar lote PDF'+(things.length?' · '+things.length:'')}
async function openPdf(file,sample=0){
 if($('#sample').disabled)return;
 if(file && file.size>15*1024*1024){note('El PDF pesa más de 15 MB. Prueba con un catálogo más corto.',true);return}
 const mapped=sample===3?gridExample():sample===1?null:currentProfile();
 if((sample===2||sample===4)&&!mapped)return;
 activePattern=mapped;
 endTeaching();
 const run=++stamp; ++renderSerial;busy(true);setCrop(false);workRows=[];
 const previous=loadingTask;loadingTask=null;doc=null;
 things=[];chosen=0;pageImage=null;activeBox=null;usingSample=sample; marker.hidden=true;$('#workspace').hidden=true;
 note('Leyendo el catálogo…');
 try{
  if(previous)await previous.destroy();
  await init();
  const response=sample ? await fetch(asset(({1:'catalogo-taller-norte.pdf',2:'catalogo-taller-norte-2.pdf',3:'catalogo-cuadricula.pdf',4:'catalogo-cuadricula-2.pdf'})[sample])) : null;
  if(response&&!response.ok)throw Error('sample');
  const buf=response?await response.arrayBuffer():await file.arrayBuffer();
  loadingTask=lib.getDocument({data:new Uint8Array(buf),isEvalSupported:false,useSystemFonts:true,standardFontDataUrl:asset('vendor/standard_fonts/'),cMapUrl:asset('vendor/cmaps/'),cMapPacked:true,maxImageSize:8000000,stopAtErrors:false});
  doc=await loadingTask.promise;
  if(doc.numPages>30){await loadingTask.destroy();loadingTask=null;doc=null;note('La demo admite 30 páginas por catálogo. Puedes probar con un extracto.',true);return}
  let textPages=0;
  for(let n=1;n<=doc.numPages;n++){
    const p=await doc.getPage(n);const vp=p.getViewport({scale:1});const rows=readRows(await p.getTextContent(),vp);
    if(rows.length)textPages++;
    const size={w:vp.width,h:vp.height};workRows[n]={rows,size};
    const found=mapped?readGrid(rows,n,size,mapped):extractPage(rows,n,size);
    if(!mapped&&found.length===1&&!found[0].fixture){
      try{found[0].imageBox=await uniquePhoto(p,vp)}catch{}
    }
    things.push(...found);
    if(things.length>30){things=things.slice(0,30);break}
  }
  if(run!==stamp)return;
  if(!things.length)things=[{page:1,fields:{},source:{},changed:{},image:'',fixture:!!sample}];
  const hasExtracted=things.some(t=>Object.keys(t.fields).length);
  $('#file-name').textContent=(({1:'Taller Norte · 3 productos ficticios',2:'Taller Norte · Segundo catálogo de muestra',3:'Taller Norte · 6 productos en una página',4:'Taller Norte · Segunda cuadrícula de muestra'})[sample]||file.name)+(mapped?' · Formato: '+mapped.name:'');
  $('#workspace').hidden=false;
  await choose(0);
  let lastImagePage=things[0]?.page,sharedCanvas=pageImage;
  for(const p of things.slice(1).filter(t=>t.imageBox||(t.fixture&&!t.profile))){
   try{
    if(p.page!==lastImagePage||!sharedCanvas){const pg=await doc.getPage(p.page);sharedCanvas=await drawPage(pg,pg.getViewport({scale:1}));lastImagePage=p.page}
    const {size}=workRows[p.page];
    p.image=p.imageBox?cropFrom(sharedCanvas,p.imageBox):fixtureImage(sharedCanvas,{width:size.w,height:size.h});
   }catch{}
  }
  tabs();quality();
  if(hasExtracted){
   const omitted=mapped?.grid?doc.numPages*mapped.grid.cols*mapped.grid.rows-things.length:0;
   const blank=mapped&&!mapped.grid?doc.numPages-things.length:0;
   note(things.length+' '+(things.length===1?'ficha preparada':'fichas preparadas')+' para revisar.'+(omitted>0?' '+omitted+(omitted===1?' casilla no generó ficha.':' casillas no generaron ficha.') : blank>0?' '+blank+' páginas no encajaron en el formato.':' Los datos que faltan quedan en ámbar.'));
  }
  else if(mapped)note('Este PDF no coincide con «'+mapped.name+'». Prueba en modo automático o enseña un formato nuevo; no se ha rellenado ningún campo.',true);
  else note(textPages?'No se reconocieron etiquetas de producto. Tienes una ficha en blanco junto al PDF para completarla.':'Este PDF parece escaneado. No se ha adivinado ningún dato: puedes rellenar la ficha y recortar la imagen.',true);
  changeTemplate();
 }catch(e){if(run===stamp)note(e?.name==='PasswordException'?'El PDF está protegido. Usa una copia sin contraseña.':'No se pudo leer el PDF. Comprueba que sea un PDF válido.',true); console.warn('PDF no procesado:',e?.name||'Error')}
 finally{if(run===stamp)busy(false);$('#file').value=''}
}
function wholeFile(file){if(!file)return;if(!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf'){note('Selecciona un archivo PDF.',true);return}openPdf(file)}
$('#sample').onclick=()=>openPdf(null,1);
$('#sample-grid').onclick=()=>openPdf(null,3);
$('#sample-again').onclick=()=>openPdf(null,currentProfile()?.grid?4:2);
$('#upload').onclick=()=>$('#file').click();
$('#file').onchange=e=>wholeFile(e.target.files[0]);
const drop=$('#drop');
for(const t of ['dragenter','dragover'])drop.addEventListener(t,e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();drop.classList.add('drag')});
for(const t of ['dragleave','drop'])drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('drag');if(t==='drop')wholeFile(e.dataTransfer.files[0])});
function noticeFor(p,catalog=things){
 const missing=keys.filter(k=>!p.fields[k]?.trim()).length+(!p.image?1:0);
 const refkey=p.fields.ref?.trim().toUpperCase();
 const duplicate=!!refkey&&catalog.some(z=>z!==p&&z.fields.ref?.trim().toUpperCase()===refkey);
 return {missing,duplicate};
}
function tabs(){
 const item=$('#products');item.replaceChildren();
 for(const [i,p] of things.entries()){
  const b=el('button','tab');b.type='button'; b.setAttribute('aria-pressed',String(i===chosen));b.onclick=()=>choose(i);
  b.append(el('span','dot '+(noticeFor(p).missing||noticeFor(p).duplicate?'':'ok')),el('strong','',p.fields.name||`Ficha ${i+1}`),el('span','',p.fields.ref||''));
  item.append(b);
 }
}
function quality(){
 const p=things[chosen];if(!p)return;
 const q=$('#quality'); const {missing,duplicate}=noticeFor(p);
 q.textContent=duplicate?'Referencia duplicada':missing?missing+' '+(missing===1?'por revisar':'por revisar'):'Datos completos';
 q.className='badge '+(duplicate||missing?'pending':'ok');
 const keyed=t=>t.fields.name?.trim()&&t.fields.ref?.trim();
 single.disabled=!keyed(p);ref.disabled=things.some(t=>!keyed(t));$('#single-id').disabled=single.disabled;$('#export-id').disabled=ref.disabled;
 ref.title=ref.disabled?'Cada ficha necesita al menos producto y referencia.':'Descargar un PDF con una página por producto';
}
function renderEditor(){
 const p=things[chosen], target=$('#editor');target.replaceChildren();if(!p)return;
 const visual=el('div','record');
 let im;if(p.image){im=el('img','product-image');im.src=p.image;im.alt='Imagen del producto'}else im=el('div','product-image','Sin imagen asignada');
 const head=el('div'), title=el('h4','',p.fields.name||'Producto sin nombre');title.id='product-title';
 const sub=el('p','',p.fields.ref||'Sin referencia');sub.id='ref-title';head.append(title,sub);
 const replace=el('button','small','Subir imagen');replace.type='button';
 const pic=el('input');pic.hidden=true;pic.type='file';pic.accept='image/png,image/jpeg,image/webp';replace.onclick=()=>pic.click();
 pic.onchange=async()=>{const f=pic.files[0];if(!f)return;if(f.size>8*1024*1024){note('Usa una imagen de hasta 8 MB.',true);return}try{const b=await createImageBitmap(f);const c=document.createElement('canvas'),s=Math.min(1,1000/Math.max(b.width,b.height));c.width=Math.round(s*b.width);c.height=Math.round(s*b.height);let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(b,0,0,c.width,c.height);b.close();p.image=c.toDataURL('image/jpeg',.9);if(p===things[chosen])renderEditor();tabs();quality();note('Imagen añadida a la ficha.')}catch{note('No se pudo abrir la imagen.',true)}};
 head.append(replace,pic);visual.append(im,head);target.append(visual);
 for(const key of keys){
  const cfg=specs[key], row=el('div','field'), lab=el('label','',cfg.title);
  const meta=el('span','field-meta');
  const inp=el(key==='notes'?'textarea':'input');inp.id='edit-'+key;inp.setAttribute('aria-label',cfg.title);inp.value=p.fields[key]||'';inp.maxLength=cfg.max;inp.placeholder='Pendiente';
  lab.htmlFor=inp.id;lab.append(meta,inp);const update=()=>{meta.textContent=!inp.value.trim()?'Falta':p.changed[key]?'Editado':p.source[key]?'Del PDF':'Añadido';meta.classList.toggle('pending',!inp.value.trim());inp.classList.toggle('absent',!inp.value.trim())};update();
  inp.oninput=()=>{p.fields[key]=inp.value;p.changed[key]=true;update();tabs();quality();title.textContent=p.fields.name||'Producto sin nombre';sub.textContent=p.fields.ref||'Sin referencia'};
  row.append(lab);
  if(p.source[key]){
   const go=el('button','small','Ver origen');go.type='button';go.setAttribute('aria-label','Ver origen de '+cfg.title.toLowerCase());
   go.onclick=async()=>{if(shownPage!==p.page)await showPage(p.page);if(p!==things[chosen])return;setCrop(false);drawBox(p.source[key]);$('#origin-tip').textContent=cfg.title+' · Página '+p.page+(p.changed[key]?' · valor original':'');if(matchMedia('(max-width:640px)').matches)paper.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})};row.append(go);
  }
  target.append(row);
 }
}
function setCrop(on){if(on&&zone)setZone(null);cropMode=on;start=null;paper.classList.toggle('cropping',on);$('#crop').setAttribute('aria-pressed',String(on));$('#crop').textContent=on?'Cancelar recorte':'Recortar imagen';if(on){drawBox(null);$('#origin-tip').textContent='Arrastra un rectángulo alrededor de la imagen del producto.'}}
function drawBox(box){activeBox=box;marker.hidden=!box;if(box)for(const [k,v] of Object.entries({left:box.x,top:box.y,width:box.w,height:box.h}))marker.style[k]=(v*100)+'%'}
function cropFrom(c,b){const o=document.createElement('canvas');o.width=Math.max(1,Math.round(c.width*b.w));o.height=Math.max(1,Math.round(c.height*b.h));o.getContext('2d').drawImage(c,b.x*c.width,b.y*c.height,b.w*c.width,b.h*c.height,0,0,o.width,o.height);return o.toDataURL('image/jpeg',.9)}
function point(e){let r=paper.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))]}
function rect(a,b){return {x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),w:Math.abs(a[0]-b[0]),h:Math.abs(a[1]-b[1])}}
paper.onpointerdown=e=>{if((!cropMode&&!zone)||!pageImage||e.button!==0)return;e.preventDefault();start=point(e);paper.setPointerCapture(e.pointerId)};
paper.onpointermove=e=>{if(start)drawBox(rect(start,point(e)))};
paper.onpointerup=e=>{if(!start||!pageImage)return;const b=rect(start,point(e));start=null;if(b.w<.02||b.h<.013)return;if(zone&&draft){teachBox(b);return}things[chosen].image=cropFrom(pageImage,b);setCrop(false);drawBox(b);renderEditor();tabs();quality();$('#origin-tip').textContent='Imagen recortada del PDF y añadida a la ficha.'};
paper.onpointercancel=()=>{start=null;drawBox(null)};
$('#crop').onclick=()=>{if(pageImage)setCrop(!cropMode)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&zone){setZone(null);drawBox(null)}else if(e.key==='Escape'&&cropMode){setCrop(false);drawBox(null)}});
async function uniquePhoto(page,vp){
 const list=await page.getOperatorList(),O=lib.OPS, pictures=[];
 const unit=[1,0,0,1,0,0],stack=[];let m=unit;
 const combine=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 for(let i=0;i<list.fnArray.length;i++){
  const op=list.fnArray[i],args=list.argsArray[i];
  if(op===O.save||op===O.paintFormXObjectBegin){stack.push(m);if(op===O.paintFormXObjectBegin&&args?.[0]?.length===6)m=combine(m,args[0]);continue}
  if(op===O.restore||op===O.paintFormXObjectEnd){m=stack.pop()||unit;continue}
  if(op===O.transform){m=combine(m,args);continue}
  if(op!==O.paintImageXObject&&op!==O.paintInlineImageXObject)continue;
  const corners=[[0,0],[0,1],[1,0],[1,1]].map(([x,y])=>vp.convertToViewportPoint(m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]));
  const xs=corners.map(v=>v[0]),ys=corners.map(v=>v[1]);
  const x=Math.min(...xs)/vp.width,y=Math.min(...ys)/vp.height,w=(Math.max(...xs)-Math.min(...xs))/vp.width,h=(Math.max(...ys)-Math.min(...ys))/vp.height;
  if(x>=0&&y>=0&&x+w<=1.001&&y+h<=1.001&&w>.16&&h>.115&&w*h<.52)pictures.push({x,y,w,h});
 }
 return pictures.length===1?pictures[0]:null;
}
function fixtureImage(c,base){return cropFrom(c,{x:58/base.width,y:(base.height-581)/base.height,w:192/base.width,h:135/base.height})}
async function drawPage(page,base){
 const vp=page.getViewport({scale:Math.min(2,1060/base.width,1700/base.height)}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
 await page.render({canvasContext:c.getContext('2d',{alpha:false}),canvas:c,viewport:vp}).promise;return c;
}
async function choose(i){
 if(draft)setZone(null);
 chosen=i; const p=things[i];if(!p)return;
 tabs();renderEditor();quality();await showPage(p.page);
}
$('#prev').onclick=()=>showPage(shownPage-1);
$('#next').onclick=()=>showPage(shownPage+1);
async function showPage(number){
 if(!doc||number<1||number>doc.numPages)return;
 if(zone)setZone(null);
 const p=things[chosen];shownPage=number;
 $('#prev').disabled=number===1;$('#next').disabled=number===doc.numPages;
 setCrop(false);drawBox(null);pageImage=null;$('#crop').disabled=true;
 $('#page-label').textContent='Página '+number+' / '+doc.numPages;
 $('#grid-markers').replaceChildren();
 $('#origin-tip').textContent='Pulsa «Ver origen» junto a un dato para localizarlo.';
 const ticket=++renderSerial;
 try {
   const page=await doc.getPage(number);const base=page.getViewport({scale:1});const c=await drawPage(page,base);
   if(ticket!==renderSerial)return;
   c.id='page-canvas';c.setAttribute('aria-label','Página '+number+' del catálogo');paper.querySelector('canvas').replaceWith(c);pageImage=c;$('#crop').disabled=false;
   if(number===p.page&&(p.imageBox||(p.fixture&&!p.profile&&Object.keys(p.fields).length))&&!p.image){p.image=p.imageBox?cropFrom(c,p.imageBox):fixtureImage(c,base);renderEditor();tabs();quality()}
 }catch(e){if(ticket===renderSerial){$('#origin-tip').textContent='No se pudo dibujar la página. Los campos siguen disponibles.';console.warn('Vista previa no disponible:',e?.name)}}
}
function pdfValue(s){return String(s||'').trim().normalize('NFC').replace(/[\x00-\x1f]+/g,' ').replace(/[^\u0020-\u00ff\u2010-\u203a\u20ac]/gu,'?')}
function putPhoto(pdf,img,x,y,w,h){
 if(!img)return;
 const info=pdf.getImageProperties(img);
 const sc=Math.min(w/info.width,h/info.height),ww=info.width*sc,hh=info.height*sc;
 pdf.addImage(img,'JPEG',x+(w-ww)/2,y+(h-hh)/2,ww,hh,undefined,'FAST');
}
function pdfPage(pdf,p,num,total,mode,catalog){
 const editorial=mode==='editorial';
 const color=editorial?'#5c2c95':'#27222b', dark=editorial?'#241832':'#1c1b1e';
 const accent=editorial?'#ebd9f9':'#e5e3e5';
 const tinted=editorial?'#f2ebf6':'#f0eef1';
 const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight(),m=46;
 const rect=(x,y,w,h,c)=>{pdf.setFillColor(c);pdf.rect(x,y,w,h,'F')};
 const txt=(t,x,y,size,c='#27212b',bold=false,opts)=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(c);pdf.text(t,x,y,opts)};
 rect(0,0,w,181,dark);rect(m,41,23,3,accent);
 txt('OFICINA DE BOLSILLO  /  FICHA TÉCNICA',m,64,10,accent,true);
 pdf.setFont('helvetica','bold');pdf.setFontSize(28);
 const heading=pdf.splitTextToSize(pdfValue(p.fields.name),w-2*m);
 txt(heading,m,105,28,'#ffffff',true);
 txt('REF. '+pdfValue(p.fields.ref),m,166,11,accent,true);
 rect(m,211,w-2*m,222,tinted);
 if(p.image)putPhoto(pdf,p.image,m+10,221,w-2*m-20,202);
 else txt('Imagen pendiente',w/2,326,14,color,false,{align:'center'});
 let y=467;
 for(const k of ['family','material','size','notes']){
   const content=pdfValue(p.fields[k])||'Pendiente de confirmar';
   txt(specs[k].title.toUpperCase(),m,y,9,color,true);
   pdf.setFont('helvetica','normal');pdf.setFontSize(12);
   const lines=pdf.splitTextToSize(content,w-2*m);txt(lines,m,y+17,12,content==='Pendiente de confirmar'?'#874512':dark);
   y+=32+Math.max(1,lines.length)*14;
 }
 pdf.setDrawColor(tinted);pdf.line(m,h-80,w-m,h-80);
 const {missing,duplicate}=noticeFor(p,catalog);
 txt(missing||duplicate?'BORRADOR  /  REVISIÓN PENDIENTE':'FICHA DE PRODUCTO',m,h-63,9,color,true);
 txt(p.fixture?'Producto ficticio · No usar como documentación de seguridad':'Verifica los datos con el catálogo del fabricante.',m,h-46,8);
 txt(String(num).padStart(2,'0')+' / '+String(total).padStart(2,'0'),w-m,h-46,9,color,true,{align:'right'});
}
function download(items,one=false,overrides={}){
 try{
  if(!items.every(p=>p.fields.ref?.trim()&&p.fields.name?.trim()))return;
  const PDF=window.jspdf?.jsPDF;if(!PDF)throw Error('export');
  const pdf=new PDF({orientation:'portrait',unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true});
  pdf.setProperties({title:one?pdfValue(items[0].fields.name):'Lote de fichas de producto',creator:'Oficina de bolsillo'});
  items.forEach((p,i)=>{if(i)pdf.addPage();pdfPage(pdf,p,i+1,items.length,overrides.template||$('#template').value,overrides.catalog||things)});
  const slug=one?items[0].fields.ref.replace(/[^\w-]/g,'-').slice(0,48):'lote';
  pdf.save(overrides.filename||'Fichas-'+(slug||'producto')+'.pdf');
  (overrides.note||note)(one?'Ficha exportada a PDF.':items.length+' fichas exportadas en un solo PDF.');
 }catch(e){(overrides.note||note)('No se pudo crear el PDF. Prueba a volver a abrir la ficha.',true);console.warn('Exportación:',e?.name)}
}
ref.onclick=()=>download(things);
single.onclick=()=>download([things[chosen]],true);
function currentProfile(){return profiles.find(p=>p.id===$('#provider').value)}
function updateProviders(picked=''){
 const selector=$('#provider');selector.replaceChildren(new Option('Detectar campos automáticamente',''));
 profiles.forEach(p=>selector.add(new Option(p.name,p.id)));
 selector.value=profiles.some(p=>p.id===picked)?picked:'';
 const profile=currentProfile(),msg=$('#provider-note');
 $('#manage-profile').hidden=!profile;
 $('#sample-again').hidden=!profile;
 $('#sample-again').textContent=profile?.grid?'Probar segunda cuadrícula con este formato →':'Probar segundo catálogo con este formato →';
 msg.hidden=!profile;
 msg.textContent=profile?'Se usará este formato en el siguiente PDF. Las zonas se guardan solo en este navegador.':'';
}
function endTeaching(){
 if(!draft)return;
 draft=null;setZone(null);drawBox(null);$('#grid-markers').replaceChildren();$('#training').hidden=true;document.body.classList.remove('training-active');
}
function setZone(k){
 zone=k;start=null;paper.classList.toggle('cropping',!!zone||cropMode);if(draft)showTraining();
}
function teachBox(b){
 if(!draft||!zone)return;
 const page=workRows[shownPage];if(!page)return;
 const k=zone;
 if(shownPage!==draft.page){trainingMessage('Vuelve a la página '+draft.page+' para seguir enseñando este formato.');setZone(null);return}
 if(k==='repeat-x'||k==='repeat-y'){
   const axis=k.slice(-1),d=measureRepeat(page.rows,page.size,draft.zones.ref,b,axis);
   if(d===null){trainingMessage('Marca solo el valor de la referencia '+(axis==='x'?'a la derecha':'justo debajo')+' de la primera tarjeta.');return}
   draft.grid[axis==='x'?'dx':'dy']=d;setZone(null);drawBox(b);trainingMessage('Separación '+(axis==='x'?'horizontal':'vertical')+' guardada.');return;
 }
 if(k!=='image'&&!zoneMatches(page.rows,page.size,b).length){trainingMessage('No hay texto dentro del recuadro. Prueba a marcar el valor con un recuadro un poco mayor.');return}
 draft.zones[k]=b;setZone(null);drawBox(b);trainingMessage(slots[k]+' guardado en el borrador.');
}
function trainingMessage(t){$('#zone-state').textContent=t}
function showTraining(){
 const target=$('#zones');target.replaceChildren();if(!draft)return;
 for(const [k,v] of Object.entries(slots)){
   const existing=boxOK(draft.zones[k]);
   const b=el('button','zone-button',v+(existing?' ✓':''));b.type='button';b.dataset.marked=String(existing);
   b.setAttribute('aria-pressed',String(zone===k));
   b.setAttribute('aria-label',(existing?'Volver a marcar ':'Marcar ')+v.toLowerCase());
   b.onclick=async()=>{
    setCrop(false);
    if(shownPage!==draft.page||!pageImage)await showPage(draft.page);
    if(!draft||!pageImage)return;
    const toggle=zone===k?null:k;setZone(toggle);drawBox(draft.zones[k]||null);
    if(toggle){trainingMessage('Marca «'+slots[k]+'» en el catálogo, dibujando un recuadro alrededor del valor.');$('#origin-tip').textContent='Marcando '+slots[k]+' para guardar el formato.';if(matchMedia('(max-width:640px)').matches)paper.scrollIntoView({block:'center',behavior:'instant'})}
   };
   target.append(b);
 }
 const p=things[chosen],hasDetected=p?.page===draft.page&&!!p?.valueSource?.ref&&!!p?.valueSource?.name;
 $('#suggest').disabled=!hasDetected;
 syncGrid();
}
$('#provider').onchange=()=>updateProviders($('#provider').value);
$('#manage-profile').onclick=()=>{const p=currentProfile();if(!p)return;$('#manage-name').textContent=p.name;$('#manage-dialog').showModal()};
$('#remove-profile').onclick=()=>{
 const p=currentProfile();if(!p)return;
 const next=profiles.filter(t=>t.id!==p.id);
 if(!stashProfiles(next)){note('El navegador no ha permitido borrar el formato.',true);return}
 profiles=next;updateProviders();$('#manage-dialog').close();note('Formato «'+p.name+'» eliminado de este navegador.');
};
$('#teach').onclick=()=>{
 const page=workRows[shownPage];if(!page||!pageImage){note('Primero abre una página del catálogo y espera a que se dibuje.',true);return}
 if(!page.rows.length){note('Esta página no tiene texto seleccionable. Usa una página con texto para crear el formato.',true);return}
 if(draft){$('#supplier-name').focus();return}
 draft={page:shownPage,aspect:page.size.w/page.size.h,zones:{},grid:null};
 $('#multi-grid').checked=!!activePattern?.grid;
 if(activePattern?.grid){const g=activePattern.grid;draft.grid={...g};$('#grid-cols').value=g.cols;$('#grid-rows').value=g.rows}
 $('#training').hidden=false;document.body.classList.add('training-active');
 $('#supplier-name').value=usingSample?'Taller Norte':'';
 $('#training-hint').textContent='Página de ejemplo: '+shownPage+'. Marca los valores, no los títulos. Si la página tiene varios productos, activa la cuadrícula.';
 showTraining();trainingMessage('Referencia y producto son obligatorios.');
 $('#supplier-name').focus();
};
$('#supplier-name').oninput=()=>{if(draft)syncGrid()};
$('#cancel-teach').onclick=()=>{endTeaching();$('#teach').focus()};
$('#suggest').onclick=()=>{
 if(!draft)return;
 const p=things[chosen];if(p?.page!==draft.page||!p.valueSource)return;
 const baseZones=activePattern?.grid?activePattern.zones:p.valueSource;
 for(const [k,box] of Object.entries(baseZones))if(boxOK(box)&&!draft.zones[k])draft.zones[k]=box;
 if(p.imageBox&&boxOK(p.imageBox)&&!draft.zones.image)draft.zones.image=p.imageBox;
 else if(p.fixture&&p.image&&!draft.zones.image){const a=workRows[draft.page].size;draft.zones.image={x:58/a.w,y:(a.h-581)/a.h,w:192/a.w,h:135/a.h}}
 if(p.fixture&&!activePattern?.grid&&!draft.zones.size){const a=workRows[draft.page].size;draft.zones.size={x:273/a.w,y:(a.h-430)/a.h,w:220/a.w,h:23/a.h}}
 showTraining();trainingMessage('Posiciones copiadas del catálogo. Puedes ajustar cualquier campo.');
};
$('#save-profile').onclick=()=>{
 if(!draft)return;
 const name=$('#supplier-name').value.trim().slice(0,60);
 if(!name||!boxOK(draft.zones.ref)||!boxOK(draft.zones.name)||(draft.grid&&!rooms(draft.zones,draft.grid).length))return;
 if(profiles.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase())){trainingMessage('Ya existe un formato con ese nombre. Añade un nombre distinto para esta versión.');return}
 if(profiles.length>=30){trainingMessage('Hay 30 formatos guardados. Elimina uno que ya no uses antes de guardar otro.');return}
 const p={name,id:crypto.randomUUID(),zones:draft.zones,aspect:draft.aspect,...(draft.grid?{grid:draft.grid}:{})};
 const next=[p,...profiles];
 if(!stashProfiles(next)){trainingMessage('Tu navegador no permite guardar formatos. Prueba fuera del modo privado.');return}
 profiles=next;updateProviders(p.id);endTeaching();note('Formato «'+p.name+'» guardado. Ya puedes abrir otro catálogo con esas posiciones.');
 $('#provider').focus();
};
updateProviders();

function syncGrid(){
 if(!draft)return;
 const enabled=!!draft.grid,g=draft.grid;
 $('#grid-settings').hidden=!enabled;
 const ready=boxOK(draft.zones.ref)&&boxOK(draft.zones.name);
 const matches=enabled?rooms(draft.zones,g):[];
 $('#grid-preview').disabled=!matches.length;
 $('#grid-x').disabled=!enabled||!boxOK(draft.zones.ref)||g.cols<2;
 $('#grid-y').disabled=!enabled||!boxOK(draft.zones.ref)||g.rows<2;
 $('#grid-x').setAttribute('aria-pressed',String(zone==='repeat-x'));
 $('#grid-y').setAttribute('aria-pressed',String(zone==='repeat-y'));
 $('#grid-status').textContent=enabled?(matches.length?matches.length+' casillas por página. Se saltan las que no traen referencia y nombre.':!ready?'Primero marca referencia y producto de la primera tarjeta.':!hasGrid(g)?'Completa la separación y elige de 2 a 30 casillas.':'Alguna zona queda fuera del papel. Revisa las repeticiones.'):'';
 $('#save-profile').disabled=!ready||!$('#supplier-name').value.trim()||(enabled&&!matches.length);
}
$('#multi-grid').onchange=()=>{
 if(!draft)return;
 draft.grid=$('#multi-grid').checked?{cols:Number($('#grid-cols').value),rows:Number($('#grid-rows').value),dx:null,dy:null}:null;
 setZone(null);$('#grid-markers').replaceChildren();
};
for(const [id,k] of [['#grid-cols','cols'],['#grid-rows','rows']])$(id).oninput=()=>{if(draft?.grid){draft.grid[k]=Number($(id).value);$('#grid-markers').replaceChildren();syncGrid()}};
for(const axis of ['x','y'])$('#grid-'+axis).onclick=async()=>{
 if(!draft?.grid)return;
 setCrop(false);
 if(shownPage!==draft.page||!pageImage)await showPage(draft.page);
 if(!draft||!pageImage)return;
 setZone('repeat-'+axis);drawBox(null);$('#grid-markers').replaceChildren();
 const msg='Marca solo la referencia de la tarjeta '+(axis==='x'?'de al lado.':'justo debajo.');
 trainingMessage(msg);$('#origin-tip').textContent=msg;
 if(matchMedia('(max-width:640px)').matches)paper.scrollIntoView({block:'center',behavior:'instant'});
};
$('#grid-preview').onclick=async()=>{
 if(!draft?.grid)return;
 if(shownPage!==draft.page||!pageImage)await showPage(draft.page);
 if(!draft?.grid)return;
 setZone(null);drawBox(null);
 const wrap=$('#grid-markers');wrap.replaceChildren();
 const all=rooms(draft.zones,draft.grid);
 for(const [i,z] of all.entries()){const tag=el('div','grid-reference');tag.append(el('span','',String(i+1)));for(const [k,v] of Object.entries({left:z.ref.x,top:z.ref.y,width:z.ref.w,height:z.ref.h}))tag.style[k]=v*100+'%';wrap.append(tag)}
 trainingMessage(all.length+' zonas de referencia señaladas sobre el PDF.');
 if(matchMedia('(max-width:640px)').matches)paper.scrollIntoView({block:'center',behavior:'instant'});
};

function exportIndesign(items,notify=note){
 if(!items.length||items.some(x=>!x.fields.ref?.trim()||!x.fields.name?.trim())){notify('Cada ficha necesita al menos una referencia y un nombre.',true);return}
 try{
  const result=buildIndesign(items),url=URL.createObjectURL(new Blob([result.data],{type:'application/zip'}));
  const link=el('a');link.href=url;link.download=items.length===1?'Ficha-InDesign.zip':'Fichas-InDesign.zip';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  notify('Paquete de InDesign: '+items.length+(items.length===1?' ficha':' fichas')+' y '+result.images+(result.images===1?' imagen':' imágenes')+'.'+(result.without.length?' '+result.without.length+' sin imagen.':''));
 }catch{notify('No se pudo preparar el paquete de InDesign.',true)}
}
$('#export-id').onclick=()=>exportIndesign(things);
$('#single-id').onclick=()=>exportIndesign([things[chosen]]);
startComparator({indesign:exportIndesign,pdfLibrary:async()=>{await init();return lib},drawPage,cropImage:cropFrom,findImage:uniquePhoto,assets:asset,
 savePDF:(items,callback,filename='Fichas-nuevas-y-modificadas.pdf')=>download(items,false,{catalog:items,filename,template:'editorial',note:callback})});
