import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function request(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: path.startsWith("/api/") ? "application/json" : "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the graduate-first job check flow", async () => {
  const response = await request();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>JOB X-RAY/);
  assert.match(html, /BLACK RISK SCAN/);
  assert.match(html, /ブラックのサイン/);
  assert.match(html, /調べたい求人を入れてください/);
  assert.match(html, /この求人の注意点を調べる/);
  assert.match(html, /分析履歴/);
  assert.match(html, /面接の準備/);
  assert.doesNotMatch(html, /AI AUTONOMOUS JOB RESEARCH|AIに全部調べさせる/);
  assert.doesNotMatch(html, /重要なところだけ、|雇用する法人を確認/);
  assert.doesNotMatch(html, /JOB TRANSPARENCY|Your site is taking shape|codex-preview/);
});

test("ships the evidence-first award flow", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const companyRoute = await readFile(new URL("../app/api/company/route.ts", import.meta.url), "utf8");
  assert.match(page, /fetch\(`\/api\/company/);
  assert.match(page, /ブラックリスク × 入社前デューデリジェンス/);
  assert.match(page, /BLACK RISK SIGNAL/);
  assert.match(page, /OFFER DUE DILIGENCE/);
  assert.match(page, /12-POINT OFFER DD/);
  assert.match(page, /INVESTIGATION COMPLETE/);
  assert.match(page, /LIVE DOCUMENT X-RAY/);
  assert.match(page, /EVIDENCE CONSTELLATION/);
  assert.match(page, /OFFER DECISION GATE/);
  assert.match(page, /reviewedChecks/);
  assert.match(page, /求人条件/);
  assert.match(page, /見落としやすいポイント/);
  assert.match(page, /会社の公開情報と証拠を見る/);
  assert.match(page, /AIが実際に使った情報源/);
  assert.doesNotMatch(page, /xray-layers|三層X-RAY/);
  assert.match(page, /東京都の労働相談の状況/);
  assert.match(page, /やさしい日本語/);
  assert.match(page, /面接モード/);
  assert.match(page, /未照合/);
  assert.match(companyRoute, /process\.env\.GBIZINFO_API_TOKEN/);
  assert.match(companyRoute, /X-hojinInfo-api-token/);
  assert.match(companyRoute, /\/workplace\?metadata_flg=false/);
  assert.match(companyRoute, /month_average_predetermined_overtime_hours/);
  assert.doesNotMatch(companyRoute, /DTcLxzo1lZaUYaQPVdSRxdS4MzlXNCs4/);
});

test("opens the image picker only from the upload area", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /onClick=\{\(\) => setInputMode\("image"\)\}/);
  assert.match(page, /className="image-drop" onClick=\{\(\) => fileInput\.current\?\.click\(\)\}/);
  assert.doesNotMatch(page, /setInputMode\("image"\); window\.setTimeout/);
});

test("company lookup fails safely when the official token is unavailable", async () => {
  const response = await request("/api/company?name=%E6%A0%AA%E5%BC%8F%E4%BC%9A%E7%A4%BE%E3%83%86%E3%82%B9%E3%83%88");
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(payload.candidates, []);
  assert.equal(payload.configured, false);
  assert.match(payload.message, /未照合/);
});

test("keeps local records compatible across product updates", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /job-xray-analyses-v3/);
  assert.match(page, /LEGACY_STORAGE_KEYS/);
  assert.match(page, /normalizeRecords/);
  assert.match(page, /createId/);
  assert.match(page, /document\.execCommand\("copy"\)/);
  assert.match(page, /parseMonthlySalary/);
  assert.doesNotMatch(page, /JOB TRANSPARENCY|HIGH SIGNAL/);
});

test("ships one current web app manifest", async () => {
  const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.name, "JOB X-RAY");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  await assert.rejects(access(new URL("../app/manifest.ts", import.meta.url)));
  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
});

test("keeps the AI key on the server and provides an AI fallback", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8");
  const exampleEnv = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(page, /fetch\("\/api\/analyze"/);
  assert.match(page, /parseJob\(text\)/);
  assert.match(page, /BLACK RISK SCAN × OFFER DUE DILIGENCE/);
  assert.doesNotMatch(page, /QWEN|千問|Alibaba Cloud|Model Studio/i);
  assert.match(page, /この求人の注意点を調べる/);
  assert.match(page, /CompanyResearch/);
  assert.match(page, /ReportSources/);
  assert.match(route, /process\.env\.DASHSCOPE_API_KEY/);
  assert.match(route, /qwen3\.8-max/);
  assert.match(route, /response_format/);
  assert.match(route, /fetchJobPage/);
  assert.match(route, /isPrivateHostname/);
  assert.match(route, /redirect: "manual"/);
  assert.match(route, /MAX_PAGE_BYTES/);
  assert.match(route, /sourceUrl/);
  assert.match(route, /enable_search: true/);
  assert.match(route, /forced_search: true/);
  assert.match(route, /search_strategy: "turbo"/);
  assert.match(route, /REQUEST_BUDGET_MS/);
  assert.match(route, /fallbackAnalysis/);
  assert.match(route, /Returning a limited report after research timeout/);
  assert.match(route, /verifyResearchLinks/);
  assert.match(route, /research\.findings/);
  assert.match(page, /go\("report"\)/);
  assert.doesNotMatch(page, /go\("review"\)/);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(page, /DASHSCOPE_API_KEY|sk-ws-/);
  assert.doesNotMatch(route, /sk-ws-/);
  assert.doesNotMatch(exampleEnv, /sk-ws-/);
});

test("integrates Tokyo Open Data as a live research source", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const analyzeRoute = await readFile(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8");
  const tokyoRoute = await readFile(new URL("../app/api/tokyo-data/route.ts", import.meta.url), "utf8");
  assert.match(page, /fetch\(`\/api\/tokyo-data/);
  assert.match(page, /東京都オープンデータ/);
  assert.match(page, /東京都OD/);
  assert.match(tokyoRoute, /catalog\.data\.metro\.tokyo\.lg\.jp\/api\/3\/action\/package_search/);
  assert.match(tokyoRoute, /雇用 就業/);
  assert.match(tokyoRoute, /東京都オープンデータ/);
  assert.match(analyzeRoute, /site:catalog\.data\.metro\.tokyo\.lg\.jp/);
});
