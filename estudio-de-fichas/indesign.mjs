import {zipSync,strToU8} from './vendor/fflate.mjs';

export const columns=['Referencia','Producto','Familia','Material','Talla','Descripcion','@Imagen'];
export function normalizeFolder(raw){
 const s=String(raw??'').trim().replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/,(_,a,b)=>a??b);
 if(!s||/[\x00-\x1f]/.test(s))return '';
 const win=/^[A-Za-z]:[\\/]/.test(s);
 if(!win&&!s.startsWith('/'))return '';
 if(/[<>|?*"]/.test(s)||s.split(/[\\/]+/).includes('..'))return '';
 const separator=win?'\\':'/';
 return (win?s.replace(/\//g,'\\'):s).replace(/[\\/]+$/,'')+separator;
}
export function csvForIndesign(rows,folder='',headers=['Referencia','Producto','Familia','Material','Talla','Descripcion','@Imagen']){
 const flat=v=>String(v??'').normalize('NFC').replace(/[\x00-\x1f\u007f]+/g,' ').replace(/\s+/gu,' ').trim();
 const quote=v=>'"'+v.replace(/"/g,'""')+'"';
 const safe=v=>/^[=+\-@＝＋−＠]/u.test(v)?"'"+v:v;
 const dir=folder.includes('\\')?'\\':'/';
 const content=rows.map(row=>headers.map((_,i)=>{
   const v=flat(row[i]); if(i===headers.length-1)return quote(v&&folder?folder+v.replace(/\//g,dir):v);
   return quote(safe(v));
 }).join(','));
 return '\uFEFF'+[headers.join(','),...content].join('\r\n')+'\r\n';
}
function jpeg(data){
 if(typeof data!=='string'||!/^data:image\/jpeg;base64,/i.test(data))return null;
 try{const b=atob(data.slice(data.indexOf(',')+1));if(b.length<6||b.charCodeAt(0)!==255||b.charCodeAt(1)!==216||b.charCodeAt(b.length-2)!==255||b.charCodeAt(b.length-1)!==217)return null;return Uint8Array.from(b,c=>c.charCodeAt(0))}catch{return null}
}
function slug(s){return String(s||'').normalize('NFKD').replace(/\p{Mark}+/gu,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,42)||'producto'}
export function buildIndesign(items){
 const files=Object.create(null),rows=[],without=[];
 for(const [i,p] of items.entries()){
  const f=p.fields;
  const bytes=jpeg(p.image);
  const name=bytes?`imagenes/${String(i+1).padStart(3,'0')}-${slug(f.ref)}.jpg`:'';
  if(bytes)files[name]=bytes;else without.push(f.ref||`Fila ${i+1}`);
  rows.push([f.ref,f.name,f.family,f.material,f.size,f.notes,name].map(v=>String(v??'')));
 }
 files['fichas.csv']=strToU8(csvForIndesign(rows,'',columns));
 files['Conectar-imagenes.html']=strToU8(linker(rows,items.length-without.length));
 files['LEEME.txt']=strToU8(guide(items.length,without));
 return {data:zipSync(files,{level:3}),images:items.length-without.length,without,rows};
}
function guide(total,without){
 const safeWithout=without.map(x=>String(x).replace(/[\r\n]/g,' ')).join(', ');
 return [
  'OFICINA DE BOLSILLO · PAQUETE PARA INDESIGN',
  `${total} fichas · ${total-without.length} imágenes JPEG`,
  '',
  '1. Extrae el ZIP en una carpeta y conserva los archivos juntos.',
  '2. Si el lote tiene imágenes, abre Conectar-imagenes.html en tu navegador. Copia la ruta de la carpeta que contiene este archivo (no la de la subcarpeta imagenes). Pégala y pulsa «Crear CSV para InDesign». Así el CSV saldrá con las rutas completas.',
  '3. Abre tu plantilla en Adobe InDesign y ve a Ventana > Utilidades > Combinación de datos. En el menú del panel, elige Seleccionar origen de datos.',
  '4. Usa fichas-indesign.csv si acabas de conectar imágenes. Si vas a combinar solo texto, usa fichas.csv directamente. Si InDesign pide el formato, selecciona UTF-8 y separador coma.',
  '5. Coloca los campos de texto y arrastra Imagen desde el panel a un marco gráfico. Activa Previsualizar, revisa un par de fichas y crea el documento combinado.',
  '',
  'No incluye un archivo .indd: los estilos y diseños son los de tu propia plantilla. No muevas la carpeta imagenes después de enlazar el CSV.',
  'Solo se incluye el contenido presente en la ficha. Las imágenes ausentes se dejan en blanco, sin sustituirlas por otras.',
  without.length?'Sin imagen: '+safeWithout:'',
  '',
  'Guía oficial de Adobe:',
  'https://helpx.adobe.com/indesign/desktop/automation-and-scripting/merge-data/merge-data.html'
 ].join('\r\n');
}
function linker(rows,imageCount){
 const payload=JSON.stringify(rows).replace(/[<>&\u2028\u2029]/g,x=>'\\u'+x.charCodeAt(0).toString(16).padStart(4,'0'));
 return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar imágenes · Estudio de fichas</title>
<style>body{margin:0;background:#f4eff7;color:#24172e;font:16px/1.5 system-ui,sans-serif}main{max-width:670px;margin:6vh auto;padding:24px}header{color:#6631a5;font-size:.85rem;font-weight:800;letter-spacing:.07em}h1{font-size:clamp(2rem,7vw,3.8rem);line-height:1.04;letter-spacing:-.05em;margin:.4em 0}label{display:block;font-weight:700}input{box-sizing:border-box;width:100%;margin:7px 0;padding:12px;border-radius:8px;border:1px solid #bca9cd;background:white;font:inherit}button{min-height:44px;background:#60329a;color:#fff;border:0;padding:8px 15px;border-radius:9px;font:700 1rem system-ui;cursor:pointer}button:focus-visible,input:focus-visible{outline:3px solid #9460ce;outline-offset:3px}p,li{max-width:60ch}#status{font-weight:700;color:#5c318b}</style>
<main><header>OFICINA DE BOLSILLO / INDESIGN</header><h1>Conecta tus imágenes</h1>
<p>Este paquete contiene ${rows.length} fichas y ${imageCount} imágenes. Esta página funciona sin conexión.</p>
<ol><li>Extrae el ZIP y abre la carpeta que contiene <strong>este archivo</strong> y la subcarpeta <strong>imagenes</strong>.</li><li>Copia la ruta de esa carpeta. En Windows, puedes copiarla de la barra de direcciones del Explorador.</li></ol>
<form id="connection"><label for="folder">Ruta completa de la carpeta extraída</label><input id="folder" autocomplete="off" placeholder="C:\\Users\\Jordi\\Downloads\\Fichas-InDesign" required><button>Crear CSV para InDesign</button></form>
<p id="status" role="status"></p><p>Si solo combinas texto, usa <strong>fichas.csv</strong>. Si quieres incluir fotos, selecciona el nuevo <strong>fichas-indesign.csv</strong> como origen de datos en InDesign.</p></main>
<script>const rows=${payload}; const folderFn=${normalizeFolder.toString()}; const csv=${csvForIndesign.toString()};
document.getElementById('connection').addEventListener('submit',e=>{e.preventDefault();const p=folderFn(document.getElementById('folder').value),line=document.getElementById('status');if(!p){line.textContent='Pega una ruta completa: C:\\\\Carpeta en Windows o /Users/… en Mac.';return}const url=URL.createObjectURL(new Blob([csv(rows,p)],{type:'text/csv;charset=utf-8'}));let link=document.createElement('a');link.href=url;link.download='fichas-indesign.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);line.textContent='CSV listo. Selecciónalo en el panel Combinación de datos.'});</script></html>`;
}
