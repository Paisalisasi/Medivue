import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { House, History, NotebookText, FileText, CircleHelp, LogOut, Settings, Search, CalendarDays, ChevronDown, ArrowRight, Plus, ChevronLeft, ChevronRight, Brain, Wind, Activity, Thermometer, PersonStanding, CircleAlert } from 'lucide-react';
import sharp from 'sharp';

const out = path.dirname(fileURLToPath(import.meta.url));
const C = { bg:'#F1F6FF', navy:'#1B365D', blue:'#2168CF', muted:'#607897', line:'#DCE7F6', pale:'#EAF3FF', green:'#087657', greenBg:'#DFF7EC', amber:'#946009', amberBg:'#FFF5D9' };
const xml = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const text = (x,y,s,size=15,fill=C.navy,weight=400,extra='') => `<text x="${x}" y="${y}" font-family="Poppins, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${xml(s)}</text>`;
const rect = (x,y,w,h,r=12,fill='white',stroke='none') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const line = (x1,y1,x2,y2) => `<path d="M${x1} ${y1}H${x2}" fill="none" stroke="${C.line}"/>`;
const icon = (Icon,x,y,size=22,color=C.navy) => `<g transform="translate(${x} ${y})">${renderToStaticMarkup(React.createElement(Icon,{size,color,strokeWidth:1.7}))}</g>`;
const group = (name,body) => `<g id="${name}">${body}</g>`;
const logo = await fs.readFile(new URL('../../public/logo.svg', import.meta.url),'utf8');
const logoInner = logo.replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');

const navs = [[House,'Beranda'],[History,'Riwayat'],[NotebookText,'Catatan harian'],[FileText,'Surat dokter']];
const sidebar = group('Sidebar',rect(0,0,200,960,0) + group('Medivue-logo',`<g transform="translate(29 31) scale(.406)">${logoInner}</g>`) + text(100,94,'AI Health Navigation & Wellbeing Companion',7.2,C.navy,500,'text-anchor="middle"') + navs.map(([Icon,label],i)=>{
 const y=122+i*56, active=i===1;
 return group(`Navigasi-${i+1}`, (active?rect(14,y,172,46,9,C.pale)+rect(14,y+9,3,28,1.5,C.blue):'')+icon(Icon,29,y+12,22,active?C.blue:C.muted)+text(65,y+29,label,14,C.navy,active?600:500));
}).join('') + group('Profil',`<circle cx="28" cy="758" r="18" fill="#DFEBFF"/>`+text(28,764,'F',16,C.blue,600,'text-anchor="middle"')+text(55,753,'Faishal Pratama',12.3,C.navy,600)+text(55,772,'faishal@gmail.com',10,C.muted)+icon(Settings,169,748,17,C.muted)) + line(18,802,182,802) + group('Pusat-bantuan',rect(14,826,172,46,9,C.navy)+icon(CircleHelp,30,839,21,'white')+text(65,855,'Pusat bantuan',13,'white',500)) + group('Keluar',rect(14,890,172,46,9,'white','#FF7777')+icon(LogOut,30,903,21,'#D74646')+text(65,919,'Keluar',14,'#D74646',500)));

const header = group('Header',text(232,65,'Riwayat cek gejala',32,C.navy,600)+text(232,96,'Lihat kembali keluhan dan hasil pengecekanmu.',16,C.muted)+group('Button-cek-gejala-baru',rect(1190,40,218,48,10,C.navy)+icon(Plus,1208,53,22,'white')+text(1240,70,'Cek gejala baru',14,'white',600)));
const filters = group('Pencarian-dan-filter',rect(232,126,1176,88,16,'white',C.line)+group('Cari-keluhan',rect(252,146,498,48,9,'white','#CCD9EB')+icon(Search,269,159,21,C.muted)+text(304,176,'Cari keluhan...',14,C.muted))+group('Filter-urgensi',rect(766,146,282,48,9,'white','#CCD9EB')+text(784,176,'Semua urgensi',14,C.navy)+icon(ChevronDown,1012,160,20,C.muted))+group('Filter-tanggal',rect(1064,146,324,48,9,'white','#CCD9EB')+icon(CalendarDays,1081,159,21,C.muted)+text(1116,176,'Semua tanggal',14,C.navy)+icon(ChevronDown,1353,160,20,C.muted)));

const rows = [
 ['Sakit kepala','Baru beberapa jam · Ringan','18 Des 2026','09.20','Konsultasi terjadwal',Brain,'blue'],
 ['Batuk dan pilek','1–2 hari · Sedang','16 Des 2026','14.35','Konsultasi terjadwal',Wind,'blue'],
 ['Perut terasa kembung','Baru beberapa jam · Ringan','12 Des 2026','10.15','Pantau di rumah',Activity,'green'],
 ['Demam','3–5 hari · Sedang','08 Des 2026','19.10','Perlu diperiksa segera',Thermometer,'amber'],
 ['Badan pegal','1–2 hari · Ringan','03 Des 2026','08.45','Pantau di rumah',PersonStanding,'green'],
 ['Pusing','Baru beberapa jam · Ringan','28 Nov 2026','16.30','Konsultasi terjadwal',Brain,'blue']
];
const tableRows = rows.map(([title,detail,date,time,status,Icon,tone],i)=>{
 const y=362+i*78;
 const [bg,fg,bw] = tone==='green'?[C.greenBg,C.green,160]:tone==='amber'?[C.amberBg,C.amber,211]:[C.pale,C.blue,188];
 return group(`Riwayat-${i+1}-${title.replace(/ /g,'-')}`,rect(252,y+14,46,46,12,C.pale)+icon(Icon,263,y+25,24,C.blue)+text(314,y+32,title,16,C.navy,600)+text(314,y+54,detail,12.5,C.muted)+text(730,y+31,date,14,C.navy)+text(730,y+53,time,12.5,C.muted)+group('Status-'+(i+1),rect(948,y+22,bw,32,9,bg)+text(948+bw/2,y+43,status,12.5,fg,500,'text-anchor="middle"'))+group('Lihat-hasil-'+(i+1),text(1275,y+43,'Lihat hasil',13,C.blue,500)+icon(ArrowRight,1364,y+25,20,C.blue))+line(252,y+78,1388,y+78));
}).join('');
const table = group('Daftar-riwayat',rect(232,268,1176,636,16,'white',C.line)+text(254,309,'Semua pengecekan',21,C.navy,600)+group('Urutan',rect(1194,286,194,39,9,'white','#CCD9EB')+text(1210,311,'Terbaru dahulu',13,C.navy)+icon(ChevronDown,1357,297,18,C.muted))+text(254,347,'Keluhan',13,C.muted,500)+text(730,347,'Waktu pengecekan',13,C.muted,500)+text(948,347,'Hasil awal',13,C.muted,500)+line(252,362,1388,362)+tableRows+group('Pagination',text(254,874,'1–6 dari 6 pengecekan',13,C.muted)+rect(1258,847,36,36,8,'#F3F5F8')+icon(ChevronLeft,1266,855,20,'#B5C0CE')+rect(1305,847,36,36,8,C.navy)+text(1323,871,'1',14,'white',500,'text-anchor="middle"')+rect(1352,847,36,36,8,'#F3F5F8')+icon(ChevronRight,1360,855,20,'#B5C0CE')));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1440" height="960" viewBox="0 0 1440 960"><title>Medivue — Riwayat cek gejala</title><desc>Konsep halaman riwayat desktop. Seluruh riwayat dan identitas merupakan contoh tampilan.</desc>${rect(0,0,1440,960,0,C.bg)}${sidebar}${header}${filters}${text(234,246,'Menampilkan 6 pengecekan',13,C.muted)}${table}${group('Informasi',icon(CircleAlert,234,926,16,C.muted)+text(259,939,'Hasil mencerminkan kondisi saat pengecekan dilakukan.',12,C.muted))}</svg>`;
await fs.writeFile(path.join(out,'Medivue-Riwayat.svg'),svg,'utf8');
await sharp(Buffer.from(svg)).png().toFile(path.join(out,'Medivue-Riwayat.png'));
await fs.writeFile(path.join(out,'README.txt'),`MEDIVUE — RIWAYAT CEK GEJALA\n\nBuka file Figma Medivue, lalu seret Medivue-Riwayat.svg ke canvas.\nUkuran desain: 1440 × 960 px.\nSVG memiliki grup sidebar, header, pencarian dan filter, daftar riwayat, status, aksi, dan pagination.\nFont rancangan: Poppins (bila belum tersedia, pasang font tersebut di komputer/Figma).\nImpor SVG dapat mengubah tulisan menjadi bentuk vektor; file sumber SVG tetap menyimpan teks aslinya.\nMedivue-Riwayat.png adalah preview, gunakan SVG untuk impor.\nSeluruh identitas, riwayat, dan hasil awal adalah data contoh, bukan saran medis.\nFilter dan tombol merupakan tampilan desain, belum berisi interaksi prototipe.\nDesain belum ditambahkan langsung ke Figma karena batas pemakaian integrasi paket Starter.\n`,'utf8');
console.log(JSON.stringify({svg:path.join(out,'Medivue-Riwayat.svg'),preview:path.join(out,'Medivue-Riwayat.png'),rows:rows.length,width:1440,height:960}));
