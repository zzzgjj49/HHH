import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the simplified JOB X-RAY entry flow", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>JOB X-RAY/);
  assert.match(html, /求人票を/);
  assert.match(html, /入れてください/);
  assert.match(html, /求人票を撮影/);
  assert.match(html, /内容を貼り付け/);
  assert.match(html, /スキャン/);
  assert.match(html, /記録/);
  assert.match(html, /面接/);
  assert.doesNotMatch(html, /JOB TRANSPARENCY|Your site is taking shape|codex-preview/);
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

test("keeps the Qwen key on the server and provides an AI fallback", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8");
  const exampleEnv = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(page, /fetch\("\/api\/analyze"/);
  assert.match(page, /parseJob\(text\)/);
  assert.match(page, /QWEN 3\.8 MAX/);
  assert.match(page, /URLを貼り付け/);
  assert.match(page, /URLからAI解析する/);
  assert.match(route, /process\.env\.DASHSCOPE_API_KEY/);
  assert.match(route, /qwen3\.8-max/);
  assert.match(route, /response_format/);
  assert.match(route, /fetchJobPage/);
  assert.match(route, /isPrivateHostname/);
  assert.match(route, /redirect: "manual"/);
  assert.match(route, /MAX_PAGE_BYTES/);
  assert.match(route, /sourceUrl/);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(page, /DASHSCOPE_API_KEY|sk-ws-/);
  assert.doesNotMatch(route, /sk-ws-/);
  assert.doesNotMatch(exampleEnv, /sk-ws-/);
});
