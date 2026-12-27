import {test} from 'node:test';
import assert from 'node:assert/strict';
import app from './worker/index.js';
test('selected distance range controls Google radius and filters results',async()=>{
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async(url,opts)=>{
      assert.equal(JSON.parse(opts.body).locationRestriction.circle.radius,75);
      return new Response(JSON.stringify({places:[10,40,90].map(m=>({displayName:{text:String(m)},location:{latitude:m/6371008.8*180/Math.PI,longitude:0}}))}));
    };
    const res=await app.fetch(new Request('http://localhost:3000/api/review',{method:'POST',body:JSON.stringify({lat:0,lng:0,minDistance:20,maxDistance:75})}),{GOOGLE_MAPS_KEY:'TEST_ONLY_NOT_REAL'});
    assert.equal(res.status,200);
    assert.deepEqual((await res.json()).places.map(p=>p.distance),[40]);
  } finally {globalThis.fetch=original;}
});
test('invalid distance ranges are rejected',async()=>{
  for(const [minDistance,maxDistance] of [[4,100],[5,101],[80,20],[5.5,100],['5',100]]){
    const res=await app.fetch(new Request('http://localhost:3000/api/review',{method:'POST',body:JSON.stringify({lat:0,lng:0,minDistance,maxDistance})}),{GOOGLE_MAPS_KEY:'TEST_ONLY_NOT_REAL'});
    assert.equal(res.status,400);
  }
});
test('default range includes places up to 100 meters',async()=>{
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async(url,opts)=>{
      assert.equal(JSON.parse(opts.body).locationRestriction.circle.radius,100);
      return new Response(JSON.stringify({places:[2,80,110].map(m=>({location:{latitude:m/6371008.8*180/Math.PI,longitude:0}}))}));
    };
    const res=await app.fetch(new Request('http://localhost:3000/api/review',{method:'POST',body:JSON.stringify({lat:0,lng:0})}),{GOOGLE_MAPS_KEY:'TEST_ONLY_NOT_REAL'});
    assert.deepEqual((await res.json()).places.map(p=>p.distance),[80]);
  } finally {globalThis.fetch=original;}
});
test('home page and validation',async()=>{const page=await app.fetch(new Request('http://localhost:3000/'),{});assert.equal(page.status,200);assert.match(await page.text(),/Screen location review/);const res=await app.fetch(new Request('http://localhost:3000/api/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:'',lat:23.75,lng:90.39})}),{});assert.equal(res.status,400);assert.match(await res.text(),/GOOGLE_MAPS_KEY/);});
test('server environment key and mocked Google response',async()=>{const original=globalThis.fetch;try{globalThis.fetch=async(url,opts)=>{assert.equal(opts.headers['X-Goog-Api-Key'],'TEST_ONLY_NOT_REAL');return new Response(JSON.stringify({places:[]}));};const res=await app.fetch(new Request('http://localhost:3000/api/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:'',lat:23.75,lng:90.39})}),{GOOGLE_MAPS_KEY:'TEST_ONLY_NOT_REAL'});assert.equal(res.status,200);assert.deepEqual(await res.json(),{places:[]});}finally{globalThis.fetch=original;}});
