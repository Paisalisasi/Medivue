import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowRight, ChevronRight, CirclePlay, Check, ListChecks, FileText, Stethoscope } from 'lucide-react';
import sharp from 'sharp';

const out=path.dirname(fileURLToPath(import.meta.url));
const C={bg:'#F7FBFE',navy:'#1B365D',blue:'#2168CF',muted:'#607897',line:'#DCE7F6',pale:'#EAF3FF',mint:'#E0F6EF',green:'#087657'};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const txt=(x,y,s,size=15,fill=C.navy,weight=400,extra='')=>`<text x="${x}" y="${y}" font-family="Poppins, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(s)}</text>`;
const box=(x,y,w,h,r=12,fill='white',stroke='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const ico=(Icon,x,y,size=22,color=C.navy)=>`<g transform="translate(${x} ${y})">${renderToStaticMarkup(React.createElement(Icon,{size,color,strokeWidth:1.7}))}</g>`;
const g=(name,body)=>`<g id="${name}">${body}</g>`;
const mid='text-anchor="middle"';
const end='text-anchor="end"';
const logo=(await fs.readFile(new URL('../../public/logo.svg',import.meta.url),'utf8')).replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
const brand=(x,y,scale,name)=>g(name,`<g transform="translate(${x} ${y}) scale(${scale})">${logo}</g>`);

const nav=g('Navigasi',box(72,28,1296,76,20,'white',C.line)+brand(100,47,.40,'Logo-navbar')+txt(530,74,'Beranda',15,C.navy,600)+txt(650,74,'Cara kerja',15,C.muted)+txt(790,74,'Fitur',15,C.muted)+g('Masuk',txt(1090,74,'Masuk',14,C.navy,500))+g('Mulai-sekarang',box(1170,45,172,42,10,C.navy)+txt(1256,72,'Mulai sekarang',14,'white',500,mid)));
const copy=g('Hero-teks',g('Eyebrow',box(96,171,236,30,15,C.pale)+ico(Stethoscope,109,179,15,C.blue)+txt(132,191,'Pendamping triase kesehatan',11.5,C.blue,500))+txt(96,267,'Pahami keluhanmu.',54,C.navy,600)+txt(96,334,'Temukan langkah',54,C.navy,600)+txt(96,401,'selanjutnya.',54,C.blue,600)+txt(96,448,'Jawab 6 pertanyaan singkat untuk memahami keluhan',17,C.muted)+txt(96,475,'dan mendapat panduan awal sebelum berkonsultasi.',17,C.muted)+g('Mulai-cek-gejala',box(96,519,229,54,12,C.navy)+txt(120,553,'Mulai cek gejala',16,'white',600)+ico(ArrowRight,284,535,22,'white'))+g('Lihat-cara-kerja',ico(CirclePlay,352,535,23,C.blue)+txt(386,553,'Lihat cara kerjanya',15,C.blue,500))+g('Informasi-pendukung',ico(ListChecks,97,615,19,C.muted)+txt(125,630,'6 pertanyaan singkat',13,C.muted)+ico(FileText,326,615,19,C.muted)+txt(354,630,'Ringkasan untuk konsultasi',13,C.muted)));

const stepProgress=g('Progres-pertanyaan',Array.from({length:6},(_,i)=>box(856+i*73,262,63,5,2.5,i===0?C.blue:'#E8EEF7')).join(''));
const options=[['Sakit kepala',856,378,true],['Batuk dan pilek',1076,378,false],['Demam',856,434,false],['Perut tidak nyaman',1076,434,false]];
const screen=g('Contoh-antarmuka-cek-gejala',box(832,192,480,408,24,'white','#D4E3F5')+brand(856,211,.25,'Logo-di-pratinjau')+txt(1288,235,'Langkah 1 dari 6',12,C.muted,500,end)+stepProgress+txt(856,315,'Apa yang sedang',28,C.navy,600)+txt(856,350,'kamu rasakan?',28,C.navy,600)+options.map(([label,x,y,selected],i)=>g(`Pilihan-keluhan-${i+1}`,box(x,y,208,44,10,selected?C.pale:'white',selected?C.blue:C.line)+(selected?ico(Check,x+15,y+14,17,C.blue):'')+txt(x+(selected?42:16),y+28,label,13,selected?C.blue:C.navy,selected?600:400))).join('')+txt(856,540,'Pilih keluhan utamamu.',11.5,C.muted)+g('Lanjutkan',box(1140,513,148,44,10,C.navy)+txt(1157,541,'Lanjutkan',13,'white',500)+ico(ChevronRight,1258,525,20,'white')));
const output=g('Manfaat-ringkasan',box(786,574,438,96,16,'white','#D5E5F2')+box(806,595,52,52,14,C.mint)+ico(FileText,820,609,24,C.green)+txt(875,611,'Ringkasan untuk konsultasi',16,C.navy,600)+txt(875,637,'Keluhan tersusun dalam satu dokumen.',13,C.muted));
const visual=g('Hero-pratinjau',`<ellipse cx="1081" cy="408" rx="296" ry="272" fill="#EAF4FE"/><ellipse cx="1272" cy="574" rx="104" ry="104" fill="#E1F6EF"/>`+screen+output+txt(1093,705,'Contoh tampilan Medivue',11,C.muted,400,mid));
const transition=g('Transisi-ke-cara-kerja',box(0,786,1440,114,0,'white')+txt(720,826,'CARA KERJA',11,C.blue,600,mid)+txt(720,865,'Dari keluhan ke langkah berikutnya.',30,C.navy,600,mid));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900"><title>Medivue — Usulan layout hero landing page</title><desc>Konsep hero dua kolom dengan headline dan ajakan cek gejala di kiri serta contoh antarmuka di kanan. Ilustrasi antarmuka merupakan contoh desain, tombol belum interaktif.</desc>${box(0,0,1440,900,0,C.bg)}${nav}${copy}${visual}${transition}</svg>`;
await fs.writeFile(path.join(out,'Medivue-Hero.svg'),svg,'utf8');
await sharp(Buffer.from(svg)).png().toFile(path.join(out,'Medivue-Hero.png'));
await fs.writeFile(path.join(out,'README.txt'),`MEDIVUE — USULAN HERO LANDING PAGE\n\nSeret Medivue-Hero.svg ke canvas Figma. Ukuran 1440 × 900 px.\nKomposisi: teks dan CTA di kiri, contoh antarmuka produk di kanan.\nGrup: Navigasi, Hero teks, Hero pratinjau, Transisi ke cara kerja.\nFont rancangan: Poppins. Jika font tidak tersedia saat preview, font cadangan dipakai.\nSVG menyimpan teks asli; Figma dapat mengubah teks menjadi outline saat impor.\nPNG merupakan preview. Tombol belum interaktif, antarmuka dan keluhan hanya contoh desain.\nKonsep belum diterapkan pada website atau ditambahkan langsung ke Figma.\n`,'utf8');
console.log(JSON.stringify({svg:path.join(out,'Medivue-Hero.svg'),preview:path.join(out,'Medivue-Hero.png'),width:1440,height:900}));
