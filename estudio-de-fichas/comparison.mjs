import {specs} from './extract.mjs?v=4';
export const labels={added:'Nuevas',changed:'Modificadas',missing:'No aparecen',review:'Por revisar',same:'Sin cambios'};
export const comparatorFields=Object.keys(specs).filter(k=>k!=='ref');
const clean=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
const refKey=s=>clean(s).normalize('NFKC').replace(/[‐‑‒–—−]/gu,'-').replace(/\s+/gu,'').toUpperCase();
const fieldKey=s=>clean(s).replace(/[‐‑‒–—−]/gu,'-').toLocaleLowerCase('es');
export function compareRows(before,after){
 const collect=rows=>{
  const by=new Map();let unkeyed=0;
  for(const item of rows){const key=refKey(item.fields.ref);if(!key){unkeyed++;continue}
   const same=by.get(key)||[]; same.push(item);by.set(key,same)}
  return {by,unkeyed}
 };
 const aa=collect(before),bb=collect(after),out=[],counts=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));
 for(const key of new Set([...aa.by.keys(),...bb.by.keys()])){
   const olds=aa.by.get(key)||[],news=bb.by.get(key)||[],a=olds[0],b=news[0];
   let status,reason='',fields=[];
   if(olds.length>1||news.length>1){status='review';reason='Referencia duplicada. Comprueba las páginas antes de decidir.'}
   else if((a&&!clean(a.fields.name))||(b&&!clean(b.fields.name))){status='review';reason='Falta el nombre del producto en uno de los PDF.'}
   else if(!a){status='added'}
   else if(!b){status='missing'}
   else {
    fields=comparatorFields.flatMap(k=>{
      const before=clean(a.fields[k]),after=clean(b.fields[k]);
      return fieldKey(before)===fieldKey(after)?[]:[{key:k,label:specs[k].title,before,after,uncertain:!before||!after}];
    });
    if(fields.some(x=>x.uncertain)){status='review';reason='Un dato solo se detectó en uno de los PDF. Confírmalo antes de tratarlo como un cambio.'}
    else status=fields.length?'changed':'same';
   }
   counts[status]++;
   out.push({key,ref:b?.fields.ref||a?.fields.ref||key,name:b?.fields.name||a?.fields.name||'Sin nombre',status,reason,fields,before:a,after:b,oldPages:olds.map(x=>x.page),newPages:news.map(x=>x.page)});
 }
 const priority=['changed','added','missing','review','same'];
 return {rows:out.sort((x,y)=>priority.indexOf(x.status)-priority.indexOf(y.status)||x.key.localeCompare(y.key,'es',{numeric:true})),counts,unkeyed:aa.unkeyed+bb.unkeyed};
}
