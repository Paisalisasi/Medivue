'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Camera, Check, ImagePlus, LoaderCircle, Mail, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useAvatar } from './useAvatar';
import styles from './ProfilePanel.module.css';

const side = 512;
const start = {zoom:1,x:0,y:0};
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50';
const primary = action+' bg-[#19395f] text-white hover:bg-[#125989]';
const secondary = action+' border border-slate-300 bg-white hover:bg-blue-50';

function fit(bitmap:ImageBitmap, view:typeof start) {
  const scale = side / Math.min(bitmap.width,bitmap.height) * view.zoom;
  const bound = (x:number, length:number) => {
    const limit = Math.max(0,(length*scale-side)/2);
    return Math.max(-limit,Math.min(limit,x));
  };
  return {zoom:view.zoom,x:bound(view.x,bitmap.width),y:bound(view.y,bitmap.height)};
}

export default function ProfilePhoto({name,email,since}:{name:string;email?:string;since?:string}) {
  const {photo,uploaded,failed,reload,save} = useAvatar();
  const notify = useFeedback();
  const file = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{x:number;y:number}|null>(null);
  const [broken,setBroken] = useState<string|null>(null);
  const [bitmap,setBitmap] = useState<ImageBitmap|null>(null);
  const [view,setView] = useState(start);
  const [confirm,setConfirm] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const initials = name.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase();
  const label = uploaded ? 'Ganti foto' : 'Unggah foto';
  useUnsavedChanges(!!bitmap,'Foto belum disimpan. Buang perubahan foto?');

  useEffect(()=>()=>bitmap?.close(),[bitmap]);
  useEffect(()=>{
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !bitmap) return;
    const scale = side / Math.min(bitmap.width,bitmap.height) * view.zoom;
    const width = bitmap.width*scale, height = bitmap.height*scale;
    ctx.fillStyle = '#edf5fa';
    ctx.fillRect(0,0,side,side);
    ctx.drawImage(bitmap,(side-width)/2+view.x,(side-height)/2+view.y,width,height);
  },[bitmap,view]);
  useEffect(()=>{ if(bitmap) canvas.current?.focus(); },[bitmap]);

  function reset(){
    setBitmap(null); setView(start); setConfirm(false); setError('');
  }
  async function choose(image: File){
    if (image.size>2097152) return setError('Foto melebihi 2 MB. Pilih file yang lebih kecil.');
    if (!['image/jpeg','image/png','image/webp'].includes(image.type)) return setError('Gunakan foto JPG, PNG, atau WebP.');
    setBusy(true);
    try {
      const next = await createImageBitmap(image);
      if (next.width*next.height>32_000_000) {
        next.close();
        return setError('Resolusi foto terlalu besar. Pilih foto di bawah 32 megapiksel.');
      }
      reset(); setBitmap(next);
    } catch { setError('Foto tidak bisa dibuka. Coba file lain.'); }
    finally { setBusy(false); }
  }
  async function submit(){
    if(busy || (!bitmap && !confirm)) return;
    setBusy(true); setError('');
    try {
      const blob = confirm ? null : await new Promise<Blob>((resolve,reject)=>{
        canvas.current!.toBlob(value=>value ? resolve(value) : reject(new Error()),'image/png');
      });
      await save(blob);
      notify(confirm?'Foto profil berhasil dihapus':'Foto profil berhasil disimpan','/profile','center');
      reset();
    } catch (e) {
      setError(e instanceof Error && e.message==='429' ? 'Tunggu sebentar sebelum mencoba lagi.' : 'Foto belum diperbarui. Periksa koneksi dan coba lagi.');
    } finally { setBusy(false); }
  }
  return <>
    <input hidden ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Pilih file foto"
      onChange={e=>{const next=e.target.files?.[0];e.target.value='';if(next) void choose(next);}} />
    <header className={styles.identity}>
      <button className={styles.photoButton} type="button" aria-label="Pilih foto profil" disabled={busy} onClick={()=>file.current?.click()}>
        <span className={styles.avatar}>
          {photo && broken!==photo ? <img src={photo} alt="Foto profil" referrerPolicy="no-referrer" onError={()=>setBroken(photo)} className="size-full object-cover"/> : initials}
        </span>
        <span className={styles.camera}><Camera size={18}/></span>
      </button>
      <div className={styles.name}>
        <h1>{name}</h1>
        <div className={styles.metadata}>
          <span><Mail size={16}/>{email}</span>
          {since && <span><CalendarDays size={16}/>Bergabung {since}</span>}
        </div>
      </div>
      <div className={styles.photoActions}>
        <div className="flex items-center gap-2">
          <button className={secondary} disabled={busy} onClick={()=>file.current?.click()}><ImagePlus size={17}/>{label}</button>
          {uploaded && !bitmap && !confirm && <button disabled={busy} className="grid size-11 place-items-center rounded-xl text-rose-700 hover:bg-rose-50" aria-label="Hapus foto profil" title="Hapus foto profil" onClick={()=>{reset();setConfirm(true);}}><Trash2 size={18}/></button>}
        </div>
        <p className="text-xs text-slate-500">JPG, PNG, WebP · Maks. 2 MB</p>
      </div>
    </header>
    {failed && <p role="alert" className="mb-3 text-sm">Foto belum bisa dimuat. <button className="underline" onClick={reload}>Coba lagi</button></p>}
    {(bitmap || confirm) && <fieldset disabled={busy} className={styles.editor}>
      {bitmap && <canvas ref={canvas} width={side} height={side} tabIndex={0} aria-label="Geser foto atau gunakan tombol panah"
        className="aspect-square w-full max-w-60 cursor-grab touch-none rounded-full ring-4 ring-white outline-offset-4 active:cursor-grabbing"
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY};}}
        onLostPointerCapture={()=>{drag.current=null;}}
        onPointerMove={e=>{
          if(!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId) || busy) return;
          const ratio=side/e.currentTarget.getBoundingClientRect().width;
          const dx=(e.clientX-drag.current.x)*ratio, dy=(e.clientY-drag.current.y)*ratio;
          drag.current={x:e.clientX,y:e.clientY};
          setView(old=>fit(bitmap,{...old,x:old.x+dx,y:old.y+dy}));
        }}
        onKeyDown={e=>{
          if(busy || !e.key.startsWith('Arrow')) return;
          e.preventDefault();
          const dx=e.key==='ArrowRight'?12:e.key==='ArrowLeft'?-12:0;
          const dy=e.key==='ArrowDown'?12:e.key==='ArrowUp'?-12:0;
          setView(old=>fit(bitmap,{...old,x:old.x+dx,y:old.y+dy}));
        }}/>}
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-semibold">{confirm?'Hapus foto profil?':'Atur foto profil'}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{confirm?'Foto unggahanmu akan dihapus. Foto Google atau inisial namamu akan tampil kembali.':'Geser foto untuk mengatur posisi, lalu sesuaikan ukuran wajah di dalam lingkaran.'}</p>
        {bitmap && <div className="my-5 flex items-center gap-3">
          <ZoomOut size={18}/>
          <input aria-label="Perbesar foto" type="range" min="1" max="3" step="0.01" value={view.zoom} className="min-w-0 flex-1 accent-[#125989]"
            onChange={e=>{const zoom=Number(e.target.value);setView(fit(bitmap,{zoom,x:view.x*zoom/view.zoom,y:view.y*zoom/view.zoom}));}}/>
          <ZoomIn size={18}/>
          <button aria-label="Atur ulang posisi" className="p-2" onClick={()=>setView(start)}><RotateCcw size={17}/></button>
        </div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={confirm?action+' bg-rose-700 text-white':primary} onClick={submit}>
            {busy?<LoaderCircle className="animate-spin" size={16}/>:confirm?<Trash2 size={16}/>:<Check size={16}/>}
            {confirm?'Ya, hapus':'Simpan foto'}
          </button>
          <button className={secondary} onClick={reset}>Batal</button>
        </div>
      </div>
    </fieldset>}
    {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
  </>;
}
