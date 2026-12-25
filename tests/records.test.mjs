import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function load(path, imports) {
  const code = ts.transpile(readFileSync(path, 'utf8'), {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  });
  const result = {};
  new Function('exports', 'require', code)(result, id => imports[id]);
  return result;
}

function fixture(remote = []) {
  const storage = {};
  const localStorage = Object.assign(Object.create({
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  }), storage);
  globalThis.window = { localStorage };
  const cache = load('src/lib/storage.ts', {});
  const row = { id: 'case', symptoms: {mainSymptom:'test'}, answers: {result: {}, chat: remote} };
  const db = {
    offline: false, filters: {}, writes: 0,
    from() { this.filters = {}; return this; },
    select() { return this; },
    eq(key, value) { this.filters[key] = value; return this; },
    is() { return this; },
    order() { return {data:[row]}; },
    update(value) {
      this.writes++;
      if (value.answers) row.answers = value.answers;
      return this;
    },
    delete() { this.writes++; return this; },
    get data() { return [row]; },
    single() { return this.offline ? { error: new Error('offline') } : {data:row}; },
  };
  const records = load('src/lib/supabase/records.ts', {
    './client': { supabase: db }, '@/lib/storage': cache, '@/lib/rules/redFlags':load('src/lib/rules/redFlags.ts',{}),
  });
  const save = messages => records.persistChat('owner', 'case', messages);
  const pending = () => cache.readPendingChat('owner', 'case');
  return { db, row, save, pending, cache, records, localStorage };
}

const a = {id:'a',role:'user',content:'one'};
const b = {id:'b',role:'assistant',content:'two'};

test('a patient emergency persists with the chat and survives a history reload', async()=>{
  const {save,row,records}=fixture();
  row.answers.result={urgencyLevel:'pantau_di_rumah',nextSteps:['Pantau di rumah']};
  assert.equal(await save([a,{...b,content:'Waspadai nyeri dada'}]),'synced');
  assert.equal(row.answers.result.urgencyLevel,'pantau_di_rumah');
  assert.equal(await save([a,{...b,content:'Waspadai nyeri dada'},{...a,id:'c',content:'Saya tidak bisa bernapas'}]),'synced');
  assert.equal(row.answers.result.urgencyLevel,'darurat');
  assert.match(row.answers.result.nextSteps[0],/IGD/);
  const {sessions}=await records.listHealthSessions('owner');
  assert.equal(sessions[0].urgencyLevel,'darurat');
});

test('medical rules distinguish denials, separate fields, repeated and severe symptoms',()=>{
  const {checkRedFlags}=load('src/lib/rules/redFlags.ts',{});
  for(const mainSymptom of ['Saya tidak pingsan','Tidak ada nyeri dada','tidak pernah sulit bernafas']){
    assert.equal(checkRedFlags({mainSymptom}).hasRedFlag,false);
  }
  for(const mainSymptom of ['Tidak ada nyeri dada tetapi sekarang nyeri dada','Saya tidak bisa bernapas','tiba-tiba bicara pelo','sulit BERNAFAS']){
    assert.equal(checkRedFlags({mainSymptom}).hasRedFlag,true);
  }
  assert(checkRedFlags({mainSymptom:'Sesak napas',severity:'berat'}).hasRedFlag);
  assert(checkRedFlags({mainSymptom:'tidak ada',accompanyingSymptoms:['nyeri dada']}).hasRedFlag);
});

test('offline letter keeps only reported details and never downgrades an emergency',()=>{
  const {createDoctorLetter,confirmedCare}=load('src/lib/doctorLetter.ts',{
    '@/lib/rules/redFlags':load('src/lib/rules/redFlags.ts',{}),
    '@/lib/urgency':load('src/lib/urgency.ts',{}),
    './gemini/guard':load('src/lib/gemini/guard.ts',{}),
  });
  const letter=createDoctorLetter({triageContext:{mainSymptom:'Pusing',urgencyLevel:'pantau_di_rumah',
    doctorSummary:{summary:'Usia 45 tahun',threeQuestionsForDoctor:['Diabetes saya?']}},
    messages:[{role:'assistant',content:'Alergi penisilin'},{role:'user',content:'Sekarang sulit bernapas'}]});
  assert.equal(letter.patientOverview.urgencyLevel,'darurat');
  assert.equal(letter.patientOverview.duration,'Belum dicatat');
  assert.doesNotMatch(JSON.stringify(letter),/diabetes|45 tahun|penisilin/i);
  for(const text of ['Ibu saya sudah minum obat.', 'Saya belum minum obat.', 'Saya sudah minum obat?', 'Saya akan kompres.']){
    assert(!confirmedCare(text));
  }
  assert(confirmedCare('Saya sudah beristirahat selama 30 menit dan belum minum obat.'));
});

test('different branches of equal length keep both versions', async () => {
  const f = fixture([a]);
  assert.equal(await f.save([b]), 'conflict');
  assert.deepEqual(f.pending(), [b]);
  assert.deepEqual(f.row.answers.chat, [a]);
  const result = await f.records.listHealthSessions('owner');
  assert.equal(result.pending, 1);
  assert.deepEqual(result.sessions[0].localConflict, [b]);
  assert.equal(f.db.writes, 0);
});

test('matching id with different content does not overwrite the remote', async () => {
  const f = fixture([a]);
  assert.equal(await f.save([{...a, content:'other'}, b]), 'conflict');
  assert.equal(f.db.writes, 0);
});

test('offline data survives until successful retry and is isolated by owner', async () => {
  const f = fixture([a]);
  f.db.offline = true;
  assert.equal(await f.save([a,b]), 'local');
  assert.deepEqual(f.pending(), [a,b]);
  assert.equal(f.cache.pendingKeys('owner').length, 1);
  assert.deepEqual(f.cache.pendingKeys('other'), []);
  f.db.offline = false;
  assert.equal(await f.save([a,b]), 'synced');
  assert.deepEqual(f.row.answers.chat, [a,b]);
  assert.equal(f.pending(), null);
  assert.equal(await f.save([a,b]), 'synced');
  assert.equal(f.db.writes, 1);
});

test('offline and storage blocked reports failure', async () => {
  const f = fixture();
  f.db.offline = true;
  f.localStorage.setItem = () => { throw new Error('storage full'); };
  assert.equal(await f.save([a]), 'failed');
});

test('editing and deleting a diary entry scope mutations to user and entry', async () => {
  const f = fixture();
  for (const change of [{ note: 'note', severity: 2 }, null]) {
    await f.records.changeDiaryEntry('owner','entry',change);
    assert.deepEqual(f.db.filters, {user_id:'owner', id:'entry'});
  }
  f.db.offline = true;
  await assert.rejects(f.records.changeDiaryEntry('owner','entry',null));
});


test('history and letters share the session read and retain legacy-only letters', async () => {
  const f = fixture();
  f.row.created_at = '2026-01-01T00:00:00Z';
  f.row.answers.doctorLetter = { documentId: 'QA' };
  const reads = [];
  f.db.from = table => {
    reads.push(table);
    return {
      select() { return this; }, eq() { return this; },
      order() { return {data: table === 'symptom_sessions' ? [f.row] : []}; },
    };
  };
  const history = f.records.listHealthSessions('owner');
  const letters = await f.records.listDoctorLetters('owner', history);
  assert.deepEqual(reads, ['symptom_sessions', 'doctor_letters']);
  assert.deepEqual(letters, [{documentId:'QA',sessionId:'case',savedAt:f.row.created_at}]);
});
