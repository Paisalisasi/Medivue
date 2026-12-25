import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { House, History, NotebookText, FileText, CircleHelp, LogOut, Settings, Search, ChevronLeft, ChevronRight, ArrowRight, Frown, Meh, Smile, Laugh, FaceSlightlyFrowning, Moon, Droplet, Check, NotebookPen } from 'lucide-react';
import sharp from 'sharp';

const out = path.dirname(fileURLToPath(import.meta.url));
const C = { bg:'#F1F6FF', navy:'#1B365D', blue:'#2168CF', muted:'#607897', line:'#DCE7F6', pale:'#EAF3FF', green:'#087657', greenBg:'#DFF7EC' };
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const txt = (x,y,s,size=15,fill=C.navy,weight=400,extra='') => `<text x="${x}" y="${y}" font-family="Poppins, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(s)}</text>`;
const box = (x,y,w,h,r=12,fill='white',stroke='none') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const rule = (x,y,w) => `<path d="M${x} ${y}h${w}" fill="none" stroke="${C.line}"/>`;
const ico = (Icon,x,y,size=22,color=C.navy) => `<g transform="translate(${x} ${y})">${renderToStaticMarkup(React.createElement(Icon,{size,color,strokeWidth:1.7}))}</g>`;
const g = (name,body) => `<g id="${name}">${body}</g>`;
const center = 'text-anchor="middle"';
const logo = (await fs.readFile(new URL('../../public/logo.svg',import.meta.url),'utf8')).replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');

const nav = [[House,'Beranda'],[History,'Riwayat'],[NotebookText,'Catatan harian'],[FileText,'Surat dokter']];
const sidebar = g('Sidebar',box(0,0,200,1040,0)+g('Logo-Medivue',`<g transform="translate(29 31) scale(.406)">${logo}</g>`)+txt(100,94,'AI Health Navigation & Wellbeing Companion',7.2,C.navy,500,center)+nav.map(([Icon,label],i)=>{
 const y=122+i*56,active=i===2;
 return g(`Navigasi-${i+1}`,(active?box(14,y,172,46,9,C.pale)+box(14,y+9,3,28,1.5,C.blue):'')+ico(Icon,29,y+12,22,active?C.blue:C.muted)+txt(65,y+29,label,14,C.navy,active?600:500));
}).join('')+g('Profil',`<circle cx="28" cy="838" r="18" fill="#DFEBFF"/>`+txt(28,844,'F',16,C.blue,600,center)+txt(55,833,'Faishal Pratama',12.3,C.navy,600)+txt(55,852,'faishal@gmail.com',10,C.muted)+ico(Settings,169,828,17,C.muted))+rule(18,882,164)+g('Bantuan',box(14,906,172,46,9,C.navy)+ico(CircleHelp,30,919,21,'white')+txt(65,935,'Pusat bantuan',13,'white',500))+g('Keluar',box(14,970,172,46,9,'white','#FF7777')+ico(LogOut,30,983,21,'#D74646')+txt(65,999,'Keluar',14,'#D74646',500)));
const header=g('Header',txt(232,65,'Catatan harian',32,C.navy,600)+txt(232,96,'Ruang kecil untuk memahami kondisi dan perasaanmu setiap hari.',16,C.muted));

const moods=[[Frown,'Berat'],[FaceSlightlyFrowning,'Kurang baik'],[Meh,'Biasa aja'],[Smile,'Baik'],[Laugh,'Sangat baik']];
const moodSelector=g('Pilihan-perasaan',moods.map(([Icon,label],i)=>{
 const x=256+i*142,selected=i===3;
 return g(`Perasaan-${i+1}`,box(x,252,128,76,12,selected?C.pale:'white',selected?C.blue:C.line)+ico(Icon,x+51,265,27,selected?C.blue:C.muted)+txt(x+64,315,label,12.5,selected?C.blue:C.muted,selected?600:400,center)+(selected?`<circle cx="${x+113}" cy="264" r="8" fill="${C.blue}"/>`+ico(Check,x+107.5,258.5,11,'white'):''));
}).join(''));
const draft='Hari ini rasanya lebih tenang. Setelah istirahat sebentar, aku bisa kembali beraktivitas dengan nyaman.';
const today=g('Catatan-hari-ini',box(232,138,744,520,16,'white',C.line)+txt(256,174,'Bagaimana harimu?',23,C.navy,600)+txt(256,201,'Jumat, 18 Desember 2026',13,C.muted)+g('Status-draf',box(880,156,72,27,8,'#F2F5F9')+txt(916,174,'Draf',12,C.muted,500,center))+txt(256,237,'Apa yang kamu rasakan hari ini?',14,C.navy,500)+moodSelector+txt(256,360,'Apa yang ingin kamu ceritakan?',14,C.navy,500)+g('Isi-catatan',box(256,376,696,102,10,'#FCFDFF','#CCD9EB')+txt(272,405,'Hari ini rasanya lebih tenang. Setelah istirahat sebentar,',14,C.navy)+txt(272,429,'aku bisa kembali beraktivitas dengan nyaman.',14,C.navy)+txt(935,462,`${draft.length}/1.000`,11,C.muted,400,'text-anchor="end"'))+g('Detail-opsional',box(256,497,340,55,10,'white',C.line)+ico(Moon,272,514,21,C.muted)+txt(305,519,'Tidur',11,C.muted)+txt(305,540,'7 jam',14,C.navy,500)+txt(580,529,'Opsional',10.5,C.muted,400,'text-anchor="end"')+box(612,497,340,55,10,'white',C.line)+ico(Droplet,628,514,21,C.muted)+txt(661,519,'Minum air',11,C.muted)+txt(661,540,'6 gelas',14,C.navy,500)+txt(936,529,'Opsional',10.5,C.muted,400,'text-anchor="end"'))+txt(256,601,'Tulis secukupnya, tidak harus panjang.',12.5,C.muted)+txt(256,622,'Perasaanmu tidak harus selalu sama setiap hari.',12.5,C.muted)+g('Simpan-catatan',box(758,586,194,46,10,C.navy)+ico(NotebookPen,775,599,19,'white')+txt(808,615,'Simpan catatan',14,'white',600)));

const savedDays=[12,16,17];
const firstOffset=(new Date(Date.UTC(2026,11,1)).getUTCDay()+6)%7;
const days=Array.from({length:31},(_,i)=>{
 const day=i+1,slot=firstOffset+i,x=1048+(slot%7)*51,y=279+Math.floor(slot/7)*36,selected=day===18;
 return g(`Kalender-${day}`,(selected?`<circle cx="${x}" cy="${y-5}" r="16" fill="${C.navy}"/>`:'')+txt(x,y,day,12.5,selected?'white':C.navy,selected?600:400,center)+(savedDays.includes(day)?`<circle cx="${x}" cy="${y+9}" r="2.5" fill="${C.green}"/>`:''));
}).join('');
const calendar=g('Kalender-catatan',box(1000,138,408,360,16,'white',C.line)+txt(1024,174,'Kalender catatan',20,C.navy,600)+txt(1024,210,'Desember 2026',14,C.navy,500)+ico(ChevronLeft,1323,194,20,C.muted)+ico(ChevronRight,1360,194,20,C.muted)+['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map((d,i)=>txt(1048+i*51,246,d,11,C.muted,400,center)).join('')+days+rule(1024,447,360)+`<circle cx="1030" cy="472" r="3" fill="${C.green}"/>`+txt(1042,476,'Ada catatan',11.5,C.muted)+`<circle cx="1190" cy="472" r="5" fill="${C.navy}"/>`+txt(1203,476,'Tanggal dipilih',11.5,C.muted));
const tip=g('Panduan-singkat',box(1000,518,408,140,16,'#E7F2FD')+box(1024,542,36,36,10,'white')+ico(NotebookPen,1032,550,20,C.blue)+txt(1073,558,'Mulai dari hal sederhana',15,C.navy,600)+txt(1024,600,'Ceritakan perasaanmu, apa yang terjadi,',13,C.muted)+txt(1024,623,'atau hal kecil yang membantu hari ini.',13,C.muted));

const notes=[
 {day:'17',date:'17 Des 2026 · 20.15',title:'Istirahat yang cukup membantu',snippet:'Bangun lebih segar setelah tidur lebih awal. Aktivitas hari ini terasa lebih ringan.',mood:'Baik',Icon:Smile,bg:C.greenBg,fg:C.green},
 {day:'16',date:'16 Des 2026 · 19.40',title:'Hari yang cukup padat',snippet:'Banyak kegiatan hari ini. Aku ingin menyempatkan waktu istirahat lebih awal.',mood:'Biasa aja',Icon:Meh,bg:C.pale,fg:C.blue},
 {day:'12',date:'12 Des 2026 · 18.05',title:'Pelan-pelan kembali nyaman',snippet:'Mencatat apa yang kurasakan hari ini supaya lebih mudah mengingatnya nanti.',mood:'Kurang baik',Icon:FaceSlightlyFrowning,bg:'#FFF3E3',fg:'#9B6424'}
];
const history=g('Catatan-sebelumnya',txt(232,706,'Catatan sebelumnya',23,C.navy,600)+txt(474,705,'3 catatan',12,C.muted)+g('Cari-catatan',box(1048,676,360,42,10,'white','#CCD9EB')+ico(Search,1064,687,20,C.muted)+txt(1096,702,'Cari catatan...',13,C.muted))+notes.map((n,i)=>{
 const y=738+i*92;
 return g(`Catatan-${i+1}`,box(232,y,1176,80,13,'white',C.line)+g('Tanggal-'+(i+1),box(252,y+13,52,54,11,C.pale)+txt(278,y+38,n.day,20,C.navy,600,center)+txt(278,y+56,'Des',10.5,C.muted,400,center))+txt(324,y+29,n.title,15.5,C.navy,600)+txt(324,y+52,n.snippet,12.5,C.muted)+txt(324,y+68,n.date,10.5,C.muted)+g('Mood-'+(i+1),box(1125,y+24,174,32,9,n.bg)+ico(n.Icon,1139,y+31,18,n.fg)+txt(1167,y+45,n.mood,12.5,n.fg,500))+ico(ArrowRight,1364,y+29,22,C.blue));
}).join(''));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1040" viewBox="0 0 1440 1040"><title>Medivue — Catatan harian</title><desc>Konsep desktop dengan formulir catatan, pilihan perasaan, detail opsional, kalender dan catatan sebelumnya. Seluruh data merupakan contoh. Tombol belum memiliki interaksi.</desc>${box(0,0,1440,1040,0,C.bg)}${sidebar}${header}${today}${calendar}${tip}${history}</svg>`;
await fs.writeFile(path.join(out,'Medivue-Catatan-Harian.svg'),svg,'utf8');
await sharp(Buffer.from(svg)).png().toFile(path.join(out,'Medivue-Catatan-Harian.png'));
await fs.writeFile(path.join(out,'README.txt'),`MEDIVUE — CATATAN HARIAN\n\nSeret Medivue-Catatan-Harian.svg ke canvas Figma.\nUkuran: 1440 × 1040 px. Font rancangan: Poppins.\nStruktur grup: Sidebar, Header, Catatan hari ini, Kalender catatan, Panduan singkat, Catatan sebelumnya.\nSVG menyimpan teks asli. Figma dapat mengubah teks menjadi outline saat impor.\nPNG merupakan preview, gunakan SVG untuk impor.\nSemua data adalah contoh, bukan data akun. Draf tanggal 18 belum tersimpan; kalender menandai catatan tanggal 12, 16 dan 17.\nTombol dan filter belum berisi interaksi. Desain ini belum ditambahkan langsung ke Figma.\nTidak ada perubahan pada aplikasi web atau penyimpanan data.\n`,'utf8');
console.log(JSON.stringify({svg:path.join(out,'Medivue-Catatan-Harian.svg'),preview:path.join(out,'Medivue-Catatan-Harian.png'),notes:notes.length,calendarDays:31,firstOffset,characterCount:draft.length}));
