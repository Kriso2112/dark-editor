import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { AIQuoteGuard } from "../src/index.js";

const env = {};
function makeQuoteGuard(){
  const values=new Map();
  const storage={
    async put(key,value){values.set(key,value);},
    async get(key){return values.get(key);},
    async delete(key){values.delete(key);},
    async list({prefix}){return new Map([...values].filter(([key])=>key.startsWith(prefix)));},
    async transaction(callback){return callback({get:async key=>values.get(key),delete:async key=>values.delete(key)});}
  };
  const instance=new AIQuoteGuard({storage});
  return {idFromName:()=> "test-quote-guard",get:()=>({fetch:(url,init)=>instance.fetch(new Request(url,init))})};
}

const brief = { topic: "Tajemnice piramid", category: "wiedza", duration: 60, format: "16:9", tone: "mroczny", mode: "auto" };

test("health endpoint reports safe mock mode by default", async () => {
  const response = await worker.fetch(new Request("https://worker.test/api/health"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.mode, "mock");
  assert.equal(body.paidProviderEnabled, false);
});

test("generate endpoint returns a structured mock project", async () => {
  const response = await worker.fetch(new Request("https://worker.test/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(brief) }), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.mode, "mock");
  assert.equal(body.project.title, brief.topic);
  assert.ok(body.project.scenes.length > 0);
  assert.match(body.project.script, /Tajemnice piramid/i);
});

test("rejects malformed or unsupported briefs", async () => {
  const response = await worker.fetch(new Request("https://worker.test/api/generate", { method: "POST", body: JSON.stringify({ ...brief, duration: 999 }) }), env);
  assert.equal(response.status, 400);
});

test("paid mode requires an authenticated, explicit per-job cost confirmation", async () => {
  const paidEnv = { OPENAI_API_KEY: "test-key", OPENAI_MODEL: "test-model", ENABLE_PAID_AI: "true", DARK_AI_ACCESS_TOKEN: "test-token", ALLOWED_ORIGIN: "https://example.test" };
  const noAuth = await worker.fetch(new Request("https://worker.test/api/generate", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.test" }, body: JSON.stringify(brief) }), paidEnv);
  assert.equal(noAuth.status, 401);
  const noConsent = await worker.fetch(new Request("https://worker.test/api/generate", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.test", Authorization: "Bearer test-token" }, body: JSON.stringify(brief) }), paidEnv);
  assert.equal(noConsent.status, 402);
});

test("rejects unapproved browser origins when paid credentials are configured", async () => {
  const paidEnv = { OPENAI_API_KEY: "test-key", OPENAI_MODEL: "test-model", ENABLE_PAID_AI: "true", DARK_AI_ACCESS_TOKEN: "test-token", ALLOWED_ORIGIN: "https://example.test" };
  const response = await worker.fetch(new Request("https://worker.test/api/health", { headers: { Origin: "https://attacker.test" } }), paidEnv);
  assert.equal(response.status, 403);
});


test("quotes and consumes a one-time cost approval before proxying an AI image", async () => {
  const providerEnv = { DARK_AI_ACCESS_TOKEN:"test-token", AI_QUOTE_GUARD:makeQuoteGuard(), AI_IMAGE_URL:"https://provider.test/image", AI_IMAGE_API_KEY:"provider-secret", AI_IMAGE_PRICE_PLN:"0.25", ALLOWED_ORIGIN:"https://example.test" };
  const payload = { prompt:"A cinematic old castle at night", scene:{title:"Castle",narration:"A castle",seconds:5}, project:{title:"Test",format:"16:9",tone:"mroczny"} };
  const denied = await worker.fetch(new Request("https://worker.test/api/ai/quote",{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test"},body:JSON.stringify({endpoint:"/api/ai/image",payload})}),providerEnv);
  assert.equal(denied.status,401);
  const quoteResponse = await worker.fetch(new Request("https://worker.test/api/ai/quote",{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test",Authorization:"Bearer test-token"},body:JSON.stringify({endpoint:"/api/ai/image",payload})}),providerEnv);
  assert.equal(quoteResponse.status,200);
  const quote = await quoteResponse.json();
  assert.equal(quote.amount,0.25);
  assert.equal(quote.currency,"PLN");
  assert.ok(quote.consentToken);
  let providerCalls=0,previousFetch=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{providerCalls++;assert.equal(url,"https://provider.test/image");assert.equal(options.headers.Authorization,"Bearer provider-secret");return new Response(new Uint8Array([137,80,78,71,13,10,26,10]),{status:200,headers:{"Content-Type":"image/png"}});};
  try {
    const generationPayload={...payload,costQuoteId:quote.quoteId};
    const request=new Request("https://worker.test/api/ai/image",{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test",Authorization:"Bearer test-token","X-AI-Cost-Consent":quote.consentToken},body:JSON.stringify(generationPayload)});
    const generated=await worker.fetch(request,providerEnv);
    assert.equal(generated.status,200);
    assert.equal(generated.headers.get("Content-Type"),"image/png");
    assert.equal(providerCalls,1);
    const replay=await worker.fetch(new Request("https://worker.test/api/ai/image",{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test",Authorization:"Bearer test-token","X-AI-Cost-Consent":quote.consentToken},body:JSON.stringify(generationPayload)}),providerEnv);
    assert.equal(replay.status,402);
    assert.equal(providerCalls,1);
  } finally { globalThis.fetch=previousFetch; }
});

test("blocks AI generation if no one-time quote exists", async () => {
  const providerEnv={DARK_AI_ACCESS_TOKEN:"test-token",AI_QUOTE_GUARD:makeQuoteGuard(),AI_IMAGE_URL:"https://provider.test/image",AI_IMAGE_API_KEY:"secret",AI_IMAGE_PRICE_PLN:"0.1"};
  const response=await worker.fetch(new Request("https://worker.test/api/ai/image",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer test-token","X-AI-Cost-Consent":"missing"},body:JSON.stringify({prompt:"Castle",scene:{seconds:4},project:{format:"16:9"}})}),providerEnv);
  assert.equal(response.status,402);
});


test("requires an exact origin when any media provider credentials are configured", async () => {
  const response=await worker.fetch(new Request("https://worker.test/api/health",{headers:{Origin:"https://random.example"}}),{AI_IMAGE_API_KEY:"provider-secret"});
  assert.equal(response.status,403);
});

test("rejects a provider price change after a quote was issued", async () => {
  const env={DARK_AI_ACCESS_TOKEN:"test-token",AI_QUOTE_GUARD:makeQuoteGuard(),AI_IMAGE_URL:"https://provider.test/image",AI_IMAGE_API_KEY:"provider-secret",AI_IMAGE_PRICE_PLN:"0.25",ALLOWED_ORIGIN:"https://example.test"};
  const payload={prompt:"A night castle",scene:{title:"Castle",narration:"A castle",seconds:5},project:{title:"Test",format:"16:9",tone:"mroczny"}};
  const quoteResponse=await worker.fetch(new Request("https://worker.test/api/ai/quote",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer test-token"},body:JSON.stringify({endpoint:"/api/ai/image",payload})}),env);
  const quote=await quoteResponse.json();env.AI_IMAGE_PRICE_PLN="0.50";
  const previousFetch=globalThis.fetch;let called=false;globalThis.fetch=async()=>{called=true;return new Response(new Uint8Array([1]),{headers:{"Content-Type":"image/png"}});};
  try{
    const response=await worker.fetch(new Request("https://worker.test/api/ai/image",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer test-token","X-AI-Cost-Consent":quote.consentToken},body:JSON.stringify({...payload,costQuoteId:quote.quoteId})}),env);
    assert.equal(response.status,402);assert.equal(called,false);
  }finally{globalThis.fetch=previousFetch;}
});
