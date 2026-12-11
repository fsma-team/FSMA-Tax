const P=require('./src/core.js');const JSZip=require('jszip');const fs=require('fs');
let ok=0,bad=0;const T=(n,c,x)=>{if(c)ok++;else{bad++;console.log('FAIL',n,JSON.stringify(x)?.slice(0,400))}};
(async()=>{
 for (const [f,exp] of [['/home/claude/c/39. THU NGA DINH/Notes.docx',null],['/home/claude/old/294. LAI NGUYEN/NOTES.docx',null]]){
  const z=await JSZip.loadAsync(fs.readFileSync(f));const xml=await z.file('word/document.xml').async('string');
  const d=P.parseDocxXml(xml);const rows=d.tables[0];const notes=P.parseNotesTable(rows,2024);
  console.log(f.split('/').slice(-2).join('/'),'header',JSON.stringify(d.header),'rows',rows.length,'notes',notes.length);
  console.log(' mids',JSON.stringify(P.parseMemberIds(d.header)));
  console.log(notes.map(n=>`${n.dateRaw}->${n.date}${n.guessed?'*':''} [${n.by}] ${n.text.slice(0,25).replace(/\n/g,' / ')}`).join('\n'));
 }
 T('parseDate',JSON.stringify(P.parseDate('1/28/24'))===JSON.stringify({m:1,d:28,y:2024}),P.parseDate('1/28/24'));
 T('parseDate2',P.parseDate('10/01').y===null,0);T('badDate',P.parseDate('13/45')===null,0);
 T('folder name',JSON.stringify(P.parseFolderName('23.  DAO BUI'))==='{"no":23,"name":"DAO BUI"}',P.parseFolderName('23.  DAO BUI'));
 T('classify',P.classifyFile('ID + MEDICARE .pdf').kind==='ID'&&P.classifyFile('MEDICARE CARD.jpeg').kind==='MEDICARE CARD'&&P.classifyFile('2026 HRA.pdf').kind==='HRA'&&P.classifyFile('APP 2025 - NGA THUY TRAN.pdf').year===2025&&P.classifyFile('VAN NGUYEN - ID CARD.pdf').kind==='ID'&&P.classifyFile('Member card from other agent.pdf').kind==='OTHER'&&P.classifyFile('VAN NGUYEN - APP 2.pdf').kind==='APP'&&P.classifyFile('DAO BUI APP.pdf').kind==='APP'&&P.classifyFile('VAN NGUYEN -SOA.pdf').kind==='SOA'&&P.classifyFile('REF.txt').kind==='NOTES',['ID + MEDICARE .pdf','MEDICARE CARD.jpeg','2026 HRA.pdf','ID CARD','other agent','APP 2','DAO BUI APP','-SOA','REF'].map(x=>P.classifyFile(x).kind));
 T('mbi ok',P.isMbi('1EG4TE5MK72')&&P.isMbi('5XD2WM3HU16'),0);
 T('mbi repair',P.repairMbi('1EG4TESMK72')?.mbi==='1EG4TE5MK72',P.repairMbi('1EG4TESMK72'));
 T('mbi find',P.findMbis('Medicare Number\n1EG4-TE5-MK72\nfoo')[0]?.mbi==='1EG4TE5MK72',P.findMbis('1EG4-TE5-MK72'));
 T('dob lab',P.findDob('DOB 11/22/1961 EXP 01/01/2030',2026)?.dob==='1961-11-22',0);
 T('dob exp',P.findDob('EXP 08/09/1990 ISS 01/01/2020',2026)===null,P.findDob('EXP 08/09/1990',2026));
 T('author',P.mapAuthor('Đông',['Elon Dong Dang','Hoà'],P.DEFAULT_ALIASES).name==='Elon Dong Dang'&&P.mapAuthor('HOA',['Elon Dong Dang','Hoà'],P.DEFAULT_ALIASES).name==='Hoà'&&P.mapAuthor('Vy',['Elon Dong Dang'],P.DEFAULT_ALIASES).mapped===false&&P.mapAuthor('Hiền',['Hiền Tran','Hoà'],P.DEFAULT_ALIASES).name==='Hiền Tran',0);
 const web=[{id:'1',folder_no:264,sfx:'',name:'JOHNNY LA',dob:'1950-01-02'},{id:'2',folder_no:39,sfx:'',name:'THU NGA DINH'},{id:'3',folder_no:23,sfx:'',name:'MAI TRAN',dob:'1944-04-04'},{id:'4',folder_no:674,sfx:'X',name:'VAN A NGUYEN'},{id:'5',folder_no:900,sfx:'',name:'LAI NGUYEN',dob:'1940-01-01'},{id:'6',folder_no:901,sfx:'',name:'LAI NGUYEN',dob:'1950-05-05'}];
 let m=P.matchFolder({no:264,name:'JOHNNY LA'},{},web,'new');T('new ok',m.status==='ok'&&m.how==='folder_no',m);
 m=P.matchFolder({no:39,name:'SOMEONE ELSE'},{},web,'new');T('new review',m.status==='review',m);
 m=P.matchFolder({no:1000,name:'NEW GUY'},{},web,'new');T('new free',m.status==='new'&&m.target.sfx==='',m);
 m=P.matchFolder({no:23,name:'DAO BUI'},{},web,'old');T('old: number taken by other person -> new X',m.status==='new'&&m.target.sfx==='X'&&m.target.folder_no===23,m);
 m=P.matchFolder({no:674,name:'NGUYEN A VAN'},{},web,'old');T('old rerun finds 674X',m.status==='ok'&&m.web.id==='4',m);
 m=P.matchFolder({no:294,name:'LAI NGUYEN'},{},web,'old');T('old multi',m.status==='review'&&m.candidates.length===2,m);
 m=P.matchFolder({no:294,name:'LAI NGUYEN'},{dob:'1950-05-05'},web,'old');T('old multi dob',m.status==='ok'&&m.web.id==='6',m);
 m=P.matchFolder({no:500,name:'TOTALLY DIFFERENT'},{dob:'1944-04-04'},web,'old');T('old dob no shared name -> review',m.status==='review',m);
 m=P.matchFolder({no:500,name:'TRAN MAI'},{dob:'1944-04-04'},web,'old');T('old name set',m.status==='ok'&&m.web.id==='3',m);
 console.log('ok',ok,'bad',bad);
})();
