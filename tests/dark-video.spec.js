const { test, expect } = require("@playwright/test");
const path = require("path");
const { pathToFileURL } = require("url");

const appUrl = pathToFileURL(path.resolve(__dirname, "../dark-video/index.html")).href;

const aiApiCors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"POST, OPTIONS", "Access-Control-Allow-Headers":"Content-Type, Authorization, X-AI-Cost-Consent" };
async function fulfillAiApi(route,response){
  if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:aiApiCors});
  return route.fulfill({...response,headers:{...aiApiCors,...(response.headers||{})}});
}


test.beforeEach(async ({ page }) => {
  await page.goto(appUrl);
});

test("shows the DARK VIDEO brief form and validates an empty topic", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Opowiedz nam o filmie" })).toBeVisible();
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#notice")).toContainText("Wpisz temat");
  await expect(page.locator("#workspace")).toBeHidden();
});

test("creates a storyboard and allows scene editing", async ({ page }) => {
  await page.locator("#topic").fill("Tajemnice piramid");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#scenes .scene-card")).toHaveCount(4);
  await page.locator("#scenes .scene-card").first().locator('[data-field="narration"]').fill("Mój poprawiony tekst sceny.");
  await expect(page.locator("#scenes .scene-card").first().locator('[data-field="narration"]')).toHaveValue("Mój poprawiony tekst sceny.");
});

test("saves and restores the current project in browser storage", async ({ page }) => {
  await page.locator("#topic").fill("Historia zaginionego miasta");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#script").fill("Scenariusz testowy do zapisania.");
  await page.getByRole("button", { name: "ZAPISZ PROJEKT" }).click();
  await page.reload();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#topic")).toHaveValue("Historia zaginionego miasta");
  await expect(page.locator("#script")).toHaveValue("Scenariusz testowy do zapisania.");
});

test("automatically restores scene and script edits after refresh", async ({ page }) => {
  await page.locator("#topic").fill("Automatyczny zapis projektu");
  await page.getByRole("button", { name:/STWÓRZ PLAN FILMU/ }).click();
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('[data-field="narration"]').fill("Zmieniona narracja zapisana automatycznie.");
  await page.locator("#script").fill("Zmieniony scenariusz zapisany automatycznie.");
  await page.reload();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#script")).toHaveValue("Zmieniony scenariusz zapisany automatycznie.");
  await expect(page.locator("#scenes .scene-card").first().locator('[data-field="narration"]')).toHaveValue("Zmieniona narracja zapisana automatycznie.");
});
test("supports a narrow mobile viewport without hiding the main action", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
});

test("exports a readable script file", async ({ page }) => {
  await page.locator("#topic").fill("Tajemnice piramid");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "SCENARIUSZ TXT ↓" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("dark-video-scenariusz.txt");
});

test("exports a storyboard CSV file", async ({ page }) => {
  await page.locator("#topic").fill("Historia starożytnego miasta");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "STORYBOARD CSV ↓" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("dark-video-storyboard.csv");
});

test("updates the word count correctly for ordinary text", async ({ page }) => {
  await page.locator("#topic").fill("Tajemnice piramid");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#script").fill("jeden dwa trzy");
  await expect(page.locator("#wordCount")).toHaveText("3 słów");
});

test("checks a configured DARK AI API in mock mode", async ({ page }) => {
  await page.route("https://api.example.test/api/health", route => route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { ok: true, mode: "mock", paidProviderEnabled: false } }));
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.getByRole("button", { name: "SPRAWDŹ POŁĄCZENIE" }).click();
  await expect(page.locator("#notice")).toContainText("Scenariusz działa obecnie na szablonie demonstracyjnym");
});

test("uses the DARK AI mock API and refuses paid provider mode", async ({ page }) => {
  await page.route("https://api.example.test/api/**", route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization" } });
    if (request.url().endsWith("/api/health")) return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { ok: true, mode: "mock" } });
    return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { mode: "mock", project: { version: 1, title: "Test API", duration: 60, format: "16:9", mode: "auto", script: "Scenariusz z API.", scenes: [{ id: "api-1", title: "Otwarcie", narration: "Tekst sceny", visual: "Kadr testowy", seconds: 60, approved: false }] } } });
  });
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#topic").fill("Test API");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#projectTitle")).toHaveText("Test API");
  await expect(page.locator("#notice")).toContainText("bezpłatnym trybie testowym");
});

test("blocks a paid DARK AI provider until the app has a consent flow", async ({ page }) => {
  await page.route("https://api.example.test/api/health", route => route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { ok: true, mode: "provider-ready" } }));
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#topic").fill("Test płatnego AI");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#notice")).toContainText("blokuje go do czasu wdrożenia ekranu zgody");
  await expect(page.locator("#workspace")).toBeHidden();
});

test("allows editing scene title and duration", async ({ page }) => {
  await page.locator("#topic").fill("Tajemnice piramid");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('input[data-field="title"]').fill("Nowy tytuł sceny");
  await expect(first.locator(".scene-title")).toHaveText("Nowy tytuł sceny");
  await first.locator('input[data-field="seconds"]').fill("45");
  await expect(first.locator('input[data-field="seconds"]')).toHaveValue("45");
});

test("restores a saved render job after the session token is re-entered", async ({ page }) => {
  const jobId = "123e4567-e89b-42d3-a456-426614174001";
  await page.evaluate(({jobId}) => {
    localStorage.setItem("darkVideoRenderBaseV1", "https://render.example.test");
    localStorage.setItem("darkVideoRenderJobV1", jobId);
  }, {jobId});
  await page.route("https://render.example.test/api/render/jobs/**", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization"}});
    return route.fulfill({status:200,headers:{"Access-Control-Allow-Origin":"*"},json:{id:jobId,status:"completed",progress:100,stage:"Film gotowy",attempts:1}});
  });
  await page.reload();
  await expect(page.locator("#renderStage")).toContainText("Wklej ponownie token");
  await page.locator(".api-settings").nth(1).locator("summary").click();
  await page.locator("#renderToken").fill("test-render-token");
  await page.locator("#renderToken").press("Tab");
  await expect(page.locator("#renderStage")).toHaveText("Film gotowy");
  await expect(page.locator("#renderPercent")).toHaveText("100%");
});
test("queues an MP4 render, shows completion and downloads the finished file", async ({ page }) => {
  const jobId = "123e4567-e89b-42d3-a456-426614174000";
  const mp4 = Buffer.concat([Buffer.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,2,0,105,115,111,109,109,112,52,50]), Buffer.alloc(4096)]);
  await page.route("https://render.example.test/api/render/jobs**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status:204, headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization"} });
    }
    if (request.method() === "POST") {
      return route.fulfill({ status:202, headers:{"Access-Control-Allow-Origin":"*"}, json:{ id:jobId,status:"completed",progress:100,stage:"Film gotowy",attempts:1 } });
    }
    return route.fulfill({ status:200, headers:{"Access-Control-Allow-Origin":"*"}, json:{ id:jobId,status:"completed",progress:100,stage:"Film gotowy",attempts:1 } });
  });
  await page.route("https://render.example.test/api/render/jobs/*/download", route => route.fulfill({
    status:200,
    headers:{"Access-Control-Allow-Origin":"*","Content-Type":"video/mp4"},
    body:mp4
  }));
  await page.locator(".api-settings").nth(1).locator("summary").click();
  await page.locator("#renderUrl").fill("https://render.example.test");
  await page.locator("#renderToken").fill("test-render-token");
  await page.locator("#topic").fill("Test renderowania MP4");
  await page.getByRole("button", { name:/STWÓRZ PLAN FILMU/ }).click();
  await page.getByRole("button", { name:"EKSPORT MP4 ↓" }).click();
  await expect(page.locator("#renderPercent")).toHaveText("100%");
  await expect(page.locator("#downloadRender")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name:"POBIERZ MP4 ↓" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^dark-video-.*\.mp4$/);
  await expect(page.locator("#notice")).toContainText("Pobieranie gotowego filmu rozpoczęte");
});

test("edits and restores subtitles and scene visual descriptions", async ({ page }) => {
  await page.locator("#topic").fill("Test napisów");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('[data-field="subtitle"]').fill("Napis widoczny na ekranie");
  await first.locator('[data-field="visual"]').fill("Zbliżenie na stary dokument");
  await page.reload();
  const restored = page.locator("#scenes .scene-card").first();
  await expect(restored.locator('[data-field="subtitle"]')).toHaveValue("Napis widoczny na ekranie");
  await expect(restored.locator('[data-field="visual"]')).toHaveValue("Zbliżenie na stary dokument");
});

test("supports manual mode with an empty starter scene", async ({ page }) => {
  await page.locator("#topic").fill("Ręczny projekt");
  await page.locator('[data-mode="manual"]').click();
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#scenes .scene-card")).toHaveCount(1);
  await expect(page.locator("#scenes .scene-card").first().locator('[data-field="narration"]')).toHaveValue("");
  await expect(page.locator("#script")).toHaveValue("");
});

test("splits a script into editable scenes", async ({ page }) => {
  await page.locator("#topic").fill("Podział scenariusza");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#script").fill("Pierwsza część.\n\nDruga część.\n\nTrzecia część.");
  await page.getByRole("button", { name: "PODZIEL SCENARIUSZ" }).click();
  await expect(page.locator("#scenes .scene-card")).toHaveCount(3);
  await expect(page.locator("#scenes .scene-card").nth(1).locator('[data-field="narration"]')).toHaveValue("Druga część.");
});

test("stores voice and music settings in the project", async ({ page }) => {
  await page.locator("#topic").fill("Ustawienia dźwięku");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  for (const [id,value] of [["voiceRate","1.2"],["voiceVolume","0.8"],["musicVolume","0.3"]]) {
    await page.locator("#"+id).evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));},value);
  }
  await page.reload();
  await expect(page.locator("#voiceRate")).toHaveValue("1.2");
  await expect(page.locator("#voiceVolume")).toHaveValue("0.8");
  await expect(page.locator("#musicVolume")).toHaveValue("0.3");
});

test("accepts an image attachment and remembers its filename", async ({ page }) => {
  await page.locator("#topic").fill("Materiały scen");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('[data-media]').setInputFiles({ name: "kadr-test.png", mimeType: "image/png", buffer: Buffer.from("fake-image") });
  await expect(first.locator(".media-name")).toHaveText("kadr-test.png");
  await page.waitForFunction(async () => { const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("darkVideoAssetsV1",1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});return await new Promise(resolve=>{const tx=db.transaction("assets","readonly");const req=tx.objectStore("assets").getAll();req.onsuccess=()=>resolve(req.result.some(item=>item.name==="kadr-test.png"));req.onerror=()=>resolve(false);}); });
  await page.reload();
  await expect(page.locator("#scenes .scene-card").first().locator(".media-name")).toHaveText("kadr-test.png");
  await expect(page.locator("#scenes .scene-card").first().locator(".media-preview")).toHaveAttribute("src", /^blob:/);
});

test("manual mode stays local even when a DARK AI URL is configured", async ({ page }) => {
  await page.route("https://api.example.test/api/**", route => route.fulfill({ status: 500, json: { error: "API must not be called in manual mode" } }));
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#topic").fill("Projekt ręczny bez API");
  await page.locator('[data-mode="manual"]').click();
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#scenes .scene-card")).toHaveCount(1);
  await expect(page.locator("#scenes .scene-card").first().locator('[data-field="narration"]')).toHaveValue("");
});

test("automatic scene durations add up to the requested film length", async ({ page }) => {
  await page.locator("#topic").fill("Film trzydziestosekundowy");
  await page.locator("#duration").selectOption("30");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const durations = await page.locator('#scenes [data-field="seconds"]').evaluateAll(nodes => nodes.map(node => Number(node.value)));
  expect(durations.reduce((sum,value)=>sum+value,0)).toBe(30);
});

test("storyboard CSV includes subtitles and selected media filenames", async ({ page }) => {
  await page.locator("#topic").fill("Eksport napisów i materiałów");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('[data-field="subtitle"]').fill("Ważny napis");
  await first.locator('[data-media]').setInputFiles({ name: "plansza.png", mimeType: "image/png", buffer: Buffer.from("fake-image") });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "STORYBOARD CSV ↓" }).click();
  const download = await downloadPromise;
  const file = await download.path();
  const fs = require("fs");
  const csv = fs.readFileSync(file, "utf8");
  expect(csv).toContain("Napisy ekranowe");
  expect(csv).toContain("Ważny napis");
  expect(csv).toContain("plansza.png");
});

test("restores the selected music file after a project reload", async ({ page }) => {
  await page.locator("#topic").fill("Projekt z podkładem");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#musicFile").setInputFiles({ name: "muzyka-test.mp3", mimeType: "audio/mpeg", buffer: Buffer.from([0x49,0x44,0x33,0x04,0x00,0x00,0x00,0x00]) });
  await expect(page.locator("#musicFileName")).toHaveText("muzyka-test.mp3");
  await page.waitForFunction(async () => { const db=await new Promise((resolve,reject)=>{const req=indexedDB.open("darkVideoAssetsV1",1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});return await new Promise(resolve=>{const tx=db.transaction("assets","readonly");const req=tx.objectStore("assets").getAll();req.onsuccess=()=>resolve(req.result.some(item=>item.name==="muzyka-test.mp3"));req.onerror=()=>resolve(false);}); });
  await page.reload();
  await expect(page.locator("#musicFileName")).toHaveText("muzyka-test.mp3");
  await expect(page.locator("#musicPreview")).toHaveAttribute("src", /^blob:/);
});

test("clears the selected music file and its saved metadata", async ({ page }) => {
  await page.locator("#topic").fill("Usuwanie podkładu");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#musicFile").setInputFiles({ name: "do-usuniecia.mp3", mimeType: "audio/mpeg", buffer: Buffer.from([0x49,0x44,0x33]) });
  await page.getByRole("button", { name: "USUŃ PODKŁAD" }).click();
  await expect(page.locator("#musicFileName")).toHaveText("Nie wybrano pliku");
  await expect(page.locator("#musicPreview")).toBeHidden();
  await page.locator("#musicFile").setInputFiles({ name: "do-usuniecia.mp3", mimeType: "audio/mpeg", buffer: Buffer.from([0x49,0x44,0x33]) });
  await expect(page.locator("#musicFileName")).toHaveText("do-usuniecia.mp3");
});

test("saves multiple projects in the local library and opens an earlier project", async ({ page }) => {
  await page.locator("#topic").fill("Pierwszy projekt biblioteki");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#script").fill("Scenariusz pierwszego projektu.");
  await page.getByRole("button", { name: "ZAPISZ PROJEKT" }).click();
  const firstId = await page.locator("#savedProjects option").filter({ hasText: "Pierwszy projekt biblioteki" }).getAttribute("value");
  await page.locator("#topic").fill("Drugi projekt biblioteki");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.getByRole("button", { name: "ZAPISZ PROJEKT" }).click();
  await page.locator("#savedProjects").selectOption(firstId);
  await page.getByRole("button", { name: "OTWÓRZ PROJEKT" }).click();
  await expect(page.locator("#projectTitle")).toHaveText("Pierwszy projekt biblioteki");
  await expect(page.locator("#script")).toHaveValue("Scenariusz pierwszego projektu.");
});

test("removes a saved copy from the project library", async ({ page }) => {
  await page.locator("#topic").fill("Projekt do usunięcia");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.getByRole("button", { name: "ZAPISZ PROJEKT" }).click();
  await expect(page.locator("#savedProjects option")).toHaveCount(1);
  await page.getByRole("button", { name: "USUŃ Z BIBLIOTEKI" }).click();
  await expect(page.locator("#savedProjects option")).toHaveCount(1);
  await expect(page.locator("#savedProjects")).toHaveValue("");
});


test("generates and stores an AI image only after a quoted cost is confirmed", async ({ page }) => {
  let consentHeader = "";
  await page.route("**/api/ai/quote", route => fulfillAiApi(route,{
    status: 200, contentType: "application/json",
    body: JSON.stringify({ amount: 0.25, currency: "PLN", description: "Obraz testowy", quoteId: "quote-image-1", consentToken: "one-time-consent" })
  }));
  await page.route("**/api/ai/image", async route => {
    consentHeader = route.request().headers()["x-ai-cost-consent"] || "";
    await fulfillAiApi(route,{ status: 200, contentType: "image/png", body: Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]) });
  });
  page.on("dialog", dialog => dialog.accept());
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#topic").fill("AI obraz testowy");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#aiAccessToken").fill("test-ai-token");
  const first = page.locator("#scenes .scene-card").first();
  await first.locator('[data-field="visual"]').fill("Mroczny, filmowy kadr starego zamku");
  await first.locator('[data-action="ai-image"]').click();
  await expect(page.locator("#notice")).toContainText("Obraz AI wygenerowany");
  await expect(page.locator("#scenes .scene-card").first().locator(".media-name")).toHaveText("ai-image-"+await first.getAttribute("data-id")+".png");
  expect(consentHeader).toBe("one-time-consent");
});

test("does not call an AI provider when the server cannot provide a cost quote", async ({ page }) => {
  let generationCalled = false;
  await page.route("**/api/ai/quote", route => fulfillAiApi(route,{ status: 503, body: "quote service unavailable" }));
  await page.route("**/api/ai/image", route => { generationCalled = true; return fulfillAiApi(route,{ status: 200, contentType: "image/png", body: Buffer.from([1,2,3]) }); });
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#topic").fill("AI bez wyceny");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#aiAccessToken").fill("test-ai-token");
  await page.locator("#scenes .scene-card").first().locator('[data-action="ai-image"]').click();
  await expect(page.locator("#notice")).toContainText("nie podał wyceny");
  expect(generationCalled).toBe(false);
});

test("generates separate Polish narration audio files for scenes through the configured provider", async ({ page }) => {
  await page.route("**/api/ai/quote", route => fulfillAiApi(route,{
    status: 200, contentType: "application/json",
    body: JSON.stringify({ amount: 0, currency: "PLN", description: "Darmowy test", quoteId: "quote-tts-1", consentToken: "free-test-consent" })
  }));
  await page.route("**/api/ai/tts", route => fulfillAiApi(route,{
    status: 200, contentType: "audio/wav",
    body: Buffer.from([82,73,70,70,36,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,68,172,0,0,136,88,1,0,2,0,16,0,100,97,116,97,0,0,0,0])
  }));
  await page.locator(".api-settings").nth(0).locator("summary").click();
  await page.locator("#topic").fill("Test polskiego lektora");
  await page.getByRole("button", { name: /STWÓRZ PLAN FILMU/ }).click();
  await page.locator("#apiUrl").fill("https://api.example.test");
  await page.locator("#aiAccessToken").fill("test-ai-token");
  await page.getByRole("button", { name: /GENERUJ NATURALNEGO POLSKIEGO LEKTORA/ }).click();
  await expect(page.locator("#notice")).toContainText("wygenerowano 4 plików polskiego lektora");
  await expect(page.locator("#scenes .scene-voice-preview")).toHaveCount(4);
});
