import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { House, History, NotebookText, FileText, CircleHelp, LogOut, Settings, Search, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ArrowRight, Plus, Download, Printer, Maximize2, Check, Info } from 'lucide-react';
import sharp from 'sharp';

const out = path.dirname(fileURLToPath(import.meta.url));
const C = { bg:'#F1F6FF', navy:'#1B365D', blue:'#2168CF', muted:'#607897', line:'#DCE7F6', pale:'#EAF3FF', green:'#087657', greenBg:'#DFF7EC', amber:'#946009', amberBg:'#FFF5D9' };
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const txt = (x,y,s,size=15,fill=C.navy,weight=400,extra='') => `<text x="${x}" y="${y}" font-family="Poppins, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(s)}</text>`;
const box = (x,y,w,h,r=12,fill='white',stroke='none',sw=1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const rule = (x,y,w) => `<path d="M${x} ${y}h${w}" fill="none" stroke="${C.line}"/>`;
const ico = (Icon,x,y,size=22,color=C.navy) => `<g transform="translate(${x} ${y})">${renderToStaticMarkup(React.createElement(Icon,{size,color,strokeWidth:1.7}))}</g>`;
const g = (name,body) => `<g id="${name}">${body}</g>`;
const center = 'text-anchor="middle"';
const end = 'text-anchor="end"';
const logo = (await fs.readFile(new URL('../../public/logo.svg',import.meta.url),'utf8')).replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
const brand = (x,y,scale,name) => g(name,`<g transform="translate(${x} ${y}) scale(${scale})">${logo}</g>`);

const nav = [[House,'Beranda'],[History,'Riwayat'],[NotebookText,'Catatan harian'],[FileText,'Surat dokter']];
const sidebar = g('Sidebar',box(0,0,200,960,0)+brand(29,31,.406,'Logo-sidebar')+txt(100,94,'AI Health Navigation & Wellbeing Companion',7.2,C.navy,500,center)+nav.map(([Icon,label],i)=>{
 const y=122+i*56,active=i===3;
 return g(`Navigasi-${i+1}`,(active?box(14,y,172,46,9,C.pale)+box(14,y+9,3,28,1.5,C.blue):'')+ico(Icon,29,y+12,22,active?C.blue:C.muted)+txt(65,y+29,label,14,C.navy,active?600:500));
}).join('')+g('Profil',`<circle cx="28" cy="758" r="18" fill="#DFEBFF"/>`+txt(28,764,'F',16,C.blue,600,center)+txt(55,753,'Faishal Pratama',12.3,C.navy,600)+txt(55,772,'faishal@gmail.com',10,C.muted)+ico(Settings,169,748,17,C.muted))+rule(18,802,164)+g('Bantuan',box(14,826,172,46,9,C.navy)+ico(CircleHelp,30,839,21,'white')+txt(65,855,'Pusat bantuan',13,'white',500))+g('Keluar',box(14,890,172,46,9,'white','#FF7777')+ico(LogOut,30,903,21,'#D74646')+txt(65,919,'Keluar',14,'#D74646',500)));

const header = g('Header',txt(232,65,'Surat dokter',32,C.navy,600)+txt(232,96,'Ringkasan keluhanmu, siap dibawa saat konsultasi.',16,C.muted)+g('Cek-gejala-baru',box(1190,40,218,48,10,C.navy)+ico(Plus,1208,53,22,'white')+txt(1240,70,'Cek gejala baru',14,'white',600)));
const filters = g('Pencarian-dan-filter',box(232,126,1176,88,16,'white',C.line)+g('Cari-surat',box(252,146,710,48,9,'white','#CCD9EB')+ico(Search,269,159,21,C.muted)+txt(304,176,'Cari judul atau keluhan...',14,C.muted))+g('Filter-tanggal',box(978,146,410,48,9,'white','#CCD9EB')+ico(CalendarDays,995,159,21,C.muted)+txt(1030,176,'Semua tanggal',14,C.navy)+ico(ChevronDown,1353,160,20,C.muted)));

const docs = [
 {title:'Ringkasan keluhan sakit kepala',date:'18 Des 2026',time:'11.26',status:'Konsultasi terjadwal',tone:'blue'},
 {title:'Ringkasan keluhan batuk dan pilek',date:'16 Des 2026',time:'15.08',status:'Konsultasi terjadwal',tone:'blue'},
 {title:'Ringkasan keluhan perut kembung',date:'12 Des 2026',time:'10.42',status:'Pantau di rumah',tone:'green'},
 {title:'Ringkasan keluhan demam',date:'08 Des 2026',time:'19.34',status:'Perlu diperiksa segera',tone:'amber'}
];
const cards = docs.map((d,i)=>{
 const y=284+i*148,selected=i===0;
 const [bg,fg,bw]=d.tone==='green'?[C.greenBg,C.green,148]:d.tone==='amber'?[C.amberBg,C.amber,202]:[C.pale,C.blue,180];
 return g(`Dokumen-${i+1}`,box(232,y,560,132,14,selected?'#F9FCFF':'white',selected?C.blue:C.line,selected?1.5:1)+box(252,y+20,46,46,12,C.pale)+ico(FileText,263,y+31,24,C.blue)+txt(314,y+37,d.title,15.5,C.navy,600)+txt(314,y+61,`${d.date} · ${d.time}  |  1 halaman`,12,C.muted)+g(`Hasil-awal-${i+1}`,box(252,y+87,bw,28,8,bg)+txt(252+bw/2,y+106,d.status,11.5,fg,500,center))+g(`Buka-surat-${i+1}`,(selected?ico(Check,655,y+94,16,C.blue)+txt(679,y+107,'Sedang dibuka',11.5,C.blue,500):txt(672,y+107,'Buka surat',12.5,C.blue,500)+ico(ArrowRight,753,y+91,20,C.blue))));
}).join('');
const list = g('Dokumen-tersimpan',txt(232,259,'Dokumen tersimpan',22,C.navy,600)+txt(447,258,'4 dokumen',12,C.muted)+g('Urutan-terbaru',txt(696,258,'Terbaru',12.5,C.muted)+ico(ChevronDown,764,243,18,C.muted))+cards+g('Pagination',txt(234,909,'1–4 dari 4 dokumen',12,C.muted)+box(666,886,34,34,8,'#E8EEF7')+ico(ChevronLeft,673,893,20,'#A3B2C6')+box(712,886,34,34,8,C.navy)+txt(729,909,'1',13,'white',500,center)+box(758,886,34,34,8,'#E8EEF7')+ico(ChevronRight,765,893,20,'#A3B2C6')));

const paper = g('Dokumen-ringkasan-contoh',box(840,308,544,486,4,'white','#D7E2F0')+brand(862,328,.30,'Logo-Medivue-di-surat')+txt(1362,339,'ID: MV-20261218-9944',9.5,C.muted,400,end)+txt(1362,356,'18 Desember 2026 · 11.26',9.5,C.muted,400,end)+txt(862,392,'RINGKASAN KELUHAN PASIEN',16,C.navy,600)+txt(862,413,'Bahan konsultasi dengan tenaga medis',11,C.muted)+rule(862,429,500)+g('Identitas-pasien',txt(862,452,'Nama pasien',10.5,C.muted)+txt(862,473,'Faishal Pratama',13,C.navy,500)+txt(1142,452,'Tanggal pengecekan',10.5,C.muted)+txt(1142,473,'18 Desember 2026',12,C.navy,500))+g('Keluhan-utama',txt(862,510,'Keluhan utama',10.5,C.muted)+txt(862,534,'Sakit kepala',17,C.navy,600)+txt(862,559,'Durasi keluhan',10.5,C.muted)+txt(862,580,'Baru beberapa jam',12,C.navy)+txt(1142,559,'Tingkat keluhan',10.5,C.muted)+txt(1142,580,'Ringan',12,C.navy))+g('Catatan-keluhan',txt(862,616,'Keluhan yang disampaikan',10.5,C.muted)+txt(862,638,'Kepala terasa sakit sejak pagi. Keluhan masih terasa',12,C.navy)+txt(862,658,'saat beraktivitas.',12,C.navy))+g('Hasil-awal',txt(862,697,'Hasil pengecekan awal',10.5,C.muted)+box(862,708,190,28,8,C.pale)+txt(957,727,'Konsultasi terjadwal',12,C.blue,500,center))+rule(862,752,500)+txt(862,774,'Disusun dari jawaban dan percakapan cek gejala.',10.5,C.muted));
const preview = g('Pratinjau-surat',txt(816,259,'Pratinjau surat',22,C.navy,600)+g('Buka-penuh',ico(Maximize2,1303,243,16,C.blue)+txt(1328,257,'Buka penuh',12,C.blue,500))+box(816,284,592,636,16,'#F9FBFF',C.line)+paper+g('Aksi-dokumen',g('Unduh-PDF',box(840,818,344,46,10,C.navy)+ico(Download,950,831,20,'white')+txt(981,847,'Unduh PDF',14,'white',600))+g('Cetak',box(1200,818,184,46,10,'white','#C9D9EE')+ico(Printer,1245,831,20,C.blue)+txt(1277,847,'Cetak',14,C.blue,500)))+g('Lihat-riwayat-sumber',ico(History,973,885,17,C.blue)+txt(998,898,'Lihat riwayat cek gejala',12,C.blue,500)+ico(ArrowRight,1230,884,18,C.blue)));

const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="960" viewBox="0 0 1440 960"><title>Medivue — Surat dokter</title><desc>Konsep halaman dokumen tersimpan, dengan pencarian, filter tanggal, daftar ringkasan keluhan dan pratinjau surat. Seluruh data, keluhan, hasil dan identitas adalah contoh desain. Tombol belum interaktif.</desc>${box(0,0,1440,960,0,C.bg)}${sidebar}${header}${filters}${list}${preview}</svg>`;
await fs.writeFile(path.join(out,'Medivue-Surat-Dokter.svg'),svg,'utf8');
await sharp(Buffer.from(svg)).png().toFile(path.join(out,'Medivue-Surat-Dokter.png'));
await fs.writeFile(path.join(out,'README.txt'),`MEDIVUE — SURAT DOKTER\n\nSeret Medivue-Surat-Dokter.svg ke canvas Figma.\nUkuran: 1440 × 960 px. Font rancangan: Poppins.\nGrup: Sidebar, Header, Pencarian dan filter, Dokumen tersimpan, Pratinjau surat.\nDaftar dan pratinjau berdampingan; surat pertama sedang dipilih.\nLogo Medivue digunakan pada sidebar dan dokumen.\nDokumen ditampilkan sebagai ringkasan keluhan untuk konsultasi.\nSVG menyimpan teks asli. Figma dapat mengubah teks menjadi outline saat impor.\nPNG merupakan preview; gunakan SVG untuk impor.\nSemua identitas, tanggal, keluhan dan hasil awal adalah contoh desain.\nTombol Buka surat, Buka penuh, Unduh PDF, Cetak, filter dan tautan belum interaktif.\nDesain belum ditambahkan langsung ke Figma atau diterapkan pada web.\n`,'utf8');
console.log(JSON.stringify({svg:path.join(out,'Medivue-Surat-Dokter.svg'),preview:path.join(out,'Medivue-Surat-Dokter.png'),documents:docs.length,width:1440,height:960}));
