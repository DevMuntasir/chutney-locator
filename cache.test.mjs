import {test} from 'node:test';
import assert from 'node:assert/strict';
import app from './worker/index.js';

const env = {GOOGLE_PLACES_CACHE_ENABLED:'true', SUPABASE_URL:'https://db.example', SUPABASE_SECRET_KEY:'sb_secret_test', GOOGLE_MAPS_KEY:'TEST_ONLY_NOT_REAL'};
const lookup = (query = {}, settings = env) => app.fetch(new Request('http://localhost/api/review', {method:'POST', body:JSON.stringify({lat:0,lng:0,minDistance:5,maxDistance:100,...query})}), settings);

test('database results survive requests, cache empty results, and separate ranges', async()=>{
  const original=globalThis.fetch, rows=new Map();let googleCalls=0;
  try {
    globalThis.fetch=async (url,options={})=>{
      if(String(url).startsWith('https://places.googleapis.com/')) {
        googleCalls++;
        return Response.json({places:[]});
      }
      assert.equal(options.headers.apikey,'sb_secret_test');
      if(options.method==='POST') {
        const row=JSON.parse(options.body);rows.set(row.cache_key,row);
        return new Response(null,{status:204});
      }
      const key=new URL(url).searchParams.get('cache_key').slice(3);
      return Response.json(rows.has(key)?[rows.get(key)]:[]);
    };
    let body=await (await lookup()).json();assert.equal(body.cached,false);assert.ok(body.fetchedAt);
    body=await (await lookup({}, {...env,GOOGLE_MAPS_KEY:''})).json();assert.equal(body.cached,true);assert.deepEqual(body.places,[]);
    await lookup({maxDistance:75});
    await lookup({lat:0.001});
    assert.equal(googleCalls,3);
    assert.equal(rows.size,3);
  } finally {globalThis.fetch=original;}
});

test('cache read failure avoids billable Google call and hides upstream errors', async()=>{
  const original=globalThis.fetch;let calls=0;
  try {
    globalThis.fetch=async()=>{calls++;return Response.json({message:'PRIVATE_DATABASE_DETAIL'},{status:403});};
    const res=await lookup();assert.equal(res.status,503);assert.equal(calls,1);
    assert.doesNotMatch(await res.text(),/PRIVATE_DATABASE_DETAIL|sb_secret_test/);
  } finally {globalThis.fetch=original;}
});

test('cache save failure returns lookup with warning',async()=>{
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async(url,options={})=>{
      if(String(url).startsWith('https://places.googleapis.com/'))return Response.json({places:[]});
      if(options.method==='POST')return new Response(null,{status:500});
      return Response.json([]);
    };
    const res=await lookup();assert.equal(res.status,200);
    const body=await res.json();assert.deepEqual(body.places,[]);assert.match(body.cacheWarning,/saving failed/);
  } finally {globalThis.fetch=original;}
});
