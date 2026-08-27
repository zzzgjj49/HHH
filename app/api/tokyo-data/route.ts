type CkanResource = {
  name?: unknown;
  format?: unknown;
  url?: unknown;
};

type CkanPackage = {
  id?: unknown;
  name?: unknown;
  title?: unknown;
  notes?: unknown;
  metadata_modified?: unknown;
  organization?: { title?: unknown };
  resources?: CkanResource[];
};

const CATALOG_API = "https://catalog.data.metro.tokyo.lg.jp/api/3/action/package_search";
const CATALOG_DATASET = "https://catalog.data.metro.tokyo.lg.jp/dataset/";

function text(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function plainText(value: unknown) {
  return text(value, 1_200)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 420);
}

async function searchCatalog(query: string) {
  const url = new URL(CATALOG_API);
  url.searchParams.set("q", query);
  url.searchParams.set("rows", "5");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!response.ok) return [];
    const payload = await response.json() as { success?: boolean; result?: { results?: CkanPackage[] } };
    return payload.success && Array.isArray(payload.result?.results) ? payload.result.results : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const position = text(params.get("position"), 80);
  const location = text(params.get("location"), 80);
  const contextualQuery = [position, location].filter(Boolean).join(" ");
  const searches = ["雇用 就業", contextualQuery].filter(Boolean);
  const results = (await Promise.all(searches.map(searchCatalog))).flat();
  const unique = results.filter((item, index, all) => {
    const id = text(item.id) || text(item.name);
    return id && all.findIndex((candidate) => (text(candidate.id) || text(candidate.name)) === id) === index;
  }).slice(0, 3);

  const datasets = unique.map((item) => {
    const slug = text(item.name) || text(item.id);
    const title = text(item.title, 240) || "東京都オープンデータ";
    const sourceUrl = `${CATALOG_DATASET}${encodeURIComponent(slug)}`;
    const resources = Array.isArray(item.resources) ? item.resources.flatMap((resource) => {
      const url = text(resource.url, 2_000);
      if (!/^https:\/\//i.test(url)) return [];
      return [{ name: text(resource.name, 160) || "データ", format: text(resource.format, 30), url }];
    }).slice(0, 3) : [];
    return {
      title,
      description: plainText(item.notes) || "東京都が公開している雇用・就業関連データセットです。",
      organization: text(item.organization?.title, 120) || "東京都",
      updatedAt: text(item.metadata_modified, 40),
      sourceUrl,
      resources,
    };
  });

  return Response.json({
    configured: true,
    checkedAt: new Date().toISOString(),
    datasets,
    research: {
      status: datasets.length ? "completed" : "limited",
      summary: datasets.length ? `東京都オープンデータカタログから、雇用・就業に関係する${datasets.length}件のデータセットを取得しました。` : "東京都オープンデータカタログに接続しましたが、関連データを取得できませんでした。",
      checkedAt: new Date().toISOString(),
      findings: datasets.map((dataset) => ({
        category: "東京都オープンデータ",
        title: dataset.title,
        fact: dataset.description,
        whyItMatters: "企業単体の情報ではなく、東京の雇用・就業環境を理解するための地域データとして使えます。",
        sourceTitle: dataset.organization,
        sourceUrl: dataset.sourceUrl,
      })),
      sources: datasets.map((dataset) => ({
        title: dataset.title,
        url: dataset.sourceUrl,
        kind: "public",
        publishedAt: dataset.updatedAt.slice(0, 10),
      })),
    },
  }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
