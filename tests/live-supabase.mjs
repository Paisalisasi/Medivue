import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const tables = {
  diary_entries: 'user_id',
  doctor_letters: 'user_id',
  symptom_sessions: 'user_id',
  profiles: 'id',
};

export async function withTestAccount(run) {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(url.protocol, 'https:');
  assert(url.hostname.endsWith('.supabase.co'));
  const admin = createClient(url.origin, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const runId = randomUUID();
  const email = 'medivue-qa-' + runId + '@example.com';
  const password = randomBytes(24).toString('hex') + 'Qa!7';
  const {data, error} = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: {qa_run:runId},
    user_metadata: {display_name:'Medivue QA'},
  });
  if(error) throw new Error('QA setup: ' + error.status + ' ' + error.code);
  const account = data.user;
  assert(account?.id && account.email === email && account.app_metadata.qa_run === runId);
  async function rows(table) {
    assert(Object.hasOwn(tables,table));
    const result = await admin.from(table).select('*').eq(tables[table],account.id);
    if(result.error) throw new Error(table+' '+result.error.code);
    return result.data;
  }
  try {
    console.log('Temporary account created');
    await run({id:account.id,email,password,rows,origin:url.origin});
  } finally {
    for(const table of Object.keys(tables)) {
      const result = await admin.from(table).delete().eq(tables[table],account.id);
      if(result.error) console.warn('Cleanup',table,result.error.code);
    }
    const deleted = await admin.auth.admin.deleteUser(account.id);
    if(deleted.error) throw new Error('QA cleanup failed for '+account.id+' '+deleted.error.code);
    for(const table of Object.keys(tables)) assert.equal((await rows(table)).length,0);
    console.log('QA account removed and all four tables verified clean');
  }
}
