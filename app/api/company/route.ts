type GbizCompany = {
  corporate_number?: unknown;
  name?: unknown;
  location?: unknown;
  status?: unknown;
  update_date?: unknown;
};

type Workplace = {
  base_infos?: Record<string, unknown>;
  compatibility_of_childcare_and_work?: Record<string, unknown>;
  women_activity_infos?: Record<string, unknown>;
  "meta-data"?: Record<string, unknown>;
};

const GBIZ_BASE_URL = "https://api.info.gbiz.go.jp/hojin/v2/hojin";
const GBIZ_SITE_URL = "https://info.gbiz.go.jp/hojin/ichiran?hojinBango=";

function text(value: unknown, max = 300) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function numeric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metric(key: string, label: string, value: string, year: string, source: string, sourceUrl: string) {
  return { key, label, value, year, scope: "法人全体", source, sourceUrl, retrievedAt: new Date().toISOString().slice(0, 10), status: "published" as const };
}

function workplaceMetrics(workplace: Workplace | undefined, corporateNumber: string) {
  if (!workplace) return [];
  const base = workplace.base_infos || {};
  const childcare = workplace.compatibility_of_childcare_and_work || {};
  const women = workplace.women_activity_infos || {};
  const metadata = workplace["meta-data"] || {};
  const year = text(metadata.last_update_date) || "更新日不明";
  const source = text(metadata.source) || "GビズINFO（職場情報）";
  const sourceUrl = `${GBIZ_SITE_URL}${encodeURIComponent(corporateNumber)}`;
  const rows = [];
  const overtime = numeric(base.month_average_predetermined_overtime_hours);
  const tenure = numeric(base.average_continuous_service_years);
  const averageAge = numeric(base.average_age);
  const femaleWorkers = numeric(women.female_workers_proportion);
  const femaleManagers = numeric(women.female_share_of_manager);
  const allManagers = numeric(women.gender_total_of_manager);
  const maternity = numeric(childcare.maternity_leave_acquisition_num);
  const maternityEligible = numeric(childcare.number_of_maternity_leave);
  const paternity = numeric(childcare.paternity_leave_acquisition_num);
  const paternityEligible = numeric(childcare.number_of_paternity_leave);
  if (overtime !== null) rows.push(metric("overtime", "月平均所定外労働時間", `${overtime}時間`, year, source, sourceUrl));
  if (tenure !== null) rows.push(metric("tenure", "平均継続勤務年数", `${tenure}年`, year, source, sourceUrl));
  if (averageAge !== null) rows.push(metric("average_age", "従業員の平均年齢", `${averageAge}歳`, year, source, sourceUrl));
  if (femaleWorkers !== null) rows.push(metric("female_workers", "女性労働者の割合", `${femaleWorkers}%`, year, source, sourceUrl));
  if (femaleManagers !== null && allManagers && allManagers > 0) rows.push(metric("female_manager", "女性管理職比率", `${Math.round((femaleManagers / allManagers) * 1000) / 10}%`, year, source, sourceUrl));
  if (maternity !== null && maternityEligible && maternityEligible > 0) rows.push(metric("maternity_leave", "女性の育児休業取得率", `${Math.round((maternity / maternityEligible) * 1000) / 10}%`, year, source, sourceUrl));
  if (paternity !== null && paternityEligible && paternityEligible > 0) rows.push(metric("paternity_leave", "男性の育児休業取得率", `${Math.round((paternity / paternityEligible) * 1000) / 10}%`, year, source, sourceUrl));
  return rows;
}

async function gbizFetch(url: string, token: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    return await fetch(url, {
      headers: { Accept: "application/json", "X-hojinInfo-api-token": token },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(request: Request) {
  const name = text(new URL(request.url).searchParams.get("name"), 120);
  if (!name) return Response.json({ candidates: [], message: "会社名を入力してください。" }, { status: 400 });

  const token = process.env.GBIZINFO_API_TOKEN;
  if (!token) {
    return Response.json({
      candidates: [],
      configured: false,
      message: "GビズINFOの接続設定が未完了です。求人票の会社名で続行し、法人データは未照合と表示します。",
    }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const searchUrl = new URL(GBIZ_BASE_URL);
    searchUrl.searchParams.set("name", name);
    searchUrl.searchParams.set("page", "1");
    searchUrl.searchParams.set("limit", "5");
    searchUrl.searchParams.set("metadata_flg", "false");
    const response = await gbizFetch(searchUrl.toString(), token);
    if (!response.ok) throw new Error(`search ${response.status}`);
    const payload = await response.json() as { "hojin-infos"?: GbizCompany[] };
    const companies = Array.isArray(payload["hojin-infos"]) ? payload["hojin-infos"].slice(0, 5) : [];
    const candidates = await Promise.all(companies.map(async (company) => {
      const corporateNumber = text(company.corporate_number, 13);
      let metrics: ReturnType<typeof workplaceMetrics> = [];
      if (/^\d{13}$/.test(corporateNumber)) {
        try {
          const workplaceResponse = await gbizFetch(`${GBIZ_BASE_URL}/${corporateNumber}/workplace?metadata_flg=false`, token);
          if (workplaceResponse.ok) {
            const workplacePayload = await workplaceResponse.json() as { "hojin-infos"?: Array<{ workplace_info?: Workplace }> };
            metrics = workplaceMetrics(workplacePayload["hojin-infos"]?.[0]?.workplace_info, corporateNumber);
          }
        } catch { /* Company matching remains useful when workplace data is unavailable. */ }
      }
      return {
        corporateNumber,
        name: text(company.name) || name,
        location: text(company.location),
        status: text(company.status),
        updateDate: text(company.update_date),
        sourceUrl: `${GBIZ_SITE_URL}${encodeURIComponent(corporateNumber)}`,
        metrics,
      };
    }));
    return Response.json({ candidates: candidates.filter((candidate) => /^\d{13}$/.test(candidate.corporateNumber)), configured: true }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (error) {
    console.error("Gbiz lookup failed", error instanceof Error ? error.message : "unknown error");
    return Response.json({ candidates: [], configured: true, message: "GビズINFOから現在データを取得できません。未照合のまま続行できます。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
