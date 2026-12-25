import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { withTestAccount } from './live-supabase.mjs';

const baseURL='http://localhost:3193';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3193'],
  {windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  await Promise.race([
    new Promise(resolve=>server.stdout.on('data',chunk=>{if(chunk.toString().includes('Ready')) resolve();})),
    once(server,'exit').then(()=>{throw Error('Next startup failed');}),
  ]);
  browser=await chromium.launch({channel:process.env.QA_CHANNEL||'chrome'});
  await withTestAccount(async ({email,password})=>{
    const context=await browser.newContext({baseURL,serviceWorkers:'block'});
    context.setDefaultTimeout(12000);
    const page=await context.newPage();
    const login=async()=>{
      await page.getByPlaceholder('nama@email.com').fill(email);
      await page.getByPlaceholder('Kata sandi',{exact:true}).fill(password);
      await page.locator('button[type=submit]').click();
      await page.getByText('Mulai cek gejala',{exact:true}).waitFor();
    };
    await page.goto('/dashboard');
    await login();
    const cookies=(await context.cookies()).filter(c=>['mv_at_v2','mv_rt_v2'].includes(c.name));
    assert.equal(cookies.length,2);
    for(const c of cookies) assert(c.httpOnly && c.expires-Date.now()/1000<=301 && c.expires>Date.now()/1000+270);
    await page.goto('/');
    await page.waitForURL('**/dashboard');
    await page.getByText('Mulai cek gejala',{exact:true}).waitFor();
    console.log('Private navigation and cookie lifetime PASS');
    await context.clock.install();
    // Reload to register application timers with the simulated clock.
    await page.reload();
    await page.getByText('Mulai cek gejala',{exact:true}).waitFor();
    await context.clock.fastForward(240000);
    const touch=page.waitForResponse(r=>r.url().endsWith('/api/auth/session')&&r.request().method()==='POST');
    await page.keyboard.press('Tab');
    assert.equal((await touch).status(),204);
    await context.clock.fastForward(70000);
    assert(await page.getByText('Mulai cek gejala',{exact:true}).isVisible());
    const other=await context.newPage();
    await other.goto('/diary');
    await other.getByText('Simpan catatan',{exact:true}).waitFor();
    const logout=other.waitForResponse(r=>r.url().endsWith('/api/auth/logout')).catch(()=>null);
    await context.clock.fastForward(232000);
    for(const tab of [page,other]) await tab.getByPlaceholder('nama@email.com').waitFor();
    await logout;
    assert.equal((await context.request.get('/api/diary')).status(),401);
    await page.goBack();
    await page.getByPlaceholder('nama@email.com').waitFor();
    await page.goto('/dashboard');
    await page.getByPlaceholder('nama@email.com').waitFor();
    await page.goto('/');
    await page.getByRole('link',{name:/Masuk/}).first().waitFor();
    console.log('Active extension, idle lock, multi-tab, API, Back and landing PASS');
    await other.close();
    await page.goto('/auth');
    await login();
    await page.close();
    // Simulate absence with no app tab open. Browser cookie expiry uses real wall time.
    const reopened=await context.newPage();
    await context.clock.fastForward(305000);
    await context.clearCookies();
    await reopened.goto('/');
    await reopened.getByText(/Sesi berakhir setelah 5 menit/).waitFor();
    await reopened.getByPlaceholder('nama@email.com').waitFor();
    console.log('Reopen after expiry PASS');
    await context.close();
  });
} finally {
  await browser?.close();
  server.kill();
}
