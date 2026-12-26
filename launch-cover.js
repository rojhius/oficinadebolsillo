(()=>{
 const cover=document.getElementById('office-launch-cover'),img=cover.querySelector('img'),skip=document.getElementById('office-launch-skip');
 const query=new URLSearchParams(location.search);
 if(query.has('bridge')||query.has('draft')||query.has('review')||query.has('agent-report')||query.has('equipo')||(location.hash&&location.hash!=='#inicio'))return;
 let timer,limit; const close=()=>{clearTimeout(timer);clearTimeout(limit);if(cover.open)cover.close()};
 try{cover.showModal()}catch{return}
 const show=()=>{clearTimeout(timer);timer=setTimeout(close,4000)};
 if(img.complete)show();else{img.addEventListener('load',show,{once:true});img.addEventListener('error',close,{once:true})}
 limit=setTimeout(close,9000);
 skip.addEventListener('click',()=>{try{const p=document.documentElement.requestFullscreen?.({navigationUI:'hide'});p?.catch(()=>{})}catch{}close()});
 cover.addEventListener('close',()=>{clearTimeout(timer);clearTimeout(limit)},{once:true});
})();
