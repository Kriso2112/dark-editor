(() => {
"use strict";
const $=id=>document.getElementById(id), KEY="darkVideoDemoProjectV1", LIBRARY_KEY="darkVideoProjectLibraryV1", API_KEY="darkVideoApiBaseV1", RENDER_KEY="darkVideoRenderBaseV1";
let mode="auto", project=null, activeRenderJobId=null, renderToken="", aiAccessToken=""; 
const RENDER_JOB_KEY="darkVideoRenderJobV1"; const mediaUrls=new Map(); const generatedAudioUrls=new Map(); let musicUrl=""; let mediaDbPromise=null;
function openMediaDb(){
  if(!("indexedDB" in window))return Promise.reject(new Error("Ta przeglądarka nie obsługuje lokalnego magazynu plików."));
  if(!mediaDbPromise)mediaDbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open("darkVideoAssetsV1",1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("assets"))db.createObjectStore("assets",{keyPath:"key"});};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>{mediaDbPromise=null;reject(request.error||new Error("Nie można otworzyć magazynu plików."));};
  });
  return mediaDbPromise;
}
function transactionDone(tx){
  return new Promise((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error||new Error("Błąd zapisu pliku."));
    tx.onabort=()=>reject(tx.error||new Error("Zapis pliku został przerwany."));
  });
}
function requestResult(request){
  return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Nie można odczytać pliku."));});
}
async function storeMediaFile(slot,file){
  if(!project?.id)throw new Error("Projekt nie ma identyfikatora.");
  const db=await openMediaDb(),tx=db.transaction("assets","readwrite"),done=transactionDone(tx);
  tx.objectStore("assets").put({key:project.id+":"+slot,projectId:project.id,slot,name:file.name,type:file.type,blob:file});
  await done;
}
async function removeStoredMedia(slot){
  if(!project?.id)return;
  try{const db=await openMediaDb(),tx=db.transaction("assets","readwrite"),done=transactionDone(tx);tx.objectStore("assets").delete(project.id+":"+slot);await done;}catch(e){notice("Nie udało się usunąć kopii pliku z pamięci przeglądarki.",true);}
}

async function removeAllStoredMediaForProject(projectId){
  try{
    const db=await openMediaDb(),tx=db.transaction("assets","readwrite"),done=transactionDone(tx),store=tx.objectStore("assets");
    const records=await requestResult(store.getAll());
    for(const record of records)if(record.projectId===projectId)store.delete(record.key);
    await done;
  }catch(e){notice("Nie udało się usunąć wszystkich plików projektu z pamięci lokalnej.",true);}
}
async function restoreStoredMedia(){
  if(!project?.id||!("indexedDB" in window))return;
  const projectId=project.id;
  try{
    const db=await openMediaDb(),tx=db.transaction("assets","readonly");
    const records=await requestResult(tx.objectStore("assets").getAll());
    if(!project||project.id!==projectId)return;
    let sceneRestored=false;
    for(const record of records){
      if(record.projectId!==projectId||!record.blob)continue;
      if(record.slot==="__music__"){
        if(musicUrl)URL.revokeObjectURL(musicUrl);
        musicUrl=URL.createObjectURL(record.blob);
        $("musicPreview").src=musicUrl;$("musicPreview").hidden=false;
        $("musicFileName").textContent=record.name||project.music.fileName||"Podkład muzyczny";
      }else if(record.slot.startsWith("tts:")){
        const sceneId=record.slot.slice(4);
        if(!project.scenes.some(item=>item.id===sceneId))continue;
        const old=generatedAudioUrls.get(sceneId);if(old)URL.revokeObjectURL(old.url);
        generatedAudioUrls.set(sceneId,{url:URL.createObjectURL(record.blob),blob:record.blob,name:record.name||"lektor.wav"});
        sceneRestored=true;
      }else{
        const scene=project.scenes.find(item=>item.id===record.slot);
        if(!scene)continue;
        const old=mediaUrls.get(scene.id);if(old)URL.revokeObjectURL(old.url);
        mediaUrls.set(scene.id,{url:URL.createObjectURL(record.blob),type:record.type||scene.mediaType||"",blob:record.blob,name:record.name||scene.mediaName||""});
        scene.mediaName=record.name||scene.mediaName;scene.mediaType=record.type||scene.mediaType;sceneRestored=true;
      }
    }
    if(sceneRestored)render();
  }catch(e){notice("Nie udało się przywrócić części plików z pamięci przeglądarki. Wskaż je ponownie.",true);}
}

const templates={
wiedza:[["Mocne otwarcie","Zacznij od pytania, które podważa to, co widz uważa za oczywiste."],["Kontekst","Przedstaw temat i wyjaśnij, dlaczego od lat budzi zainteresowanie."],["Najważniejsze tropy","Pokaż najciekawsze fakty, odkrycia lub hipotezy. Oddziel fakty od spekulacji."],["Co wiemy naprawdę?","Zestaw popularne opowieści z tym, co mówią wiarygodne źródła."],["Finał","Zostaw widza z mocną myślą i pytaniem do dyskusji."]],
dokument:[["Wprowadzenie","Pokaż bohatera lub zjawisko i nakreśl stawkę opowieści."],["Tło wydarzeń","Wyjaśnij miejsce, czas i okoliczności."],["Świadectwa i fakty","Przedstaw dostępne dowody, relacje i kontekst."],["Punkt zwrotny","Ujawnij informację, która zmienia perspektywę."],["Podsumowanie","Zbierz wnioski i wskaż, co pozostaje niewyjaśnione."]],
historia:[["Zagadkowy ślad","Otwórz historię tajemniczym artefaktem, dokumentem lub wydarzeniem."],["Świat tamtej epoki","Przenieś widza w realia historyczne."],["Dostępne wyjaśnienia","Przedstaw główne interpretacje i ich źródła."],["Ukryty kontekst","Pokaż mniej znany szczegół, który pomaga zrozumieć sprawę."],["Dziedzictwo tajemnicy","Zakończ pytaniem o to, czego historia nas uczy."]],
reklama:[["Problem klienta","Pokaż potrzebę lub problem odbiorcy."],["Poznaj rozwiązanie","Przedstaw produkt, usługę lub markę."],["Korzyści","Pokaż konkretne zastosowania i wartość dla klienta."],["Dowód jakości","Dodaj przykład lub demonstrację, jeśli jest dostępna."],["Wezwanie do działania","Powiedz jasno, jaki kolejny krok ma wykonać odbiorca."]],
bajka:[["Początek przygody","Poznaj bohatera i jego niezwykły świat."],["Wezwanie","Pojawia się problem, który trzeba rozwiązać."],["Próby","Bohater spotyka przeszkody i uczy się czegoś ważnego."],["Wielkie rozwiązanie","Odwaga, spryt lub przyjaźń pomagają pokonać trudność."],["Dobre zakończenie","Historia kończy się ciepłą puentą."]]};
const tones={mroczny:"Nie wszystko jest takie, jakim się wydaje. Im głębiej zaglądamy, tym więcej pojawia się pytań.",dynamiczny:"Przygotuj się na szybkie tempo, mocne fakty i zwroty, które trzymają uwagę.",spokojny:"Przyjrzyjmy się temu krok po kroku, bez pośpiechu i z dbałością o szczegóły.",cieply:"To opowieść, którą warto poznać. Usiądź wygodnie i ruszajmy razem w tę podróż."};
const visuals={wiedza:["Ciemne ujęcie otwierające, zbliżenie na detal i mocny tytuł.","Mapa, archiwalne fotografie lub animowana oś czasu.","Detale, grafiki objaśniające i krótkie plansze z faktami.","Porównanie źródeł lub dwóch ujęć na ekranie.","Powolne oddalenie kamery i pytanie końcowe."],dokument:["Szeroki plan miejsca i naturalne dźwięki otoczenia.","Zdjęcia archiwalne oraz mapa lokalizacji.","Zbliżenia na dokumenty, przedmioty i materiały źródłowe.","Ujęcie zmieniające perspektywę opowieści.","Spokojny kadr podsumowujący."],historia:["Rekonstrukcja klimatu epoki i tajemniczy detal.","Mapa historyczna oraz daty na ekranie.","Artefakty, ryciny i dokumenty z epoki.","Kontrast dawnych i współczesnych ujęć.","Symboliczny kadr zamykający."],reklama:["Czytelny kadr pokazujący problem odbiorcy.","Estetyczne ujęcie produktu lub usługi.","Trzy krótkie przebitki pokazujące korzyści.","Demonstracja działania lub autentyczny przykład.","Logo i czytelne wezwanie do działania."],bajka:["Kolorowy plan świata bohatera.","Bohater odkrywa niezwykłe zdarzenie.","Dynamiczna sekwencja przygody.","Kulminacyjna scena pełna emocji.","Ciepły, spokojny finał."]};
function esc(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function wordCount(s){return(s.trim().match(/\S+/g)||[]).length;}
function notice(s,error){$("notice").textContent=s;$("notice").classList.toggle("error",!!error);}
async function create(){
const topic=$("topic").value.trim();if(topic.length<4){notice("Wpisz temat — najlepiej przynajmniej kilka słów.",true);$("topic").focus();return;}
let base="";try{base=getApiBase();}catch(e){notice(e.message,true);return;}
const category=$("category").value,duration=Number($("duration").value),plan=templates[category]||templates.wiedza,count=duration<=60?4:duration<=180?5:duration<=300?6:8;
if(base&&mode!=="manual"){
  try{
    const healthResponse=await fetch(base+"/api/health");if(!healthResponse.ok)throw Error("Serwer DARK AI nie odpowiada poprawnie.");
    const health=await healthResponse.json();
    if(health.mode!=="mock"){notice("Serwer ma skonfigurowany płatny model, ale aplikacja blokuje go do czasu wdrożenia ekranu zgody i kosztów.",true);return;}
    const response=await fetch(base+"/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic,category,duration,format:$("format").value,tone:$("tone").value,mode})});
    const result=await response.json();if(!response.ok||!result.project)throw Error(result.error||"Nie udało się wygenerować planu przez DARK AI API.");
    project=normaliseProject({...result.project,mode});project.serverMode="mock";render();persistProject();notice("Plan otrzymano z DARK AI API w bezpłatnym trybie testowym — to nadal szkic demonstracyjny.");$("workspace").hidden=false;$("workspace").scrollIntoView({behavior:"smooth",block:"start"});return;
  }catch(e){notice("Błąd połączenia z DARK AI API: "+(e.message||"spróbuj ponownie."),true);return;}
}
const scenes=Array.from({length:mode==="manual"?1:count},(_,i)=>{const b=plan[i%plan.length];return{id:"scene-"+(i+1)+"-"+Date.now(),title:i===0?"Otwarcie: "+b[0]:b[0],narration:i===0?"Wyobraź sobie, że "+topic.charAt(0).toLowerCase()+topic.slice(1)+". "+tones[$("tone").value]:b[1]+" Temat tej sceny: "+topic,subtitle:b[0],visual:(visuals[category]||visuals.wiedza)[i%5],seconds:Math.floor(duration/count)+(i<duration%count?1:0),approved:false,mediaName:"",mediaType:""};});
if(mode==="manual"){scenes.splice(0,scenes.length,{id:"manual-"+Date.now(),title:"Scena 1",narration:"",subtitle:"",visual:"",seconds:duration,approved:false,mediaName:"",mediaType:""});}
project={version:2,title:topic,category,duration,format:$("format").value,tone:$("tone").value,mode,voice:{name:"",rate:1,volume:1},music:{volume:0.22,fadeIn:2,fadeOut:3,fileName:""},createdAt:new Date().toISOString(),script:mode==="manual"?"":"Czy zastanawiałeś się kiedyś nad tym: "+topic+"?\n\n"+tones[$("tone").value]+"\n\n"+scenes.map((s,i)=>(i+1)+". "+s.title+"\n"+s.narration).join("\n\n")+"\n\nTo dopiero początek. W kolejnej części przyjrzymy się temu jeszcze dokładniej.",scenes};
render();persistProject();notice("Gotowe! Przygotowano szkic scenariusza i storyboardu. To lokalny szablon demonstracyjny, nie wynik modelu AI.");$("workspace").hidden=false;$("workspace").scrollIntoView({behavior:"smooth",block:"start"});
}
function normaliseProject(data){
  const p={...data,id:String(data.id||"project-"+Date.now()+"-"+Math.random().toString(36).slice(2,8)),version:2,mode:data.mode==="manual"?"manual":"auto"};
  p.voice={name:"",rate:1,volume:1,...(data.voice||{})};
  p.music={volume:0.22,fadeIn:2,fadeOut:3,fileName:"",...(data.music||{})};
  p.scenes=(Array.isArray(data.scenes)?data.scenes:[]).map((s,i)=>({
    id:String(s.id||"scene-"+(i+1)+"-"+Date.now()),title:String(s.title||"Scena "+(i+1)),
    narration:String(s.narration||""),subtitle:String(s.subtitle??s.narration??""),
    visual:String(s.visual||""),seconds:Math.max(1,Math.min(600,Number(s.seconds)||5)),
    approved:!!s.approved,mediaName:String(s.mediaName||""),mediaType:String(s.mediaType||"")
  }));
  return p;
}
function render(){
  if(!project)return;
  project=normaliseProject(project);
  $("projectTitle").textContent=project.title;
  $("projectMeta").textContent=(project.duration>=60?project.duration/60+" min":project.duration+" s")+" · "+project.format+" · "+project.mode.toUpperCase();
  $("script").value=project.script||"";
  $("wordCount").textContent=wordCount(project.script||"")+" słów";
  $("sceneCount").textContent=project.scenes.length+" scen";
  renderProjectLibrary();
  $("voiceRate").value=project.voice.rate;
  $("voiceVolume").value=project.voice.volume;
  $("musicVolume").value=project.music.volume;
  $("musicFadeIn").value=project.music.fadeIn;
  $("musicFadeOut").value=project.music.fadeOut;
  $("voiceRateOut").textContent=Number(project.voice.rate).toFixed(2)+"×";
  $("musicPreview").volume=Number(project.music.volume);
  $("musicFileName").textContent=project.music.fileName||"Nie wybrano pliku";
  loadVoices();
  $("scenes").innerHTML=project.scenes.map((s,i)=>{
    const media=mediaUrls.get(s.id);
    const preview=media?(media.type.startsWith("video/")?'<video class="media-preview" controls playsinline src="'+esc(media.url)+'"></video>':'<img class="media-preview" alt="Podgląd materiału sceny" src="'+esc(media.url)+'">'):'<div class="media-empty">'+(s.mediaName?'Plik zapisany w projekcie: '+esc(s.mediaName)+' — wybierz go ponownie po otwarciu projektu.':'Nie dodano jeszcze obrazu ani filmu.')+'</div>';
    const voice=generatedAudioUrls.get(s.id);
    const voicePreview=voice?'<audio class="scene-voice-preview" controls src="'+esc(voice.url)+'"></audio>':'<p class="hint">Brak wygenerowanego pliku lektora dla tej sceny.</p>';
    return '<article class="scene-card" data-id="'+esc(s.id)+'"><div class="scene-top"><span class="scene-number">'+String(i+1).padStart(2,"0")+'</span><span class="scene-title">'+esc(s.title)+'</span><span class="scene-time"><input type="number" data-field="seconds" min="1" max="600" step="1" value="'+s.seconds+'" aria-label="Czas sceny w sekundach"> s</span></div><div class="scene-body"><label>TYTUŁ SCENY</label><input data-field="title" maxlength="160" value="'+esc(s.title)+'" aria-label="Tytuł sceny"><label>TEKST LEKTORA</label><textarea data-field="narration" rows="3">'+esc(s.narration)+'</textarea><label>NAPISY NA EKRANIE</label><textarea data-field="subtitle" rows="2" placeholder="Tekst wyświetlany widzowi">'+esc(s.subtitle)+'</textarea><label>OPIS UJĘCIA</label><textarea data-field="visual" rows="2">'+esc(s.visual)+'</textarea><label>MATERIAŁ DO SCENY · ZDJĘCIE LUB WIDEO</label><input type="file" data-media accept="image/*,video/*"><div class="media-preview-wrap">'+preview+(s.mediaName?'<p class="media-name">'+esc(s.mediaName)+'</p>':'')+'</div><div class="ai-scene-actions"><button type="button" data-action="ai-image">✦ GENERUJ OBRAZ AI</button><button type="button" data-action="ai-video">▶ GENERUJ WIDEO AI</button></div><label>WYGENEROWANY LEKTOR SCENY</label>'+voicePreview+'<div class="scene-actions"><button data-action="approve">'+(s.approved?"✓ ZATWIERDZONA":"ZATWIERDŹ")+'</button><button data-action="up">↑ GÓRA</button><button data-action="down">↓ DÓŁ</button><button data-action="delete">USUŃ</button><button data-action="clear-media">USUŃ MATERIAŁ</button></div></div></article>';
  }).join("");
}
function getApiBase(){const value=$("apiUrl").value.trim();if(!value)return "";const url=new URL(value);if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw Error("Adres API musi używać HTTPS (wyjątek: localhost).");return url.href.replace(/\/+$/,"");}
function getRenderBase(){const value=$("renderUrl").value.trim();if(!value)throw Error("Wpisz adres serwera renderującego MP4.");const url=new URL(value);if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw Error("Adres renderera musi używać HTTPS (wyjątek: localhost).");return url.href.replace(/\/+$/,"");}
function getRenderHeaders(json=false){if(!renderToken.trim())throw Error("Wklej token dostępu do renderera. Token nie jest zapisywany na urządzeniu.");return json?{"Content-Type":"application/json","Authorization":"Bearer "+renderToken.trim()}:{"Authorization":"Bearer "+renderToken.trim()};}
function showRenderJob(job){$("renderStatus").hidden=false;$("renderStage").textContent=job.stage||job.status;$("renderPercent").textContent=(job.progress||0)+"%";$("renderProgressBar").value=job.progress||0;$("retryRender").hidden=job.status!=="failed"||job.canRetry===false;$("downloadRender").hidden=job.status!=="completed";$("exportMp4").disabled=job.status==="queued"||job.status==="running";}
async function pollRenderJob(base,id){try{const response=await fetch(base+"/api/render/jobs/"+id,{headers:getRenderHeaders()});if(!response.ok)throw Error("Nie można odczytać statusu renderu (HTTP "+response.status+").");const job=await response.json();if(activeRenderJobId!==id)return;showRenderJob(job);if(job.status==="queued"||job.status==="running"){notice("Renderowanie w toku: "+(job.progress||0)+"%.");window.setTimeout(()=>pollRenderJob(base,id),1800);}else if(job.status==="failed"){notice("Render nie powiódł się: "+(job.error||"nieznany błąd")+(job.canRetry===false?" Osiągnięto limit prób.":" Możesz ponowić zadanie."),true);}else if(job.status==="completed"){notice("Film jest gotowy. Możesz go teraz pobrać.");}}catch(e){notice("Nie udało się sprawdzić postępu: "+e.message,true);$("exportMp4").disabled=false;}}
async function uploadRenderAsset(base,blob,name){
  const response=await fetch(base+"/api/assets",{method:"POST",headers:{...getRenderHeaders(),"Content-Type":blob.type||"application/octet-stream","X-File-Name":encodeURIComponent(name||"material")},body:blob});
  const result=await response.json();if(!response.ok||!result.assetId)throw new Error(result.error||"Nie udało się przesłać materiału do renderera.");
  return result.assetId;
}
async function exportMp4(){
  if(!project)return;let base;try{base=getRenderBase();}catch(e){notice(e.message,true);return;}
  const button=$("exportMp4");button.disabled=true;button.textContent="PRZYGOTOWYWANIE MATERIAŁÓW…";
  try{
    localStorage.setItem(RENDER_KEY,base);project.script=$("script").value;localStorage.setItem(KEY,JSON.stringify(project));
    const scenes=[];
    for(let i=0;i<project.scenes.length;i++){
      const scene=project.scenes[i],media=mediaUrls.get(scene.id),voice=generatedAudioUrls.get(scene.id);
      let mediaAssetId=null,voiceAssetId=null;
      if(media?.blob){notice("Przesyłanie materiału sceny "+(i+1)+"/"+project.scenes.length+"…");mediaAssetId=await uploadRenderAsset(base,media.blob,media.name||scene.mediaName||("scene-"+(i+1)));}
      else if(scene.mediaName)throw new Error("Brakuje pliku „"+scene.mediaName+"”. Otwórz projekt i wskaż materiał ponownie.");
      if(voice?.blob){notice("Przesyłanie lektora sceny "+(i+1)+"/"+project.scenes.length+"…");voiceAssetId=await uploadRenderAsset(base,voice.blob,voice.name||("voice-"+(i+1)+".wav"));}
      scenes.push({title:scene.title,narration:scene.narration,subtitle:scene.subtitle||scene.narration,visual:scene.visual,seconds:scene.seconds,mediaAssetId,voiceAssetId});
    }
    let musicAssetId=null;
    if(musicUrl){const musicBlob=await (await fetch(musicUrl)).blob();notice("Przesyłanie podkładu muzycznego…");musicAssetId=await uploadRenderAsset(base,musicBlob,project.music.fileName||"music");}
    else if(project.music.fileName)throw new Error("Nie odnaleziono pliku podkładu. Wybierz muzykę ponownie.");
    button.textContent="DODAWANIE DO KOLEJKI…";
    const manifest={topic:project.title,format:project.format||"16:9",scenes,voiceVolume:Number(project.voice.volume??1),musicAssetId,musicVolume:Number(project.music.volume)||0,musicFadeIn:Number(project.music.fadeIn)||0,musicFadeOut:Number(project.music.fadeOut)||0};
    const response=await fetch(base+"/api/render/jobs",{method:"POST",headers:getRenderHeaders(true),body:JSON.stringify(manifest)});
    const result=await response.json();if(!response.ok)throw Error(result.error||"Nie udało się dodać renderu do kolejki.");
    activeRenderJobId=result.id;localStorage.setItem(RENDER_JOB_KEY,activeRenderJobId);showRenderJob(result);notice("Materiały przekazano do renderera. Rozpoczęto składanie filmu.");await pollRenderJob(base,activeRenderJobId);
  }catch(e){notice("Eksport MP4 nie powiódł się: "+(e.message||"sprawdź adres i połączenie CORS."),true);button.disabled=false;}
  finally{button.textContent="EKSPORT MP4 ↓";}
}
async function retryRender(){if(!activeRenderJobId)return;let base;try{base=getRenderBase();const response=await fetch(base+"/api/render/jobs/"+activeRenderJobId+"/retry",{method:"POST",headers:getRenderHeaders()});const job=await response.json();if(!response.ok)throw Error(job.error||"Nie można ponowić renderu.");showRenderJob(job);await pollRenderJob(base,activeRenderJobId);}catch(e){notice("Nie udało się ponowić renderu: "+e.message,true);}}
async function downloadRender(){if(!activeRenderJobId)return;try{const base=getRenderBase(),response=await fetch(base+"/api/render/jobs/"+activeRenderJobId+"/download",{headers:getRenderHeaders()});if(!response.ok)throw Error("Plik nie jest jeszcze dostępny.");const blob=await response.blob();if(blob.type!=="video/mp4"||blob.size<2048)throw Error("Serwer nie zwrócił prawidłowego MP4.");downloadBlob(blob,"video/mp4","dark-video-"+Date.now()+".mp4");notice("Pobieranie gotowego filmu rozpoczęte.");}catch(e){notice("Nie udało się pobrać filmu: "+e.message,true);}}
async function testApi(){try{const base=getApiBase();if(!base)throw Error("Wpisz adres serwera DARK AI.");const response=await fetch(base+"/api/health");if(!response.ok)throw Error("Serwer zwrócił HTTP "+response.status);const data=await response.json();localStorage.setItem(API_KEY,base);const providers=Object.entries(data.assetProviders||{}).filter(([,ready])=>ready).map(([route])=>route.replace("/api/ai/",""));const scriptMode=data.paidProviderEnabled?"Model tekstowy jest skonfigurowany, ale generowanie scenariusza pozostaje zablokowane do czasu osobnej zgody kosztowej.":"Scenariusz działa obecnie na szablonie demonstracyjnym.";notice("Połączenie działa. "+scriptMode+" Dostawcy materiałów AI: "+(providers.length?providers.join(", "):"nie skonfigurowano")+". Każda płatna generacja wymaga wyceny i potwierdzenia.");}catch(e){notice(e.message||"Nie udało się połączyć z API.",true);}}
function updateMode(){document.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));}

function getProjectLibrary(){
  try{const items=JSON.parse(localStorage.getItem(LIBRARY_KEY)||"[]");return Array.isArray(items)?items.filter(item=>item&&typeof item.id==="string"&&Array.isArray(item.scenes)):[];}catch(e){return[];}
}
function renderProjectLibrary(){
  const select=$("savedProjects");if(!select)return;
  const previous=select.value,items=getProjectLibrary();
  select.innerHTML=items.length?items.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.title||"Projekt bez nazwy")+' · '+esc(new Date(item.savedAt||item.createdAt||Date.now()).toLocaleString("pl-PL"))+'</option>').join(""):'<option value="">Brak zapisanych projektów</option>';
  if(previous&&items.some(item=>item.id===previous))select.value=previous;
}
function saveToProjectLibrary(){
  if(!project)return false;
  try{
    const items=getProjectLibrary(),copy=JSON.parse(JSON.stringify(project));copy.savedAt=new Date().toISOString();
    const index=items.findIndex(item=>item.id===copy.id);
    if(index>=0)items[index]=copy;else items.unshift(copy);
    if(items.length>20)items.length=20;
    localStorage.setItem(LIBRARY_KEY,JSON.stringify(items));renderProjectLibrary();return true;
  }catch(e){notice("Nie udało się zapisać kopii w bibliotece. Zapis bieżącego projektu pozostaje dostępny.",true);return false;}
}
function syncBriefFromProject(){
  $("topic").value=project.title||"";$("category").value=project.category||"wiedza";
  $("duration").value=String(project.duration||60);$("format").value=project.format||"16:9";
  $("tone").value=project.tone||"mroczny";mode=project.mode==="manual"?"manual":"auto";updateMode();
}
function openSavedProject(){
  const id=$("savedProjects").value,item=getProjectLibrary().find(entry=>entry.id===id);
  if(!item){notice("Wybierz zapisany projekt z biblioteki.",true);return;}
  project=normaliseProject(item);syncBriefFromProject();render();$("workspace").hidden=false;
  persistProject();void restoreStoredMedia();notice("Wczytano projekt z biblioteki zapisanych projektów.");
}
function deleteSavedProject(){
  const id=$("savedProjects").value;if(!id){notice("Wybierz projekt, który chcesz usunąć.",true);return;}
  try{
    const items=getProjectLibrary(),next=items.filter(item=>item.id!==id);
    localStorage.setItem(LIBRARY_KEY,JSON.stringify(next));renderProjectLibrary();if(!project||project.id!==id)void removeAllStoredMediaForProject(id);
    notice("Usunięto kopię projektu z biblioteki. Bieżący projekt i jego materiały pozostały otwarte.");
  }catch(e){notice("Nie udało się usunąć projektu z biblioteki.",true);}
}

function persistProject(){if(!project)return;project.script=$("script").value;project.version=2;try{localStorage.setItem(KEY,JSON.stringify(project));if(getProjectLibrary().some(item=>item.id===project.id))saveToProjectLibrary();return true;}catch(e){notice("Pamięć przeglądarki jest pełna. Zmniejsz liczbę dużych plików lub zapisz kopię JSON.",true);return false;}}
function save(){if(!project)return;if(persistProject()&&saveToProjectLibrary())notice("Projekt zapisany w pamięci przeglądarki i dodany do biblioteki projektów.");}
function downloadBlob(content,type,filename){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function download(){if(!project)return;project.script=$("script").value;downloadBlob(JSON.stringify(project,null,2),"application/json","dark-video-projekt.json");}
function downloadScript(){if(!project)return;project.script=$("script").value;downloadBlob(project.script,"text/plain;charset=utf-8","dark-video-scenariusz.txt");}
function downloadStoryboard(){if(!project)return;const rows=[["Scena","Tytuł","Czas (s)","Narracja","Napisy ekranowe","Propozycja obrazu","Plik materiału","Zatwierdzona"],...project.scenes.map((s,i)=>[i+1,s.title,s.seconds,s.narration,s.subtitle||"",s.visual,s.mediaName||"",s.approved?"tak":"nie"])];const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");downloadBlob("\uFEFF"+csv,"text/csv;charset=utf-8","dark-video-storyboard.csv");}
async function importFile(file){if(!file)return;try{const d=JSON.parse(await file.text());if(!d||![1,2].includes(d.version)||typeof d.title!=="string"||!Array.isArray(d.scenes)||typeof d.script!=="string")throw Error("Nieprawidłowy plik projektu DARK VIDEO.");project=normaliseProject(d);$("topic").value=project.title;$("category").value=project.category||"wiedza";$("duration").value=String(project.duration||60);$("format").value=project.format||"16:9";$("tone").value=project.tone||"mroczny";mode=project.mode==="manual"?"manual":"auto";updateMode();render();void restoreStoredMedia();$("workspace").hidden=false;notice("Projekt wczytany. Zapisz go, aby zachować zmiany.");$("workspace").scrollIntoView({behavior:"smooth"});}catch(e){notice(e.message||"Nie udało się wczytać pliku.",true);}finally{$("importProject").value="";}}
$("generate").addEventListener("click",create);$("testApi").addEventListener("click",testApi);$("aiAccessToken").addEventListener("input",e=>{aiAccessToken=e.target.value.trim();});$("renderToken").addEventListener("change",e=>{renderToken=e.target.value;if(activeRenderJobId&&renderToken.trim()){try{void pollRenderJob(getRenderBase(),activeRenderJobId);}catch(err){}}});$("exportMp4").addEventListener("click",exportMp4);$("retryRender").addEventListener("click",retryRender);$("downloadRender").addEventListener("click",downloadRender);$("topic").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))create();});
document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{mode=b.dataset.mode;updateMode();}));
$("script").addEventListener("input",()=>{$("wordCount").textContent=wordCount($("script").value)+" słów";if(project){project.script=$("script").value;persistProject();}});
$("scenes").addEventListener("input",e=>{const c=e.target.closest(".scene-card");if(c&&e.target.dataset.field){const s=project.scenes.find(x=>x.id===c.dataset.id);if(s){const field=e.target.dataset.field;if(field==="seconds")s.seconds=Math.max(1,Math.min(600,Number(e.target.value)||1));else s[field]=e.target.value;if(field==="title"){const title=c.querySelector(".scene-title");if(title)title.textContent=s.title;}if(field==="seconds"){const time=c.querySelector(".scene-time");if(time)time.firstChild.value=s.seconds;}persistProject();}}});
$("scenes").addEventListener("change",e=>{
  const card=e.target.closest(".scene-card");if(!card||!project)return;
  const scene=project.scenes.find(x=>x.id===card.dataset.id);if(!scene)return;
  if(e.target.matches("[data-media]")){
    const file=e.target.files&&e.target.files[0];if(!file)return;
    if(!file.type.startsWith("image/")&&!file.type.startsWith("video/")){notice("Wybierz plik obrazu lub wideo.",true);return;}
    const previous=mediaUrls.get(scene.id);if(previous)URL.revokeObjectURL(previous.url);
    const url=URL.createObjectURL(file);mediaUrls.set(scene.id,{url,type:file.type,blob:file,name:file.name});
    scene.mediaName=file.name;scene.mediaType=file.type;void storeMediaFile(scene.id,file).then(()=>notice("Materiał dodany i zapisany lokalnie w tej przeglądarce.")).catch(()=>notice("Podgląd działa, ale nie udało się zachować pliku po ponownym otwarciu.",true));render();persistProject();
    notice("Materiał dodany. Po ponownym otwarciu projektu trzeba wskazać plik ponownie.");
  }
});
$("scenes").addEventListener("click",e=>{const b=e.target.closest("button[data-action]");if(!b||!project)return;const c=b.closest(".scene-card"),i=project.scenes.findIndex(s=>s.id===c.dataset.id);if(i<0)return;const a=b.dataset.action;if(a==="ai-image"||a==="ai-video"){void generateSceneAsset(project.scenes[i],a.slice(3));return;}if(a==="approve")project.scenes[i].approved=!project.scenes[i].approved;if(a==="delete"){const old=mediaUrls.get(project.scenes[i].id);if(old)URL.revokeObjectURL(old.url);mediaUrls.delete(project.scenes[i].id);void removeStoredMedia(project.scenes[i].id);project.scenes.splice(i,1);}if(a==="clear-media"){const old=mediaUrls.get(project.scenes[i].id);if(old)URL.revokeObjectURL(old.url);mediaUrls.delete(project.scenes[i].id);void removeStoredMedia(project.scenes[i].id);project.scenes[i].mediaName="";project.scenes[i].mediaType="";}if(a==="up"&&i>0)[project.scenes[i-1],project.scenes[i]]=[project.scenes[i],project.scenes[i-1]];if(a==="down"&&i<project.scenes.length-1)[project.scenes[i+1],project.scenes[i]]=[project.scenes[i],project.scenes[i+1]];render();persistProject();});
$("saveProject").addEventListener("click",save);
$("openSavedProject").addEventListener("click",openSavedProject);
$("deleteSavedProject").addEventListener("click",deleteSavedProject);$("exportProject").addEventListener("click",download);$("exportScript").addEventListener("click",downloadScript);$("exportStoryboard").addEventListener("click",downloadStoryboard);$("importProject").addEventListener("change",e=>importFile(e.target.files[0]));$("editBrief").addEventListener("click",()=>$("createPanel").scrollIntoView({behavior:"smooth"}));
$("splitScript").addEventListener("click",splitScriptIntoScenes);
$("previewVoice").addEventListener("click",previewVoice);$("generateNarration").addEventListener("click",generateAllNarration);$("mixAudio").addEventListener("click",mixNarrationAndMusic);
["voiceSelect","voiceRate","voiceVolume","musicVolume","musicFadeIn","musicFadeOut"].forEach(id=>$(id).addEventListener("change",updateAudioSettings));
["voiceRate","voiceVolume","musicVolume","musicFadeIn","musicFadeOut"].forEach(id=>$(id).addEventListener("input",updateAudioSettings));
$("clearMusic").addEventListener("click",()=>{
  if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl="";
  $("musicPreview").pause();$("musicPreview").removeAttribute("src");$("musicPreview").load();$("musicPreview").hidden=true;
  $("musicFileName").textContent="Nie wybrano pliku";$("musicFile").value="";
  if(project){project.music.fileName="";persistProject();void removeStoredMedia("__music__");}
  notice("Usunięto podkład muzyczny z projektu.");
});
$("musicFile").addEventListener("change",e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  if(!file.type.startsWith("audio/")){notice("Wybierz plik audio.",true);return;}
  if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl=URL.createObjectURL(file);void storeMediaFile("__music__",file).then(()=>notice("Podkład dodany i zapisany lokalnie w tej przeglądarce.")).catch(()=>notice("Podkład działa w tej karcie, ale nie udało się zachować go po ponownym otwarciu.",true));
  $("musicPreview").src=musicUrl;$("musicPreview").hidden=false;$("musicFileName").textContent=file.name;
  if(project){project.music.fileName=file.name;persistProject();}
  notice("Podkład dodany do odsłuchu. Po ponownym otwarciu projektu wybierz plik ponownie.");
});
$("voiceRate").addEventListener("input",()=>$("voiceRateOut").textContent=Number($("voiceRate").value).toFixed(2)+"×");
$("addScene").addEventListener("click",()=>{if(!project)return;project.scenes.push({id:"scene-new-"+Date.now(),title:"Nowa scena",narration:"Uzupełnij tekst tej sceny.",visual:"Dodaj opis potrzebnego ujęcia.",seconds:5,approved:false});render();persistProject();});

function splitScriptIntoScenes(){
  if(!project)return;
  const chunks=$("script").value.split(/\n\s*\n|(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/).map(x=>x.trim()).filter(Boolean);
  if(!chunks.length){notice("Najpierw wpisz tekst scenariusza.",true);return;}
  project.scenes=chunks.map((text,i)=>({id:"split-"+Date.now()+"-"+i,title:"Scena "+(i+1),narration:text,subtitle:text,visual:"Uzupełnij opis ujęcia dla tej części.",seconds:Math.max(1,Math.floor((project.duration||60)/chunks.length)+(i<(project.duration||60)%chunks.length?1:0)),approved:false,mediaName:"",mediaType:""}));
  render();persistProject();notice("Podzielono scenariusz na "+chunks.length+" scen.");
}
async function apiBlob(endpoint,payload,expectedPrefix,maxBytes){
  const base=getApiBase();if(!base)throw new Error("Najpierw wpisz adres serwera DARK AI w ustawieniach.");
  if(!aiAccessToken)throw new Error("Wklej token dostępu DARK AI w ustawieniach API. Token nie jest zapisywany.");
  const authHeaders={"Content-Type":"application/json","Authorization":"Bearer "+aiAccessToken};
  const quoteResponse=await fetch(base+"/api/ai/quote",{method:"POST",headers:authHeaders,body:JSON.stringify({endpoint,payload})});
  if(!quoteResponse.ok)throw new Error("Serwer nie podał wyceny generowania (HTTP "+quoteResponse.status+"). Dla bezpieczeństwa operacja została zatrzymana.");
  const quote=await quoteResponse.json();
  if(!Number.isFinite(Number(quote.amount))||Number(quote.amount)<0||!quote.currency||!quote.consentToken)throw new Error("Nieprawidłowa wycena AI. Serwer musi zwrócić kwotę, walutę i jednorazowy token zgody.");
  if(Number(quote.amount)>0&&!window.confirm("Koszt: "+Number(quote.amount).toFixed(2)+" "+quote.currency+"\\n"+(quote.description||"Generowanie AI")+"\\nCzy potwierdzasz tę konkretną opłatę?"))throw new Error("Anulowano — nie potwierdzono kosztu.");
  const response=await fetch(base+endpoint,{method:"POST",headers:{...authHeaders,"X-AI-Cost-Consent":quote.consentToken},body:JSON.stringify({...payload,costQuoteId:quote.quoteId||null})});
  if(!response.ok){let detail="HTTP "+response.status;try{const data=await response.json();detail=data.error||data.message||detail;}catch(e){}throw new Error(detail);}
  const blob=await response.blob();
  if(!blob.type.startsWith(expectedPrefix))throw new Error("Serwer zwrócił nieprawidłowy typ pliku: "+(blob.type||"brak typu")+".");
  if(!blob.size||blob.size>maxBytes)throw new Error("Plik ma nieprawidłowy rozmiar lub przekracza limit.");
  return blob;
}
async function generateAllNarration(){
  if(!project)return;
  const scenes=project.scenes.filter(s=>s.narration.trim());
  if(!scenes.length){notice("Uzupełnij tekst lektora w co najmniej jednej scenie.",true);return;}
  const button=$("generateNarration");button.disabled=true;let done=0;
  try{
    for(const scene of scenes){
      notice("Generowanie naturalnego polskiego lektora: "+(done+1)+"/"+scenes.length+"…");
      const blob=await apiBlob("/api/ai/tts",{text:scene.narration,language:"pl-PL",voice:project.voice.providerVoice||"",style:project.tone||"mroczny",rate:Number(project.voice.rate)||1},"audio/",25*1024*1024);
      const ext=blob.type.includes("mpeg")?"mp3":blob.type.includes("ogg")?"ogg":blob.type.includes("wav")?"wav":"audio";
      const file=new File([blob],"lektor-"+scene.id+"."+ext,{type:blob.type});
      await storeMediaFile("tts:"+scene.id,file);
      const previous=generatedAudioUrls.get(scene.id);if(previous)URL.revokeObjectURL(previous.url);
      generatedAudioUrls.set(scene.id,{url:URL.createObjectURL(blob),blob,name:file.name});done++;
    }
    render();persistProject();notice("Gotowe: wygenerowano "+done+" plików polskiego lektora. Możesz teraz wykonać miks.");
  }catch(e){notice("Nie udało się wygenerować lektora ("+done+"/"+scenes.length+"): "+e.message,true);}
  finally{button.disabled=false;}
}
function encodeWav(buffer){
  const channels=buffer.numberOfChannels,length=buffer.length,rate=buffer.sampleRate,bytes=length*channels*2,view=new DataView(new ArrayBuffer(44+bytes));
  const write=(offset,str)=>{for(let i=0;i<str.length;i++)view.setUint8(offset+i,str.charCodeAt(i));};
  write(0,"RIFF");view.setUint32(4,36+bytes,true);write(8,"WAVE");write(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,bytes,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));let offset=44;
  for(let i=0;i<length;i++)for(let c=0;c<channels;c++){const sample=Math.max(-1,Math.min(1,data[c][i]));view.setInt16(offset,sample<0?sample*32768:sample*32767,true);offset+=2;}
  return new Blob([view],{type:"audio/wav"});
}
async function mixNarrationAndMusic(){
  if(!project)return;
  const tracks=project.scenes.map(s=>({scene:s,asset:generatedAudioUrls.get(s.id)})).filter(x=>x.asset);
  if(!tracks.length){notice("Najpierw wygeneruj pliki lektora dla scen.",true);return;}
  if(!(window.OfflineAudioContext||window.webkitOfflineAudioContext)){notice("Ta przeglądarka nie obsługuje miksowania audio. Użyj aktualnego Chrome.",true);return;}
  const button=$("mixAudio");button.disabled=true;
  try{
    const Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext,decoded=[];
    for(const item of tracks){const data=await item.asset.blob.arrayBuffer();const audio=await new (window.AudioContext||window.webkitAudioContext)().decodeAudioData(data.slice(0));decoded.push(audio);}
    const totalVoice=decoded.reduce((sum,b)=>sum+b.duration,0),musicBlob=musicUrl?await (await fetch(musicUrl)).blob():null;
    const musicBuffer=musicBlob?await new (window.AudioContext||window.webkitAudioContext)().decodeAudioData(await musicBlob.arrayBuffer()):null;
    const duration=Math.max(1,totalVoice),sampleRate=44100,offline=new Ctx(2,Math.ceil(duration*sampleRate),sampleRate);
    let cursor=0;
    decoded.forEach((audio,i)=>{const source=offline.createBufferSource(),gain=offline.createGain();source.buffer=audio;gain.gain.value=Number(project.voice.volume??1);source.connect(gain);gain.connect(offline.destination);source.start(cursor);cursor+=audio.duration;});
    if(musicBuffer){const source=offline.createBufferSource(),gain=offline.createGain();source.buffer=musicBuffer;source.loop=true;const volume=Math.max(0,Math.min(1,Number(project.music.volume)||0));const fadeIn=Math.min(Number(project.music.fadeIn)||0,duration/2),fadeOut=Math.min(Number(project.music.fadeOut)||0,duration/2);gain.gain.setValueAtTime(0,0);if(fadeIn>0)gain.gain.linearRampToValueAtTime(volume,fadeIn);else gain.gain.setValueAtTime(volume,0);if(fadeOut>0){gain.gain.setValueAtTime(volume,Math.max(fadeIn,duration-fadeOut));gain.gain.linearRampToValueAtTime(0,duration);}else gain.gain.setValueAtTime(volume,duration);source.connect(gain);gain.connect(offline.destination);source.start(0);source.stop(duration);}
    const mixed=await offline.startRendering(),wav=encodeWav(mixed);downloadBlob(wav,"audio/wav","dark-video-mix-"+Date.now()+".wav");notice("Gotowy miks WAV: lektor w kolejności scen oraz muzyka z narastaniem i wyciszeniem.");
  }catch(e){notice("Miksowanie nie powiodło się: "+e.message,true);}
  finally{button.disabled=false;}
}
async function generateSceneAsset(scene,kind){
  const button=$('scenes').querySelector('[data-id="'+CSS.escape(scene.id)+'"] [data-action="ai-'+kind+'"]');
  if(button){button.disabled=true;button.textContent="GENEROWANIE…";}
  try{
    const prompt=scene.visual.trim()||scene.title+" — "+scene.narration;
    if(!prompt.trim())throw new Error("Dodaj opis ujęcia lub tekst sceny.");
    const blob=await apiBlob(kind==="image"?"/api/ai/image":"/api/ai/video",{prompt,scene:{title:scene.title,narration:scene.narration,seconds:scene.seconds},project:{title:project.title,format:project.format,tone:project.tone}} ,kind==="image"?"image/":"video/",kind==="image"?25*1024*1024:200*1024*1024);
    const ext=blob.type.includes("png")?"png":blob.type.includes("jpeg")||blob.type.includes("jpg")?"jpg":blob.type.includes("webm")?"webm":blob.type.includes("quicktime")?"mov":"mp4";
    const file=new File([blob],"ai-"+kind+"-"+scene.id+"."+ext,{type:blob.type});
    await storeMediaFile(scene.id,file);
    const old=mediaUrls.get(scene.id);if(old)URL.revokeObjectURL(old.url);
    mediaUrls.set(scene.id,{url:URL.createObjectURL(blob),type:blob.type,blob,name:file.name});scene.mediaName=file.name;scene.mediaType=blob.type;
    render();persistProject();notice((kind==="image"?"Obraz":"Film")+" AI wygenerowany i przypisany do sceny „"+scene.title+"”.");
  }catch(e){notice("Generowanie "+(kind==="image"?"obrazu":"filmu")+" AI nie powiodło się: "+e.message,true);}
  finally{if(button&&button.isConnected){button.disabled=false;button.textContent=kind==="image"?"✦ GENERUJ OBRAZ AI":"▶ GENERUJ WIDEO AI";}}
}
function previewVoice(){
  if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){notice("Ta przeglądarka nie obsługuje podglądu lektora. Ustawienia głosu zapisują się w projekcie.",true);return;}
  const text=$("voiceSample").value.trim()||project?.scenes?.[0]?.narration||$("script").value.slice(0,300);
  if(!text){notice("Wpisz tekst próbki lektora.",true);return;}
  window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang="pl-PL";
  const voices=window.speechSynthesis.getVoices();const chosen=voices.find(v=>v.name===$("voiceSelect").value)||voices.find(v=>v.lang.toLowerCase().startsWith("pl"));
  if(chosen)utterance.voice=chosen;utterance.rate=Number($("voiceRate").value);utterance.volume=Number($("voiceVolume").value);
  utterance.onerror=()=>notice("Nie udało się odtworzyć próbki lektora.",true);window.speechSynthesis.speak(utterance);notice("Odtwarzam próbkę lektora. Dostępne głosy zależą od przeglądarki i urządzenia.");
}
function loadVoices(){
  const select=$("voiceSelect");if(!select||!("speechSynthesis" in window))return;
  const voices=window.speechSynthesis.getVoices();const previous=project?.voice?.name||"";
  select.innerHTML='<option value="">Automatyczny głos polski</option>'+voices.map(v=>'<option value="'+esc(v.name)+'">'+esc(v.name)+' · '+esc(v.lang)+'</option>').join("");
  if(previous&&voices.some(v=>v.name===previous))select.value=previous;
}
function updateAudioSettings(){
  $("musicPreview").volume=Number($("musicVolume").value);
  if(!project)return;project.voice={name:$("voiceSelect").value,rate:Number($("voiceRate").value),volume:Number($("voiceVolume").value)};
  project.music={...project.music,volume:Number($("musicVolume").value),fadeIn:Number($("musicFadeIn").value),fadeOut:Number($("musicFadeOut").value)};
  persistProject();
}

let installPrompt=null;
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;$("installApp").hidden=false;});
$("installApp").addEventListener("click",async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("installApp").hidden=true;});
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}
try{$("apiUrl").value=localStorage.getItem(API_KEY)||"";$("renderUrl").value=localStorage.getItem(RENDER_KEY)||"";activeRenderJobId=localStorage.getItem(RENDER_JOB_KEY)||null;}catch(e){}
try{const saved=localStorage.getItem(KEY);if(saved){const d=JSON.parse(saved);if(d&&[1,2].includes(d.version)&&Array.isArray(d.scenes)){project=normaliseProject(d);$("topic").value=d.title||"";$("category").value=d.category||"wiedza";$("duration").value=String(d.duration||60);$("format").value=d.format||"16:9";$("tone").value=d.tone||"mroczny";mode=d.mode==="manual"?"manual":"auto";updateMode();render();void restoreStoredMedia();$("workspace").hidden=false;notice("Przywrócono ostatni projekt z pamięci przeglądarki.");}}}catch(e){notice("Nie udało się odczytać zapisu. Możesz wczytać kopię JSON.",true);}
renderProjectLibrary();loadVoices();if("speechSynthesis" in window)window.speechSynthesis.onvoiceschanged=loadVoices;
if(activeRenderJobId){try{const savedRenderBase=localStorage.getItem(RENDER_KEY);if(savedRenderBase){$("renderStatus").hidden=false;$("renderStage").textContent="Wklej ponownie token dostępu, aby sprawdzić zapisane zadanie.";$("renderPercent").textContent="—";}}catch(e){}}
})();