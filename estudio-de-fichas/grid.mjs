import {boxOK,zoneMatches,fromProfile} from './profiles.mjs?v=3';
export function hasGrid(g){return g&&Number.isInteger(g.cols)&&Number.isInteger(g.rows)&&g.cols>=1&&g.cols<=6&&g.rows>=1&&g.rows<=10&&g.cols*g.rows>=2&&g.cols*g.rows<=30&&(g.cols===1||(Number.isFinite(g.dx)&&g.dx>.015&&g.dx<1))&&(g.rows===1||(Number.isFinite(g.dy)&&g.dy>.015&&g.dy<1))}
export function shifted(b,x,y){return {...b,x:b.x+x,y:b.y+y}}
export function rooms(zones,g){
 if(!hasGrid(g)||!boxOK(zones?.ref)||!boxOK(zones?.name))return [];
 const all=[];
 for(let r=0;r<g.rows;r++)for(let c=0;c<g.cols;c++){
  const z=Object.fromEntries(Object.entries(zones).map(([k,b])=>[k,shifted(b,c*(g.dx||0),r*(g.dy||0))]));
  if(!Object.values(z).every(boxOK))return [];
  all.push(z);
 }
 return all;
}
export function readGrid(rows,page,size,profile){
 if(!profile?.grid)return [fromProfile(rows,page,size,profile)].filter(Boolean);
 const result=[];
 for(const [i,zones] of rooms(profile.zones,profile.grid).entries()){
   const p=fromProfile(rows,page,size,{...profile,zones});
   if(p){p.cell=i+1;result.push(p)}
 }
 return result;
}
export function measureRepeat(rows,size,first,selection,axis){
 const a=zoneMatches(rows,size,first),b=zoneMatches(rows,size,selection);
 if(a.length!==1||b.length!==1)return null;
 const x=(b[0].x-a[0].x)/size.w,y=(b[0].y-a[0].y)/size.h;
 if(axis==='x'&&x>.022&&Math.abs(y)<.022)return x;
 if(axis==='y'&&y>.022&&Math.abs(x)<.022)return y;
 return null;
}
export function gridExample(){
 const w=595.276,h=841.89;
 const rect=(x,y,wid,hei)=>({x:x/w,y:y/h,w:wid/w,h:hei/h});
 const value=(dy)=>rect(136,128+dy-12,143,17);
 return {id:'sample-grid',name:'Ejemplo de cuadrícula',aspect:w/h,
  grid:{cols:2,rows:3,dx:272/w,dy:216/h},
  zones:{ref:value(33),name:value(67),family:rect(42,128+152,90,16),material:value(101),size:value(135),notes:value(169),image:rect(45,128+69.42,89,62.58)}
 };
}
