const fs=require('fs');const nm='node_modules/';
const rd=(p)=>fs.readFileSync(p,'utf8');
const safe=(s)=>s.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
let pay=rd('/home/claude/pb/public/js/payment.js').replace(/^export /gm,'');
pay=`window.PBT_PAY=(function(){${pay}\nreturn {hasPayment,findPayment};})();`;
const libs={
 jszip:rd(nm+'jszip/dist/jszip.min.js'),
 pdf:rd(nm+'pdfjs-dist/build/pdf.min.js'),
 tesseract:rd(nm+'tesseract.js/dist/tesseract.min.js'),
 'pdf-worker':rd(nm+'pdfjs-dist/build/pdf.worker.min.js'),
 'ocr-worker':rd(nm+'tesseract.js/dist/worker.min.js'),
 'ocr-core':rd(nm+'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),
 'ocr-eng':fs.readFileSync(nm+'@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz').toString('base64'),
 payment:pay, core:rd('src/core.js'), app:rd('src/app.js')};
let html=rd('src/template.html');
for(const [k,v] of Object.entries(libs)){ const mark=`/*LIB:${k}*/`; if(!html.includes(mark)) throw new Error('missing '+k); html=html.split(mark).join('\u0000'+k+'\u0000'); }
for(const [k,v] of Object.entries(libs)){ html=html.split('\u0000'+k+'\u0000').join(safe(v)); }
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/medicare-tool.html',html);
console.log('built',(html.length/1e6).toFixed(1)+' MB');
