const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const CATEGORIES = new Set(["wiedza", "dokument", "historia", "reklama", "bajka"]);
const DURATIONS = new Set([30, 60, 180, 300, 600]);
const FORMATS = new Set(["16:9", "9:16", "1:1"]);
const TONE_OPTIONS = new Set(["mroczny", "dynamiczny", "spokojny", "cieply"]);
const TEMPLATES = {
  wiedza: [["Mocne otwarcie", "Postaw pytanie, które zaciekawi widza."], ["Kontekst", "Wyjaśnij tło i znaczenie tematu."], ["Najważniejsze tropy", "Przedstaw fakty i wyraźnie oznacz hipotezy."], ["Co wiemy naprawdę?", "Oddziel potwierdzone informacje od spekulacji."], ["Finał", "Podsumuj i zostaw widza z pytaniem."]],
  dokument: [["Wprowadzenie", "Przedstaw bohatera lub zjawisko."], ["Tło wydarzeń", "Wyjaśnij miejsce, czas i okoliczności."], ["Świadectwa i fakty", "Pokaż dowody i dostępne relacje."], ["Punkt zwrotny", "Zmień perspektywę opowieści."], ["Podsumowanie", "Zbierz wnioski i otwarte pytania."]],
  historia: [["Zagadkowy ślad", "Zacznij od tajemniczego artefaktu lub wydarzenia."], ["Świat epoki", "Przenieś widza w realia historyczne."], ["Dostępne wyjaśnienia", "Przedstaw interpretacje i ich źródła."], ["Ukryty kontekst", "Dodaj szczegół zmieniający perspektywę."], ["Dziedzictwo tajemnicy", "Zakończ refleksją o historii."]],
  reklama: [["Problem klienta", "Pokaż potrzebę odbiorcy."], ["Rozwiązanie", "Przedstaw produkt lub usługę."], ["Korzyści", "Pokaż konkretne zastosowania."], ["Dowód jakości", "Dodaj demonstrację lub przykład."], ["Wezwanie do działania", "Wskaż następny krok."]],
  bajka: [["Początek przygody", "Poznaj bohatera i jego świat."], ["Wezwanie", "Pojawia się problem do rozwiązania."], ["Próby", "Bohater pokonuje przeszkody."], ["Wielkie rozwiązanie", "Odwaga lub przyjaźń pomaga rozwiązać problem."], ["Dobre zakończenie", "Zakończ ciepłą puentą."]]
};
const TONES = { mroczny: "Nie wszystko jest takie, jakim się wydaje. Im głębiej zaglądamy, tym więcej pojawia się pytań.", dynamiczny: "Przygotuj się na szybkie tempo, mocne fakty i zaskakujące zwroty.", spokojny: "Przyjrzyjmy się temu krok po kroku, bez pośpiechu i z dbałością o szczegóły.", cieply: "To opowieść, którą warto poznać. Usiądź wygodnie i ruszajmy razem w tę podróż." };
const VISUALS = ["Ciemne ujęcie otwierające, zbliżenie na detal i mocny tytuł.", "Mapa, archiwalne fotografie lub animowana oś czasu.", "Detale, grafiki objaśniające i krótkie plansze z faktami.", "Porównanie źródeł lub dwóch ujęć na ekranie.", "Powolne oddalenie kamery i pytanie końcowe."];
function json(data, status = 200, headers = {}) { return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } }); }
function cors(origin, env) {
  if (!origin) return {};
  const allowed = env.ALLOWED_ORIGIN;
  if (allowed && origin !== allowed) return null;
  if (!allowed && (env.DARK_AI_ACCESS_TOKEN || env.OPENAI_API_KEY || env.AI_TTS_API_KEY || env.AI_IMAGE_API_KEY || env.AI_VIDEO_API_KEY)) return null;
  return { "Access-Control-Allow-Origin": allowed || "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, X-AI-Cost-Consent", "Vary": "Origin" };
}
function validate(input) {
  if (!input || typeof input !== "object" || typeof input.topic !== "string" || input.topic.trim().length < 4 || input.topic.length > 240) return "Temat musi mieć od 4 do 240 znaków.";
  if (!CATEGORIES.has(input.category)) return "Nieobsługiwany rodzaj filmu.";
  if (!DURATIONS.has(Number(input.duration))) return "Nieobsługiwana długość filmu.";
  if (!FORMATS.has(input.format)) return "Nieobsługiwany format obrazu.";
  if (!TONE_OPTIONS.has(input.tone)) return "Nieobsługiwany klimat.";
  if (!["auto", "manual"].includes(input.mode)) return "Nieobsługiwany tryb pracy.";
  return null;
}
function makeMockProject(input) {
  const duration = Number(input.duration), plan = TEMPLATES[input.category], count = duration <= 60 ? 4 : duration <= 180 ? 5 : duration <= 300 ? 6 : 8;
  const scenes = Array.from({ length: count }, (_, i) => {
    const item = plan[i % plan.length];
    return { id: "scene-" + (i + 1), title: i === 0 ? "Otwarcie: " + item[0] : item[0], narration: (i === 0 ? "Wyobraź sobie, że " + input.topic + ". " + TONES[input.tone] : item[1] + " Temat tej sceny: " + input.topic), visual: VISUALS[i % VISUALS.length], seconds: Math.max(5, Math.round(duration / count)), approved: false };
  });
  return { version: 1, title: input.topic.trim(), category: input.category, duration, format: input.format, tone: input.tone, mode: input.mode, createdAt: new Date().toISOString(), script: scenes.map((s, i) => (i + 1) + ". " + s.title + "\n" + s.narration).join("\n\n"), scenes, provider: "mock", disclaimer: "To szkic demonstracyjny, nie scenariusz wygenerowany przez model AI." };
}
async function generateWithOpenAI(input, env) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Jesteś polskim scenarzystą i producentem filmów. Zwróć wyłącznie poprawny JSON: {title,script,scenes:[{title,narration,visual,seconds}]}. Sceny muszą być rzeczowe, narracja po polsku, odróżniaj fakty od hipotez, nie wymyślaj źródeł. Dopasuj 4-8 scen do czasu filmu." },
        { role: "user", content: JSON.stringify({ topic: input.topic, category: input.category, durationSeconds: input.duration, format: input.format, tone: input.tone }) }
      ]
    }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new Error("Dostawca AI zwrócił błąd HTTP " + response.status + ".");
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Dostawca AI zwrócił pustą odpowiedź.");
  const data = JSON.parse(content);
  if (typeof data.script !== "string" || !Array.isArray(data.scenes) || data.scenes.length < 1 || data.scenes.length > 12) throw new Error("Dostawca AI zwrócił nieprawidłowy format scenariusza.");
  const scenes = data.scenes.map((scene, i) => ({
    id: "scene-" + (i + 1), title: String(scene.title || "Scena " + (i + 1)).slice(0, 160),
    narration: String(scene.narration || "").slice(0, 5000), visual: String(scene.visual || "").slice(0, 1000),
    seconds: Math.max(1, Math.min(600, Number(scene.seconds) || 5)), approved: false
  }));
  return { ...makeMockProject(input), title: String(data.title || input.topic).slice(0, 240), script: data.script.slice(0, 30000), scenes, provider: "openai", disclaimer: "Scenariusz wygenerowany przez skonfigurowanego dostawcę AI. Sprawdź fakty przed publikacją." };
}

const AI_ROUTES = {
  "/api/ai/tts": { url: "AI_TTS_URL", key: "AI_TTS_API_KEY", price: "AI_TTS_PRICE_PER_1000_CHARS_PLN", kind: "audio", mime: ["audio/mpeg","audio/wav","audio/ogg"] },
  "/api/ai/image": { url: "AI_IMAGE_URL", key: "AI_IMAGE_API_KEY", price: "AI_IMAGE_PRICE_PLN", kind: "image", mime: ["image/png","image/jpeg","image/webp"] },
  "/api/ai/video": { url: "AI_VIDEO_URL", key: "AI_VIDEO_API_KEY", price: "AI_VIDEO_PRICE_PER_SECOND_PLN", kind: "video", mime: ["video/mp4","video/webm"] }
};
function constantTimeEqual(a,b){const x=new TextEncoder().encode(String(a||"")),y=new TextEncoder().encode(String(b||""));if(x.length!==y.length)return false;let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;}
function authorized(request,env){return !!env.DARK_AI_ACCESS_TOKEN&&constantTimeEqual(request.headers.get("Authorization"),"Bearer "+env.DARK_AI_ACCESS_TOKEN);}
function stablePayload(value){return JSON.stringify(value);}
async function digest(value){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(stablePayload(value)));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function routeCost(endpoint,payload,env){
  const cfg=AI_ROUTES[endpoint];if(!cfg||!env[cfg.url]||!env[cfg.key])throw new Error("Ten dostawca AI nie jest skonfigurowany po stronie serwera.");
  const providerUrl=new URL(env[cfg.url]);if(providerUrl.protocol!=="https:")throw new Error("Adres dostawcy AI musi używać HTTPS."); if(env[cfg.price]===undefined||String(env[cfg.price]).trim()==="")throw new Error("Brak prawidłowej stawki kosztowej dla tej usługi.");const unit=Number(env[cfg.price]);if(!Number.isFinite(unit)||unit<0)throw new Error("Brak prawidłowej stawki kosztowej dla tej usługi.");const roundUp=value=>Math.ceil(value*100)/100;
  if(endpoint==="/api/ai/tts"){if(typeof payload?.text!=="string"||!payload.text.trim()||payload.text.length>10000)throw new Error("Tekst lektora musi mieć od 1 do 10 000 znaków.");return roundUp(payload.text.length/1000*unit);}
  if(endpoint==="/api/ai/image"){if(typeof payload?.prompt!=="string"||!payload.prompt.trim()||payload.prompt.length>4000)throw new Error("Opis obrazu musi mieć od 1 do 4 000 znaków.");return roundUp(unit);}
  if(endpoint==="/api/ai/video"){const requested=Number(payload?.scene?.seconds)||5;if(requested<1||requested>30)throw new Error("Pojedynczy klip AI może mieć od 1 do 30 sekund. Podziel scenę na krótsze ujęcia.");const seconds=requested;if(typeof payload?.prompt!=="string"||!payload.prompt.trim()||payload.prompt.length>4000)throw new Error("Opis filmu musi mieć od 1 do 4 000 znaków.");return roundUp(seconds*unit);}
  throw new Error("Nieobsługiwana usługa AI.");
}
async function quoteGuard(env,action,body){
  if(!env.AI_QUOTE_GUARD)throw new Error("Brak Durable Object AI_QUOTE_GUARD do bezpiecznej obsługi jednorazowych zgód.");
  const id=env.AI_QUOTE_GUARD.idFromName("dark-video-global-quotes"),stub=env.AI_QUOTE_GUARD.get(id);
  const response=await stub.fetch("https://quote-guard/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw new Error(result.error||"Nie udało się obsłużyć zgody kosztowej.");return result;
}
async function makeQuote(endpoint,payload,env){
  const amount=routeCost(endpoint,payload,env),token=crypto.randomUUID()+crypto.randomUUID(),quoteId=crypto.randomUUID();
  const record={endpoint,hash:await digest(payload),amount,currency:"PLN",quoteId};
  await quoteGuard(env,"issue",{token,record,ttlSeconds:300});
  const description=endpoint==="/api/ai/tts"?"Polski lektor · "+payload.text.length+" znaków":endpoint==="/api/ai/image"?"Generowanie obrazu AI":"Generowanie filmu AI · "+Math.max(1,Math.min(30,Number(payload?.scene?.seconds)||5))+" s";
  return {amount,currency:"PLN",description,quoteId,consentToken:token};
}
async function consumeQuote(request,endpoint,payload,env){
  const token=request.headers.get("X-AI-Cost-Consent"),clean=Object.fromEntries(Object.entries(payload).filter(([k])=>k!=="costQuoteId"));
  if(!token||!payload.costQuoteId)throw new Error("Brak ważnej jednorazowej zgody kosztowej.");
  const {record:quote}=await quoteGuard(env,"consume",{token});
  if(quote.endpoint!==endpoint||quote.quoteId!==payload.costQuoteId||quote.hash!==await digest(clean))throw new Error("Zgoda kosztowa nie dotyczy tego żądania.");
  const currentAmount=routeCost(endpoint,clean,env);if(currentAmount!==quote.amount)throw new Error("Cena usługi zmieniła się od czasu wyceny. Pobierz nową wycenę i potwierdź ją ponownie.");
  return quote;
}
async function runAssetProvider(endpoint,payload,env,quote){
  const cfg=AI_ROUTES[endpoint],response=await fetch(env[cfg.url],{method:"POST",headers:{"Authorization":"Bearer "+env[cfg.key],"Content-Type":"application/json","Accept":cfg.mime.join(", ")},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw new Error("Dostawca AI zwrócił HTTP "+response.status+".");
  const type=(response.headers.get("Content-Type")||"").split(";")[0].toLowerCase();
  if(!cfg.mime.includes(type))throw new Error("Dostawca AI zwrócił nieobsługiwany typ pliku: "+(type||"brak")+".");
  const bytes=await response.arrayBuffer(),limit=cfg.kind==="video"?200*1024*1024:25*1024*1024;
  if(!bytes.byteLength||bytes.byteLength>limit)throw new Error("Plik od dostawcy AI jest pusty lub przekracza limit rozmiaru.");
  return new Response(bytes,{status:200,headers:{"Content-Type":type,"Content-Length":String(bytes.byteLength),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-DARK-AI-Quote-Id":quote.quoteId}});
}

export class AIQuoteGuard {
  constructor(ctx){this.ctx=ctx;}
  async fetch(request){
    if(request.method!=="POST")return json({error:"Metoda niedozwolona."},405);
    let body;try{body=await request.json();}catch{return json({error:"Nieprawidłowy JSON."},400);}
    const pathname=new URL(request.url).pathname;
    if(pathname==="/issue"){
      if(typeof body.token!=="string"||!body.record||!Number.isInteger(body.ttlSeconds)||body.ttlSeconds<1||body.ttlSeconds>300)return json({error:"Nieprawidłowe dane wyceny."},400);
      const now=Date.now(),existing=await this.ctx.storage.list({prefix:"quote:"});
      for(const [key,value] of existing)if(value.expiresAt<=now)await this.ctx.storage.delete(key);
      await this.ctx.storage.put("quote:"+body.token,{record:body.record,expiresAt:now+body.ttlSeconds*1000});return json({ok:true});
    }
    if(pathname==="/consume"){
      if(typeof body.token!=="string")return json({error:"Brak tokenu zgody."},400);
      let result=null;
      await this.ctx.storage.transaction(async txn=>{const entry=await txn.get("quote:"+body.token);if(entry){await txn.delete("quote:"+body.token);if(entry.expiresAt>Date.now())result=entry.record;}});
      return result?json({record:result}):json({error:"Zgoda kosztowa wygasła lub została już wykorzystana."},404);
    }
    return json({error:"Nie znaleziono endpointu."},404);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get("Origin"), corsHeaders = cors(origin, env);
    if (corsHeaders === null) return json({ error: "Origin nie jest dozwolony. Ustaw ALLOWED_ORIGIN w konfiguracji Worker." }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...corsHeaders, "Access-Control-Max-Age": "86400" } });
    if (url.pathname === "/api/health" && request.method === "GET") return json({ ok: true, service: "DARK AI", mode: env.OPENAI_API_KEY && env.OPENAI_MODEL && env.ENABLE_PAID_AI === "true" ? "provider-ready" : "mock", paidProviderConfigured: !!(env.OPENAI_API_KEY && env.OPENAI_MODEL), paidProviderEnabled: env.ENABLE_PAID_AI === "true", assetProviders: Object.fromEntries(Object.entries(AI_ROUTES).map(([route,cfg])=>[route,!!(env[cfg.url]&&env[cfg.key]&&env[cfg.price]!==undefined)])), quoteStoreConfigured: !!env.AI_QUOTE_GUARD }, 200, corsHeaders);
    if (url.pathname === "/api/ai/quote" && request.method === "POST") {
      if(!authorized(request,env))return json({error:"Brak autoryzacji DARK AI."},401,corsHeaders);
      if(Number(request.headers.get("Content-Length")||0)>128000)return json({error:"Żądanie AI przekracza limit 128 KB."},413,corsHeaders);
      let body;try{body=await request.json();}catch{return json({error:"Nieprawidłowy JSON wyceny."},400,corsHeaders);}
      try{if(!AI_ROUTES[body?.endpoint])throw new Error("Nieobsługiwana usługa AI.");return json(await makeQuote(body.endpoint,body.payload||{},env),200,corsHeaders);}catch(error){return json({error:error.message||"Nie udało się wycenić zadania."},503,corsHeaders);}
    }
    if (AI_ROUTES[url.pathname] && request.method === "POST") {
      if(!authorized(request,env))return json({error:"Brak autoryzacji DARK AI."},401,corsHeaders);
      if(Number(request.headers.get("Content-Length")||0)>128000)return json({error:"Żądanie AI przekracza limit 128 KB."},413,corsHeaders);
      let payload;try{payload=await request.json();}catch{return json({error:"Nieprawidłowy JSON zadania AI."},400,corsHeaders);}
      let quote;try{quote=await consumeQuote(request,url.pathname,payload,env);}catch(error){return json({error:error.message||"Nieprawidłowa zgoda kosztowa."},402,corsHeaders);}
      try{return await runAssetProvider(url.pathname,payload,env,quote);}catch(error){return json({error:error.message||"Dostawca AI nie wygenerował pliku."},502,corsHeaders);}
    }
    if (url.pathname !== "/api/generate" || request.method !== "POST") return json({ error: "Nie znaleziono endpointu." }, 404, corsHeaders);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 12000) return json({ error: "Żądanie jest zbyt duże." }, 413, corsHeaders);
    let input;
    try { input = await request.json(); } catch { return json({ error: "Nieprawidłowy JSON." }, 400, corsHeaders); }
    const invalid = validate(input);
    if (invalid) return json({ error: invalid }, 400, corsHeaders);
    const providerReady = !!(env.OPENAI_API_KEY && env.OPENAI_MODEL && env.ENABLE_PAID_AI === "true");
    if (!providerReady) return json({ project: makeMockProject(input), mode: "mock", paid: false }, 200, corsHeaders);
    const auth = request.headers.get("Authorization") || "";
    if (!env.DARK_AI_ACCESS_TOKEN || auth !== "Bearer " + env.DARK_AI_ACCESS_TOKEN) return json({ error: "Brak autoryzacji do płatnego dostawcy AI." }, 401, corsHeaders);
    if (input.confirmPaid !== true || input.costAcknowledged !== true) return json({ error: "Płatna generacja wymaga osobnego potwierdzenia kosztów dla tego zadania." }, 402, corsHeaders);
    try {
      const project = await generateWithOpenAI(input, env);
      return json({ project, mode: "provider", paid: true, costNotice: "Koszt zależy od wybranego modelu i użycia tokenów. Sprawdź cennik dostawcy przed uruchomieniem." }, 200, corsHeaders);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Nie udało się wygenerować scenariusza." }, 502, corsHeaders);
    }
  }
};
