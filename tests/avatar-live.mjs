import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { withTestAccount } from './live-supabase.mjs';

const baseURL='http://localhost:3194';
const endpoint='/api/profile/avatar';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3194'],
  {windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  await Promise.race([
    new Promise(resolve=>server.stdout.on('data',chunk=>{if(chunk.toString().includes('Ready')) resolve();})),
    once(server,'exit').then(()=>{throw Error('Next startup failed');}),
  ]);
  browser=await chromium.launch({channel:process.env.QA_CHANNEL||'chrome'});
  await withTestAccount(a=>withTestAccount(async b=>{
    const storage=key=>createClient(a.origin,key,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from('medivue-avatars');
    const admin=storage(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const path=a.id+'/avatar.webp';
    const context=await browser.newContext({baseURL,viewport:{width:1366,height:860},serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(18000);
    const get=()=>context.request.get(endpoint);
    const button=name=>page.getByRole('button',{name,exact:true});
    const file=page.getByLabel('Pilih file foto',{exact:true});
    const photo=page.getByAltText('Foto profil',{exact:true});
    const wait=method=>page.waitForResponse(r=>r.url().endsWith(endpoint)&&r.request().method()===method);
    const login=async user=>{
      await page.goto('/profile');
      await page.getByPlaceholder('nama@email.com').fill(user.email);
      await page.getByPlaceholder('Kata sandi',{exact:true}).fill(user.password);
      const response=wait('GET');
      await page.locator('button[type=submit]').click();
      assert.equal((await response).status(),204);
      await button('Unggah foto').waitFor();
    };
    const choose=async color=>{
      const buffer=await sharp({create:{width:720,height:600,channels:3,background:color}}).png().toBuffer();
      await file.setInputFiles({name:'qa.png',mimeType:'image/png',buffer});
      await page.getByLabel('Perbesar foto').press('ArrowRight');
      await page.locator('canvas').press('ArrowLeft');
    };
    const apply=async()=>{
      const response=wait('PUT');
      await button('Simpan foto').click();
      assert.equal((await response).status(),200);
      await photo.waitFor();
      const result=await get();
      assert.equal(result.status(),200);
      const bytes=await result.body();
      const meta=await sharp(bytes).metadata();
      assert.equal(meta.format,'webp');
      assert.equal(meta.width,512);
      assert.equal(meta.height,512);
      assert(!meta.exif && bytes.length<=2097152);
      return bytes;
    };
    try {
      assert.equal((await get()).status(),401);
      await login(a);
      await file.setInputFiles({name:'big.png',mimeType:'image/png',buffer:Buffer.alloc(2097153)});
      await page.getByText(/melebihi 2 MB/).waitFor();
      assert.equal((await context.request.put(endpoint,{headers:{origin:baseURL,'Content-Type':'image/png'},data:Buffer.from('invalid')})).status(),415);
      await choose('#12489a');
      await button('Batal').click();
      assert.equal((await get()).status(),204);
      await choose('#12489a');
      const first=await apply();
      const guest=storage(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
      assert((await guest.download(path)).error);
      const peer=createClient(b.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
      assert.ifError((await peer.auth.signInWithPassword({email:b.email,password:b.password})).error);
      assert((await peer.storage.from('medivue-avatars').download(path)).error);
      console.log('Upload, crop, validation, private storage PASS');
      await page.reload();
      await photo.waitFor();
      for(const width of [1366,320,393]){
        await page.setViewportSize({width,height:860});
        await page.locator('aside img[src^="blob:"]:visible').first().waitFor();
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        if(process.env.QA_CAPTURE) await page.screenshot({path:'.next/profile-'+width+'.png'});
      }
      const dashboard=await context.newPage();
      await dashboard.goto('/dashboard');
      const navPhoto=dashboard.locator('aside img[src^="blob:"]:visible').first();
      await navPhoto.waitFor();
      const chat=await context.newPage();
      await chat.route('**/api/triage',route=>route.fulfill({json:{success:true,data:{
        urgencyLevel:'pantau_di_rumah',reasoning:'QA',nextSteps:['QA'],dangerSignsToWatch:['QA'],
        doctorSummary:{summary:'QA',threeQuestionsForDoctor:[]},
      }}}));
      await chat.route('**/api/chat',route=>route.fulfill({body:'Balasan QA',contentType:'text/plain'}));
      await chat.goto('/checkin?new=1');
      const click=text=>chat.getByText(text,{exact:true}).first().click();
      for(const answer of ['Sakit kepala','Baru beberapa jam','Ringan','Tidak ada keluhan lain','Cukup cemas']){
        await click(answer);
        await click('Lanjut');
      }
      await click('Memilih untuk tidak menjawab');
      await click('Tinjau jawaban');
      await click('Analisis sekarang');
      const input=chat.getByPlaceholder(/Tanyakan keluhan/);
      await input.fill('Pesan uji avatar');
      await input.press('Enter');
      await chat.getByText('Balasan QA',{exact:true}).waitFor();
      const bubble=chat.getByText('Pesan uji avatar',{exact:true}).locator('../..');
      const chatPhoto=bubble.locator('img[src^="blob:"]');
      await chatPhoto.waitFor();
      await chat.getByText(/Menyinkronkan chat/).waitFor({state:'hidden'});
      await chat.goto('/history');
      await click('Lanjutkan chat');
      await chatPhoto.waitFor();
      const before=await chatPhoto.getAttribute('src');
      console.log('New chat and resumed history avatar PASS');
      const changed=dashboard.waitForResponse(r=>r.url().endsWith(endpoint));
      await page.bringToFront();
      await choose('#ee9a33');
      assert(!first.equals(await apply()));
      assert.equal((await changed).status(),200);
      await bubble.locator('img[src^="blob:"]:not([src="'+before+'"])').waitFor();
      assert.equal((await admin.list(a.id)).data.length,1);
      await button('Hapus foto profil').click();
      const removed=wait('DELETE');
      await button('Ya, hapus').click();
      assert.equal((await removed).status(),204);
      await navPhoto.waitFor({state:'hidden'});
      await chatPhoto.waitFor({state:'detached'});
      await bubble.getByText('M',{exact:true}).waitFor();
      console.log('Live chat avatar replacement and initials fallback PASS');
      console.log('Live dashboard tab updated PASS');
      await button('Unggah foto').waitFor();
      assert.equal((await get()).status(),204);
      assert.equal((await admin.list(a.id)).data.length,0);
      console.log('Reload, responsive layout, replacement and deletion PASS');
    } finally {
      await context.close();
      const result=await admin.remove([path]);
      assert.ifError(result.error);
      assert.equal((await admin.list(a.id)).data.length,0);
    }
  }));
} finally {
  await browser?.close();
  server.kill();
}
