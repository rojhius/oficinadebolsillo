import {specs} from './extract.mjs';
export const slots={...Object.fromEntries(Object.entries(specs).map(([k,s])=>[k,s.title])),image:'Imagen'};
const STORE='oficina-fichas:proveedores:v1';
export function boxOK(b){return b&&['x','y','w','h'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k]))&&b.x>=0&&b.y>=0&&b.w>=.01&&b.h>=.007&&b.x+b.w<=1.002&&b.y+b.h<=1.002}
function isProfile(p){return p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=60&&Number.isFinite(p.aspect)&&p.aspect>0&&boxOK(p.zones?.ref)&&boxOK(p.zones?.name)}
export function loadProfiles(){
  try{const a=JSON.parse(localStorage.getItem(STORE)||'[]');return Array.isArray(a)?a.filter(isProfile).slice(0,30):[]}catch{return []}
}
export function stashProfiles(a){try{localStorage.setItem(STORE,JSON.stringify(a));return true}catch{return false}}
export function zoneMatches(rows,size,b) {
  if(!boxOK(b)||!size.w||!size.h)return [];
  return rows.filter(r=>{
    const y=(r.y-r.h*.36)/size.h;
    const start=r.x/size.w,end=(r.x+r.w)/size.w;
    return y>=b.y&&y<=b.y+b.h&&Math.min(end,b.x+b.w)-Math.max(start,b.x)>=Math.min(.016,(end-start)*.45);
  });
}
function scrub(k,s){const spec=specs[k];const match=s.match(spec.match);return (match?match[1]:s).trim()}
export function fromProfile(rows,page,size,profile){
 if(!isProfile(profile)||Math.abs(size.w/size.h/profile.aspect-1)>.035)return null;
 const fields={},source={};
 for(const [k,spec] of Object.entries(specs)){
  const b=profile.zones[k];
  const candidates=zoneMatches(rows,size,b).map(r=>scrub(k,r.s)).filter(Boolean);
  if(!candidates.length||(k==='ref'&&candidates.length!==1))continue;
  const val=(k==='notes'?candidates.join(' '):candidates[0]).slice(0,spec.max).trim();
  if(!val)continue;
  if(k==='ref'&&(!/[0-9]/.test(val)&&!/[A-Z][-_]/.test(val)||!/^[\p{L}\p{N}][\p{L}\p{N} ._\/-]*$/u.test(val)))continue;
  fields[k]=val;source[k]=b;
 }
 if(!fields.name||!fields.ref||fields.name===fields.ref)return null;
 return {page,fields,source,valueSource:source,changed:{},image:'',fixture:rows.some(r=>/TALLER NORTE \/ CATÁLOGO DE MUESTRA/.test(r.s)),imageBox:boxOK(profile.zones.image)?profile.zones.image:null,profile:profile.name};
}
