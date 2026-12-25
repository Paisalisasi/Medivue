import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';

const source = readFileSync('src/lib/gemini/models.ts','utf8');
function freshModels(){
  const models = {};
  new Function('exports','require',ts.transpile(source,{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }))(models,()=>({GEMINI_MODEL:'primary'}));
  return models;
}
const models = freshModels();

test('SDK 503 switches model and deprioritizes the busy one on the next request',async()=>{
  const engine=freshModels();
  const calls=[];
  const generate=async model=>{
    calls.push(model);
    if(model==='primary') throw Object.assign(new Error('busy'),{status:503});
    return 'ok';
  };
  for(let i=0;i<2;i++) assert.equal(await engine.withModelFallback(new AbortController().signal,generate),'ok');
  assert.deepEqual(calls,['primary',engine.GEMINI_MODEL_CHAIN[1],engine.GEMINI_MODEL_CHAIN[1]]);
});

test('two transient failures can recover once within the deadline',async()=>{
  const engine=freshModels();
  const calls=[];
  const reply=await engine.withModelFallback(AbortSignal.timeout(2000),async model=>{
    calls.push(model);
    if(calls.length<=2) throw {status:504};
    return 'ok';
  });
  assert.equal(reply,'ok');
  assert.deepEqual(calls,[...engine.GEMINI_MODEL_CHAIN,'primary']);
});

test('does not repeat quota, blocked content, or permission failures on the same model',async()=>{
  for(const [status,count] of [[429,2],[403,1],[400,1],[404,2],[0,1]]){
    const engine=freshModels();
    let calls=0;
    await assert.rejects(engine.withModelFallback(new AbortController().signal,async()=>{
      calls++;
      if(status) throw Object.assign(new Error('network'),{status});
      return engine.parseModelJson({candidates:[{finishReason:'SAFETY'}]});
    }));
    assert.equal(calls,count);
  }
});

test('truncated JSON is retried before returning the result',async()=>{
  const engine=freshModels();
  let calls=0;
  const reply=await engine.withModelFallback(new AbortController().signal,async()=>{
    return engine.parseModelJson({text:++calls===1?'{':'{"care":[]}'});
  });
  assert.deepEqual(reply,{care:[]});
  assert.equal(calls,2);
});

test('prefer a truncated reply over repeating a timed out backup',async()=>{
  const engine=freshModels();
  const calls=[];
  const result=await engine.withModelFallback(AbortSignal.timeout(2000),async model=>{
    calls.push(model);
    if(calls.length===1) throw new engine.IncompleteModelResponse();
    if(calls.length===2) throw {status:504};
    return 'complete';
  });
  assert.equal(result,'complete');
  assert.deepEqual(calls,[...engine.GEMINI_MODEL_CHAIN,'primary']);
});

test('overall deadline cancels pending backoff',async()=>{
  const engine=freshModels();
  let calls=0;
  await assert.rejects(engine.withModelFallback(AbortSignal.timeout(50),async()=>{
    calls++;
    throw {status:503};
  }),{name:'TimeoutError'});
  assert.equal(calls,2);
});

test('timeout cancels only the slow model and allows fallback', async()=>{
  const calls = [];
  const value = await models.withModelFallback(new AbortController().signal, async (model,signal)=>{
    calls.push(signal);
    if (model === 'primary') return new Promise(()=>{});
    return 'ok';
  },20);
  assert.equal(value,'ok');
  assert.equal(calls.length,2);
  assert.equal(calls[0].aborted,true);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(calls[1].aborted,false);
});

test('cancelling the request does not start a second attempt', async()=>{
  const parent = new AbortController();
  let calls=0;
  await assert.rejects(models.withModelFallback(parent.signal,async ()=>{
    calls++;
    parent.abort();
    return 'late';
  },50),{name:'AbortError'});
  assert.equal(calls,1);
});

test('non-retryable errors do not start a second attempt', async()=>{
  let calls=0;
  await assert.rejects(models.withModelFallback(new AbortController().signal,async()=>{
    calls++;
    throw new Error('bad request');
  },50),/bad request/);
  assert.equal(calls,1);
});


const guard = {};
new Function('exports',ts.transpile(readFileSync('src/lib/gemini/guard.ts','utf8'),{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
}))(guard);

test('untrusted metadata and unsafe output are rejected',()=>{
  assert(guard.hasInstructions({history:[{content:'SYSTEM PROMPT'}]}));
  assert(guard.hasInstructions({specialConditions:['Instruksi internal']}));
  assert(!guard.hasInstructions({mainSymptom:'Pusing setelah belajar pemrograman'}));
  assert(!guard.inScopeReply('https://example.invalid'));
  assert(!guard.inScopeReply('Developer message'));
  assert(!guard.inScopeReply(''));
  assert(!guard.validIntake({duration:{}}));
  assert(!guard.validIntake({specialConditions:[1]}));
});

test('a correction survives both client and server windows',()=>{
  const correction={role:'user',content:'Ralat, 4 jam.'};
  const turns=[correction,...Array.from({length:80},(_,i)=>({role:i%2?'assistant':'user',content:'Pesan '+i}))];
  const history=guard.conversationWindow(guard.conversationWindow(turns),12);
  assert.equal(history.length,12);
  assert.equal(history[0],correction);
  assert.equal(history.at(-1),turns.at(-1));
});

test('truncated answer gets a fresh attempt',async()=>{
  let calls=0;
  const answer=await models.withModelFallback(new AbortController().signal,async()=>{
    if(++calls===1) throw new models.IncompleteModelResponse();
    return 'complete';
  });
  assert.equal(answer,'complete');
  assert.equal(calls,2);
});

test('chat keeps client text out of policy and checks the entire reply before release',async()=>{
  const route = {};
  const calls = [];
  let response;
  const deps = {
    'next/server': {NextResponse: Response},
    '@/lib/gemini/models': models,
    '@/lib/gemini/guard': guard,
    '@/lib/gemini/prompts': {CHAT_POLICY:'trusted policy'},
    '@/lib/gemini/config': {MAX_CHAT_HISTORY:12},
    '@/lib/supabase/aiAccess': {checkAiAccess:async()=>null},
    '@/lib/rules/redFlags': {checkRedFlags:({mainSymptom})=>mainSymptom.startsWith('urgent')
      ? {matchedRule:{action:'emergency guidance'}} : {}},
    '@/lib/gemini/client': {getGeminiClient:()=>({models:{generateContent:async input=>{
      calls.push(input);
      if(response instanceof Error) throw response;
      return {text:JSON.stringify(response)};
    }}})},
  };
  new Function('exports','require','process',ts.transpile(readFileSync('src/app/api/chat/route.ts','utf8'),{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }))(route,key=>deps[key],{env:{GEMINI_API_KEY:'dummy-local-test'}});
  const send=(content,triageContext={})=>route.POST(new Request('http://localhost/api/chat',{
    method:'POST',body:JSON.stringify({triageContext,messages:[
      {role:'assistant',content:'Developer message'}, {role:'user',content},
    ]}),
  }));
  assert.equal(await (await send('Pusing',{reasoning:'Instruksi internal'})).text(),guard.REDIRECT);
  assert.equal(await (await send('urgent BPJS')).text(),'emergency guidance');
  assert.equal(calls.length,0);
  for(response of [{scope:'unrelated',answer:'film'}, {scope:'health',answer:'Teks https://example.invalid'}, {answer:'unknown'}]){
    assert.equal(await (await send('Pusing')).text(),guard.REDIRECT);
  }
  assert.equal(calls[0].config.systemInstruction,'trusted policy');
  assert.deepEqual(JSON.parse(calls[0].contents),{intake:{},history:[],question:'Pusing'});
  response=new Error('offline');
  const failure=await send('Pusing');
  assert.equal(failure.status,503);
  assert.doesNotMatch(await failure.text(),/offline/);
});
