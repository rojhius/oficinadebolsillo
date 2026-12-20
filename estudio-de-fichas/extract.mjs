export const specs={
 ref:{title:'Referencia',match:/^(?:(?:ref(?:erencia)?\.?|sku|c[oó]digo)(?:\s*[:\-]\s*|\s+|$))(.*)$/i,max:48},
 name:{title:'Producto',match:/^(?:producto|art[ií]culo|nombre)\s*[:\-]\s*(.*)$/i,max:100},
 family:{title:'Familia',match:/^(?:familia|categor[ií]a|tipo)\s*[:\-]\s*(.*)$/i,max:90},
 material:{title:'Material',match:/^(?:material(?:es)?|composici[oó]n)\s*[:\-]\s*(.*)$/i,max:110},
 size:{title:'Talla / medidas',match:/^(?:tallas?|medidas?|dimensiones?)\s*[:\-]\s*(.*)$/i,max:85},
 notes:{title:'Descripción',match:/^(?:descripci[oó]n|detalle|notas?)\s*[:\-]\s*(.*)$/i,max:320}
};
export function readRows(textContent, vp){
 const out=[];
 for(const a of textContent.items){
   if(!a.str?.trim()||!a.transform)continue;
   const [x,y]=vp.convertToViewportPoint(a.transform[4],a.transform[5]);
   const h=Math.max(9,Math.abs(a.height)||10);
   let r=out.find(q=>Math.abs(q.y-y)<3 && Math.min(Math.abs(q.x+q.w-x),Math.abs(x+a.width-q.x))<45);
   if(!r)out.push({x,y,h,w:a.width,words:[{x,s:a.str.trim()}]});
   else{const rx=Math.min(r.x,x);r.w=Math.max(r.x+r.w,x+a.width)-rx;r.x=rx;r.h=Math.max(r.h,h);r.words.push({x,s:a.str.trim()})}
 }
 return out.sort((a,b)=>a.y-b.y||a.x-b.x).map(({words,...r})=>({...r,s:words.sort((a,b)=>a.x-b.x).map(a=>a.s).join(' ').replace(/\s+([:;,])/g,'$1').replace(/\s+/g,' ')}));
}
function matched(s){for(const [k,v] of Object.entries(specs)){const m=s.match(v.match);if(m)return [k,m[1].trim()]}return []}
export function extractPage(rows,page,size){
 const fixture=rows.some(r=>r.s.includes('TALLER NORTE  /  CATÁLOGO DE MUESTRA')||r.s.includes('TALLER NORTE / CATÁLOGO DE MUESTRA'));
 const list=[];
 let p=null;
 for(let i=0;i<rows.length;i++){
  const r=rows[i];let [k,val]=matched(r.s);
  if(!k)continue;
  const buddy=rows[i+1];let end=r;
  if(!val&&buddy&&!matched(buddy.s)[0]&&Math.abs(buddy.x-r.x)<35 && buddy.y-r.y>3 && buddy.y-r.y<29){end=buddy;val=buddy.s;i++}
  if(!val)continue;
  if(k==='ref'&&(fixture||/^[\wÀ-ÿ][\wÀ-ÿ ._\/-]{0,47}$/.test(val))){
   if(!p||p.fields.ref){p={page,fields:{},source:{},valueSource:{},changed:{},image:'',fixture};list.push(p)}
  }
  if(!p&&k==='name'){p={page,fields:{},source:{},valueSource:{},changed:{},image:'',fixture};list.push(p)}
  if(!p||p.fields[k])continue;
  p.fields[k]=val.slice(0,specs[k].max);
  // Mark the value region independently of its label, with room for a longer value.
  const colonX=(end===r&&r.s.includes(':')) ? r.x+r.w*(r.s.indexOf(':')+1)/r.s.length : end.x;
  const x=Math.max(0,colonX-4)/size.w;
  p.valueSource[k]={x,y:Math.max(0,end.y-end.h-4)/size.h,w:Math.min(1-x,Math.max(end.w+12,k==='notes'?size.w*.55:size.w*.23)/size.w),h:(end.h+9)/size.h};
  p.source[k]={x:Math.min(r.x,end.x)/size.w,y:(r.y-r.h-4)/size.h,w:(Math.max(r.x+r.w,end.x+end.w)-Math.min(r.x,end.x)+8)/size.w,h:(end.y-r.y+r.h+9)/size.h}
 }
 return list;
}
