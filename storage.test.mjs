import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import app from './worker/index.js';

const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_TEST_ONLY',APP_PASSWORD:'test-password'};
const auth='Basic '+Buffer.from('reviewer:test-password').toString('base64');
const id='12345678-1234-1234-1234-123456789012';
const request=(path,method='GET',body)=>new Request('https://app.example'+path,{method,headers:{authorization:auth,origin:'https://app.example','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});

test('homepage never challenges for a password, including with a stale APP_PASSWORD',async()=>{
  for(const password of ['', 'old-deployment-password']){
    const result=await app.fetch(new Request('https://app.example/'),{...env,APP_PASSWORD:password});
    assert.equal(result.status,200);
    assert.equal(result.headers.get('www-authenticate'),null);
  }
});

test('password-free cloud access still keeps Supabase credentials server-side',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async(url,options)=>{
      assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
      return Response.json([]);
    };
    const response=await app.fetch(new Request('https://app.example/api/workbooks'),env);
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),[]);
  }finally{globalThis.fetch=original;}
});

test('rendered browser script compiles and never includes server credentials',async()=>{
  const result=await app.fetch(request('/'),env);
  assert.equal(result.status,200);
  const html=await result.text();
  assert.ok(!html.includes(env.SUPABASE_SECRET_KEY));
  assert.ok(!html.includes(env.APP_PASSWORD));
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  assert.match(html,/Saved workbooks/);
});

test('upload, reload and row update use server-only Supabase requests',async()=>{
  const original=globalThis.fetch;
  let workbook;
  try{
    globalThis.fetch=async(url,options)=>{
      assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
      assert.equal(options.headers.Authorization,undefined);
      if(options.method==='POST'&&url.endsWith('/review_workbooks')){
        workbook={id,...JSON.parse(options.body)};return Response.json([workbook]);
      }
      if(url.includes('rpc/save_location_review')){
        const patch=JSON.parse(options.body);
        assert.equal(patch.workbook_id,id);
        workbook.records[patch.row_index].status=patch.review_status;
        workbook.records[patch.row_index].notes=patch.field_notes;
        return Response.json(true);
      }
      return Response.json([workbook]);
    };
    let result=await app.fetch(request('/api/workbooks','POST',{name:'locations.xlsx',headers:['Device S/N'],records:[{id:0,values:['screen1'],status:'Pending',notes:''}]}),env);
    assert.equal(result.status,201);
    assert.deepEqual(await result.json(),{id});
    result=await app.fetch(request('/api/workbooks?id='+id,'PATCH',{row:0,status:'Verified',notes:'Survey complete'}),env);
    assert.equal(result.status,200);
    result=await app.fetch(request('/api/workbooks?id='+id),env);
    assert.equal((await result.json()).records[0].notes,'Survey complete');
  }finally{globalThis.fetch=original;}
});

test('reject cross-origin writes, invalid reviews and malformed JSON without calling database',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=()=>{throw Error('Must not reach database');};
    const cross=request('/api/workbooks','POST',{});cross.headers.set('origin','https://evil.example');
    assert.equal((await app.fetch(cross,env)).status,403);
    assert.equal((await app.fetch(request('/api/workbooks?id='+id,'PATCH',{row:-1,status:'Verified',notes:''}),env)).status,400);
    const invalid=request('/api/workbooks','POST');
    const malformed=new Request(invalid,{body:'{'});
    assert.equal((await app.fetch(malformed,env)).status,400);
  }finally{globalThis.fetch=original;}
});

test('database errors are actionable without leaking upstream secrets',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>new Response(env.SUPABASE_SECRET_KEY,{status:403});
    const response=await app.fetch(request('/api/workbooks'),env);
    assert.equal(response.status,502);
    const text=await response.text();assert.match(text,/schema.sql/);assert.ok(!text.includes(env.SUPABASE_SECRET_KEY));
  }finally{globalThis.fetch=original;}
});

test('database diagnostics distinguish missing schema, wrong credentials and permissions',async()=>{
  const original=globalThis.fetch;
  try{
    for(const [status,code,expected] of [[404,'PGRST205',/Workbook table/],[404,'PGRST202',/save function/],[403,'42501',/permission denied/],[401,'',/rejected the credentials/]]){
      globalThis.fetch=async()=>Response.json({code,message:env.SUPABASE_SECRET_KEY},{status});
      const response=await app.fetch(request('/api/workbooks'),env);
      assert.equal(response.status,502);
      const result=await response.json();
      assert.match(result.error,expected);
      assert.ok(!result.error.includes(env.SUPABASE_SECRET_KEY));
    }
  }finally{globalThis.fetch=original;}
});
