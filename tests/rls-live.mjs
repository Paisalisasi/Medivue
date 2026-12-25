import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { withTestAccount } from './live-supabase.mjs';

// Only exercise rows created in this run. Admin credentials stay in the fixture helper.
await withTestAccount(a => withTestAccount(async b => {
  const client = () => createClient(a.origin,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  });
  const accounts=[];
  for(const {email,password} of [a,b]){
    const db=client();
    const {data,error}=await db.auth.signInWithPassword({email,password});
    assert.ifError(error);
    accounts.push({db,id:data.user.id});
  }
  const ids=accounts.map(account=>account.id);
  assert.notEqual(ids[0],ids[1]);
  const fixtures={
    profiles:{region:'QA'},
    symptom_sessions:{urgency_level:'terjadwal'},
    diary_entries:{note:'QA',severity:1},
    doctor_letters:{document_id:'qa',letter:{sample:true}},
    checkins:{anxiety_before:1},
  };
  for(const [table,fields] of Object.entries(fixtures)){
    const owner=table==='profiles'?'id':'user_id';
    for(const {db,id} of accounts){
      const {error}=await db.from(table).upsert({...fields,[owner]:id});
      assert.ifError(error);
    }
    for(const {db,id} of accounts){
      const {data,error}=await db.from(table).select(owner).in(owner,ids);
      assert.ifError(error);
      assert(data.length===1 && data[0][owner]===id,table+' account scope');
      const changed=await db.from(table).update(fields).in(owner,ids).select(owner);
      assert.ifError(changed.error);
      assert(changed.data.length===1 && changed.data[0][owner]===id,table+' update scope');
    }
    const guest=await client().from(table).select(owner).in(owner,ids);
    assert(guest.error?.code==='42501'||guest.data?.length===0,table+' guest scope');
    for(const {db,id} of accounts){
      const removed=await db.from(table).delete().in(owner,ids).select(owner);
      assert.ifError(removed.error);
      assert(removed.data.length===1 && removed.data[0][owner]===id,table+' delete scope');
    }
    console.log(table,'owner CRUD, isolation and guest read PASS');
  }
}));
