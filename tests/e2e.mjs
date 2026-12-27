import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { once } from 'node:events';

const gemini = process.argv.includes('--live-gemini');
const live = gemini || process.argv.includes('--live-supabase');
if (live && process.env.QA_DEV) throw new Error('Use an isolated production build');
const origin = process.env.QA_DEV ? 'http://localhost:3000' : 'http://localhost:3188';
const server = !process.env.QA_DEV && spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3188'],{windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  if(server) await Promise.race([new Promise(resolve=>server.stdout.on('data',data=>{if(data.toString().includes('Ready'))resolve()})),once(server,'exit').then(()=>{throw Error('Next failed to start')})]);
  browser = await chromium.launch({channel:process.env.QA_CHANNEL || 'chrome'});
  if (live) {
    const {withTestAccount} = await import('./live-supabase.mjs');
    for (const width of gemini ? [393] : [393,1366]) {
      await withTestAccount(qa=>run(width,qa));
      if(process.exitCode) break;
    }
  } else await Promise.all([320,375,393,430,1366].map(width=>run(width)));
} finally {
  await browser?.close();
  if(server) server.kill();
}

async function run(width,qa) {
  const context = await browser.newContext({viewport:{width,height:820},baseURL:origin,serviceWorkers:'block'});
  const page = await context.newPage();
  const midnightTest = !qa && [393,1366].includes(width);
  if(midnightTest) await context.clock.install({time:new Date(2026,11,31,23,58,0)});
  page.setDefaultTimeout(qa ? 30000 : 18000);
  const errors = [];
  const providers = new Map();
  if(gemini) page.on('response', res=>{
    const path = new URL(res.url()).pathname;
    if(['/api/triage','/api/chat','/api/chat/letter'].includes(path)){
      const provider = res.headers()['x-ai-provider'];
      providers.set(path,provider);
      console.log(path,res.status(),provider);
    }
  });
  let chatBody;
  let sessionReads = 0;
  let resetRequests = 0;
  const db = {profiles:[],symptom_sessions:[],doctor_letters:[],diary_entries:[]};
  const rows = table=>qa ? qa.rows(table) : db[table];
  let logged = false, offlineChat=false, failDiary=true, failLogin=true, failSave=true;
  let failAnalysis = !qa && width === 375;
  const user = qa ?? {id:'00000000-0000-4000-8000-000000000001',email:'dummy@example.test',user_metadata:{display_name:'Faisal QA'},created_at:new Date().toISOString()};
  const formal = !qa && width === 1366;
  if (formal) db.profiles.push({id:user.id,tone_pref:'formal',detail_pref:'detail'});
  const data = {urgencyLevel:'pantau_di_rumah',reasoning:'Test QA',nextSteps:['Test'],dangerSignsToWatch:['Test'],doctorSummary:{summary:'Ringkasan QA',threeQuestionsForDoctor:['Tes?']}};
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)});
  if(qa) page.on('response', async response=>{
    const {pathname}=new URL(response.url());
    if(pathname.startsWith('/rest/v1/') || pathname.startsWith('/api/auth/')){
      const code=response.ok() ? '' : await response.json().then(body=>body.code || '').catch(()=>'');
      if(!response.ok() || response.request().method()!=='GET')console.log(response.request().method(),pathname,response.status(),code);
    }
  });
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url()), path=url.pathname;
    const json=(json,status=200)=>route.fulfill({json,status});
    if(path.startsWith('/rest/v1/')){
      const table=path.split('/').pop(), rows=db[table];
      if(table==='symptom_sessions' && req.method()==='GET')sessionReads++;
      if(!rows) return json({},400);
      if(offlineChat && table==='symptom_sessions' && req.method()==='PATCH') return json({message:'offline'},503);
      if(failDiary && table==='diary_entries' && req.method()==='GET')return json({message:'offline'},400);
      if(table==='doctor_letters' && req.method()==='POST' && failSave)return json({message:'offline'},400);
      if(qa) return url.origin===qa.origin ? route.continue() : route.abort();
      const matching=rows.filter(row=>[...url.searchParams].every(([k,v])=>!v.startsWith('eq.')||row[k]===v.slice(3)));
      const payload=req.postDataJSON();
      let result=matching;
      if(req.method()==='POST'){
        const key=table==='doctor_letters'?'document_id':'id';
        let row=rows.find(r=>r[key]===payload[key]);
        if(!row){
          const created = midnightTest && table==='diary_entries' ? new Date(2027,0,1,0,0,1) : new Date();
          row={created_at:created.toISOString()};
          rows.unshift(row);
        }
        Object.assign(row,payload);
        result=[row];
      }
      if(req.method()==='PATCH') matching.forEach(row=>Object.assign(row,payload));
      if(req.method()==='DELETE') db[table]=rows.filter(row=>!matching.includes(row));
      return json(req.headers().accept?.includes('object+json')?result[0]??null:result);
    }
    if(url.origin!==origin) return route.abort();
    if(!path.startsWith('/api/')) return route.continue();
    if(path==='/api/auth/forgot'){ resetRequests++; return json({success:true}); }
    if(path==='/api/auth/login' && failLogin)return json({error:'Tidak cocok QA'},400);
    if(qa && path.startsWith('/api/auth/'))return route.continue();
    if(path==='/api/auth/login')logged=true;
    if(path==='/api/auth/logout')logged=false;
    if(path.startsWith('/api/auth/'))return json(logged?{user,accessToken:'fixture'}:{});
    if(gemini && ['/api/triage','/api/chat','/api/chat/letter'].includes(path))return route.continue();
    if(path==='/api/profile/avatar' && !qa)return route.fulfill({status:204});
    if(path==='/api/profile/avatar' && qa)return route.continue();
    if(path==='/api/triage' && failAnalysis){
      failAnalysis=false;
      return json({error:'Analisis belum tersedia. Coba lagi nanti.'},503);
    }
    if(path==='/api/triage')return json({success:true,data});
    if(path==='/api/chat'){
      chatBody=req.postDataJSON();
      return route.fulfill({body:'Balasan QA\n\nContoh: 1. Poin pertama. 2. Poin kedua. • Penutup',contentType:'text/plain'});
    }
    if(path==='/api/chat/letter')return json({success:false},503);
    return json({},404);
  });
  const click = text=>page.getByText(text,{exact:true}).filter({visible:true}).first().click();
  const nav = name=>page.getByRole('navigation',{name:'Menu dashboard'}).getByRole('link',{name}).click();
  const check = async label=>{
    if (!qa) {
      assert.doesNotMatch(await page.locator('body').innerText(), /\b(?:gemini|supabase)\b/i, label);
    }
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if(overflow>1) console.log(await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(n=>n.getBoundingClientRect().right>innerWidth).slice(0,8).map(n=>[n.tagName,n.className?.toString().slice(0,65),n.clientWidth])));
    if(overflow>1) errors.push(label+' overflow '+overflow);

  };
  try {
    if (!qa) {
      await page.goto('/');
      await click('Sejak kemarin');
      await page.getByText(/Sejak kemarin\. Seberapa/).waitFor();
      assert.equal(await page.locator('a[href^="tel:"]').count(),0);
      assert.equal(await page.locator('a[href="https://www.kemkes.go.id/id/layanan/psc-119"]').count(),2);
      await check('landing');
      if (width < 768) {
        await page.getByLabel('Buka menu').click();
        await page.keyboard.press('Escape');
        await page.getByLabel('Buka menu').click();
      }
      await page.locator('header a[href="/#fitur"]:visible').click();
      await page.waitForURL('**/#fitur');
      await click('Mual');
      await page.getByText('Sejak kapan kamu mengalami mual?').waitFor();
      for (const name of ['Catatan harian','Riwayat','Surat dokter','Cek gejala']) {
        await page.getByRole('button',{name, exact:true}).click();
        assert.equal(await page.locator('#contoh h3').textContent(),name);
        await check(name);
      }
      await page.locator('summary').first().click();
      assert.equal(await page.locator('details[open]').count(),1);
      await click('Baca kebijakan privasi');
      await page.locator('article').waitFor();
      await check('privacy');
      assert.equal(await page.locator('a[href^="tel:"]').count(),0);
      await click('Kembali ke beranda');
      await page.locator('main a[href="/auth?redirect=/checkin"]').first().click();
      await page.waitForURL('**/auth?redirect=/checkin');
    }
    await page.goto('/dashboard');
    await page.getByPlaceholder('nama@email.com').fill(user.email);
    await page.getByPlaceholder('Kata sandi',{exact:true}).fill('DummyExample123!');
    await page.locator('button[type=submit]').click();
    await page.getByText(/Tidak cocok QA/).waitFor();
    failLogin=false;
    await page.getByPlaceholder('Kata sandi',{exact:true}).fill(qa?.password ?? 'DummyExample123!');
    await page.locator('button[type=submit]').click();
    await page.getByText('Mulai cek gejala',{exact:true}).waitFor();
    await check('login');
    const shortcuts = page.getByRole('region',{name:'Aktivitas harian'});
    assert.equal(await shortcuts.getByRole('link',{name:/Tulis catatan/}).getAttribute('href'),'/diary');
    await shortcuts.getByRole('button',{name:/Latihan pernapasan/}).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({state:'hidden'});
    await click('Mulai cek gejala');
    await click('Sakit kepala');
    await click('Lanjut');
    await page.getByText('Baru beberapa jam',{exact:true}).waitFor();
    await page.goto('/dashboard');
    await click('Mulai cek gejala');
    await click('Lanjutkan pemeriksaan');
    for(const choice of ['Baru beberapa jam','Ringan','Tidak ada keluhan lain','Cukup cemas']){
      await click(choice);
      await check(choice);
      await click('Lanjut');
    }
    await click('Memilih untuk tidak menjawab');
    await click('Tinjau jawaban');
    const inserted = qa && page.waitForResponse(r=>r.request().method()==='POST' && r.url().includes('/rest/v1/symptom_sessions'));
    await click('Analisis sekarang');
    if (!qa && width === 375) {
      await page.getByText('Analisis belum tersedia. Coba lagi nanti.').waitFor();
      assert.equal(db.symptom_sessions.length,0);
      await page.reload();
      await click('Analisis sekarang');
    }
    const input=page.getByPlaceholder(/Tanyakan keluhan/);
    if(qa) assert((await inserted).ok());
    offlineChat=true;
    const escalation = !gemini && width===393;
    const patientNote='Saya sudah beristirahat selama 30 menit dan belum minum obat.';
    if(!qa) {
      await page.getByText(formal ? /Halo, Faisal\./ : /Hai, Faisal\./).waitFor();
      await input.fill('Baris pertama');
      await input.press('Shift+Enter');
      await input.pressSequentially('Baris kedua');
      assert.equal(await input.inputValue(),'Baris pertama\nBaris kedua');
      assert.equal(chatBody,undefined);
    }
    await input.fill(gemini ? patientNote+' Bisakah kamu merangkum kondisi saya?' : escalation ? 'Sekarang saya sulit bernapas.' : 'Pertanyaan QA');
    await input.press('Enter');
    if (gemini) {
      await page.locator('button:enabled').filter({hasText:'Coba sinkronkan'}).waitFor();
    } else await page.getByText('Balasan QA',{exact:true}).first().waitFor();
    if(!qa){
      assert.equal(chatBody.tonePreference,formal ? 'formal' : 'santai');
      assert.equal(chatBody.detailPreference,formal ? 'detail' : 'ringkas');
      assert(!JSON.stringify(chatBody).includes('Faisal'));
      const first=await page.getByText('Poin pertama.',{exact:true}).boundingBox();
      const second=await page.getByText('Poin kedua.',{exact:true}).boundingBox();
      assert(second.y >= first.y + first.height);
    }
    await page.getByText(/Chat baru tersimpan/).waitFor();
    assert(await page.getByRole('button',{name:/Akhiri/}).first().isDisabled());
    offlineChat=false;
    await click('Coba sinkronkan');
    await page.getByText(/Chat baru tersimpan/).waitFor({state:'hidden'});
    await page.getByText(/Menyinkronkan chat/).waitFor({state:'hidden'});
    assert.equal((await rows('symptom_sessions'))[0].answers.chat.length,2);
    if(escalation) assert.equal((await rows('symptom_sessions'))[0].urgency_level,'darurat');
    await check('chat');
    await input.fill('Draf QA');
    const leave=page.getByRole('dialog',{name:'Yakin mau keluar dari chat?'});
    for(let i=0;i<2;i++){
      await page.goBack();
      await leave.getByText('Pesan yang belum dikirim akan hilang.').waitFor();
      await leave.getByRole('button',{name:'Tetap di chat'}).click();
      assert.equal(await input.inputValue(),'Draf QA');
    }
    const logos=page.getByRole('button',{name:'Medivue — kembali ke dashboard'});
    assert.equal(await logos.count(),width>=1024?2:1);
    for(const logo of await logos.all()){
      await logo.click();
      await leave.getByText('Pesan yang belum dikirim akan hilang.').waitFor();
      await leave.getByRole('button',{name:'Tetap di chat'}).click();
      assert.equal(await input.inputValue(),'Draf QA');
    }
    await input.fill('');
    await page.getByRole('button',{name:width>=1024?'Kembali ke Dashboard':'Keluar dari chat, kembali ke dashboard',exact:true}).click();
    if(width<1024){
      await leave.getByRole('button',{name:'Tetap di chat'}).click();
      await page.goBack();
    }
    await leave.getByRole('button',{name:'Ke dashboard'}).click();
    await page.waitForURL('**/dashboard');
    await page.getByText('Chat belum selesai',{exact:true}).first().waitFor();
    sessionReads=0;
    await page.goto('/history');
    await page.getByText('Lanjutkan chat',{exact:true}).waitFor();
    assert.equal(sessionReads,1);
    await click('Lanjutkan chat');
    if(gemini) await page.getByText(/Saya sudah beristirahat/).first().waitFor();
    else await page.getByText('Balasan QA',{exact:true}).first().waitFor();
    await page.goBack();
    await leave.getByRole('button',{name:'Tetap di chat'}).click();
    await page.getByRole('button',{name:/Akhiri/}).first().click();
    await check('resume');
    await page.getByRole('button',{name:'Simpan & Selesai'}).click();
    await page.getByText(/Surat belum tersimpan/).waitFor();
    assert.equal((await rows('doctor_letters')).length,0);
    failSave=false;
    await page.getByRole('button',{name:'Simpan & Selesai'}).click();
    await page.waitForURL('**/dashboard');
    await nav('Surat dokter');
    await page.getByText('Buka penuh',{exact:true}).waitFor();
    await check('letters');
    await click('Buka penuh');
    await page.getByText('Salin teks',{exact:true}).filter({visible:true}).waitFor();
    await check('modal');
    await page.emulateMedia({media:'print'});
    if(gemini){
      assert.deepEqual([...providers.values()],['gemini','gemini','gemini']);
      const saved = (await rows('doctor_letters'))[0].letter;
      const session = (await rows('symptom_sessions'))[0];
      assert.equal(saved.clinicalSummary,session.answers.result.doctorSummary.summary);
      assert.equal(saved.patientOverview.urgencyLevel,session.urgency_level);
      assert.equal(saved.sessionId,session.id);
      assert.deepEqual(saved.homeCareTried,[patientNote]);
      assert(await page.getByText(patientNote,{exact:true}).filter({visible:true}).count()>=1);
      assert(await page.getByText(saved.clinicalSummary,{exact:true}).filter({visible:true}).count()>=1);
    } else {
      const saved=(await rows('doctor_letters'))[0].letter;
      assert.equal(saved.patientOverview.urgencyLevel,escalation?'darurat':'pantau_di_rumah');
      const summary=(escalation?'Peringatan darurat dipicu oleh pesan pasien. Konfirmasi gejala terbaru. ':'')+'Keluhan yang dilaporkan pasien: Sakit kepala. Durasi: Baru beberapa jam. Tingkat keluhan: ringan. Saat check-in, pasien tidak melaporkan keluhan lain.';
      assert.equal((await rows('doctor_letters'))[0].letter.clinicalSummary,summary);
      assert(await page.getByText(summary,{exact:true}).filter({visible:true}).count()>=1);
    }
    const pdf=await page.pdf({format:'A4'});
    assert(pdf.length>12000);
    const pages=pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
    console.log(width,'A4 pages',pages);
    assert.equal(pages,1);
    await page.emulateMedia({media:'screen'});
    await click('Selesai');
    const removeHistory=async()=>{
      await nav('Riwayat');
      await click('Lihat detail');
      await click('Hapus riwayat');
      await click('Ya, hapus');
      await page.getByText('Belum ada pemeriksaan.').waitFor();
      assert.equal((await rows('symptom_sessions')).length,0);
    };
    if(width===1366){
      await removeHistory();
      assert.equal((await rows('doctor_letters')).length,1);
      await nav('Surat dokter');
    }
    await click('Hapus surat');
    await click('Batal');
    assert.equal((await rows('doctor_letters')).length,1);
    await click('Hapus surat');
    await click('Ya, hapus');
    await page.getByText('Belum ada surat tersimpan.').waitFor();
    assert.equal((await rows('doctor_letters')).length,0);
    if(width!==1366){
      assert.equal((await rows('symptom_sessions'))[0].answers.chatClosed,true);
      await removeHistory();
    }
    await nav('Catatan harian');
    await page.getByText(/Catatan sebelumnya belum bisa/).waitFor();
    assert.equal(await page.getByText(/Belum ada catatan/).count(),0);
    failDiary=false;
    await click('Coba lagi');
    await page.getByText(/Belum ada catatan/).waitFor();
    if(midnightTest){
      const today=page.locator('button[aria-current="date"]');
      assert.equal(await today.textContent(),'31');
      assert.notEqual(await today.evaluate(el=>getComputedStyle(el).boxShadow),'none');
      await page.getByRole('button',{name:'24 Desember 2026'}).click();
      assert.equal(await today.getAttribute('aria-pressed'),'false');
      await page.getByRole('button',{name:'24 Desember 2026'}).click();
      await context.clock.fastForward(121000);
      await page.getByRole('button',{name:'1 Januari 2027',exact:true}).waitFor();
      assert.equal(await today.textContent(),'1');
      await page.getByLabel('Bulan sebelumnya').click();
      assert.equal(await today.count(),0);
      await click('Hari ini');
      assert.equal(await today.getAttribute('aria-pressed'),'true');
    }
    await page.getByPlaceholder(/Ceritakan yang kamu/).fill('Catatan QA');
    await click('Simpan catatan');
    const noteRow=page.locator('summary').filter({hasText:'Catatan QA'});
    await noteRow.waitFor();
    const diarySearch=page.getByPlaceholder('Cari catatan...');
    await diarySearch.fill('Tidak cocok QA');
    await noteRow.waitFor({state:'hidden'});
    await page.getByRole('button',{name:/tingkat tertinggi/}).click();
    await page.waitForFunction(()=>{
      const row=document.activeElement;
      if(row?.tagName!=='SUMMARY'||!row.textContent.includes('Catatan QA')) return false;
      const b=row.getBoundingClientRect();
      return b.top>=0 && b.bottom<=innerHeight-(innerWidth<1024?72:0);
    });
    assert.equal(await diarySearch.inputValue(),'');
    await noteRow.click();
    assert.equal((await rows('diary_entries'))[0].note,'Catatan QA');
    await click('Edit catatan');
    await page.getByLabel('Edit catatan').fill('Revisi QA');
    await click('Simpan perubahan');
    await page.getByLabel('Edit catatan',{exact:true}).waitFor({state:'hidden'});
    await page.locator('details[open] > p').filter({hasText:'Revisi QA'}).waitFor();
    assert.equal((await rows('diary_entries'))[0].note,'Revisi QA');
    await check('diary');
    if(width>=1024){
      const form=await page.locator('form').filter({hasText:'Simpan catatan'}).boundingBox();
      const previous=await page.getByRole('heading',{name:/Catatan sebelumnya/}).boundingBox();
      const gap=previous.y-form.y-form.height;
      assert(gap>=0 && gap<=32, 'Diary history gap: '+gap);
    }
    page.once('dialog',d=>d.accept());
    await click('Hapus');
    await page.getByText(/Belum ada catatan/).waitFor();
    assert.equal((await rows('diary_entries')).length,0);
    await page.locator('a[href="/profile"]:visible').first().click();
    await click('Keamanan');
    await click('Ubah kata sandi');
    await page.getByRole('heading',{name:'Lupa kata sandi?'}).waitFor();
    assert.equal(await page.getByLabel('Alamat email').inputValue(),user.email);
    assert.equal(resetRequests,0);
    await click('Kirim tautan reset');
    await page.getByText(/Jika email tersebut terdaftar/).waitFor();
    assert.equal(resetRequests,1);
    await click('Kembali ke keamanan akun');
    await page.getByRole('heading',{name:'Keamanan akun'}).waitFor();
    await click('Profil Saya');
    await click('Edit data pribadi');
    await page.getByLabel('Kota atau wilayah',{exact:true}).first().fill('Bandung');
    await click('Kesehatan');
    await page.getByRole('tab',{name:/Profil Saya, perubahan belum disimpan/}).waitFor();
    page.once('dialog',d=>d.dismiss());
    await nav('Beranda');
    assert.equal(new URL(page.url()).pathname,'/profile');
    await check('profile');
    await click('Profil Saya');
    await click('Simpan data pribadi');
    await page.getByText('Bandung',{exact:true}).first().waitFor();
    assert.equal((await rows('profiles'))[0].region,'Bandung');
    if(qa){
      await click('Kesehatan');
      await click('Edit data kesehatan');
      await click('Asma');
      await page.getByLabel('Alergi lain').fill('QA');
      await click('Simpan data kesehatan');
      await page.getByRole('button',{name:'Edit data kesehatan'}).waitFor();
      await click('Preferensi');
      await click('Edit preferensi');
      await click('Formal');
      await click('Detail');
      await click('Simpan preferensi');
      await page.getByRole('button',{name:'Edit preferensi'}).waitFor();
      const profile=(await rows('profiles'))[0];
      assert.deepEqual(profile.conditions,['Asma']);
      assert.deepEqual(profile.allergies,['QA']);
      assert.equal(profile.region,'Bandung');
      assert.equal(profile.tone_pref,'formal');
      assert.equal(profile.detail_pref,'detail');
      await page.reload();
      await page.getByText('Bandung',{exact:true}).first().waitFor();
    }
    if(width<1024)await page.getByLabel('Menu lainnya').click();
    await click('Keluar');
    const logout=page.getByRole('dialog',{name:'Yakin mau keluar dari akun?'});
    await logout.getByRole('button',{name:'Batal'}).click();
    if(width<1024)await page.getByLabel('Menu lainnya').click();
    await click('Keluar');
    await logout.getByRole('button',{name:'Ya, keluar'}).click();
    await page.waitForURL('**/auth**');
    await page.getByPlaceholder('nama@email.com').waitFor();
    if(qa){
      await page.goto('/dashboard');
      await page.waitForURL('**/auth**');
    }
    assert.deepEqual(errors,[]);
    console.log(width,'PASS');
  } catch(e) {
    if(!qa) console.error(page.url(),(await page.locator('body').innerText()).slice(-650),errors);
    console.error(qa ? [e.name,e.stack.split('\n').find(line=>line.includes('at run ('))] : e.message.slice(0,600)); process.exitCode=1;
  } finally { await context.close(); }
}
