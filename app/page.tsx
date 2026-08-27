"use client";
/* eslint-disable @next/next/no-img-element -- previews use device-local object/data URLs. */

import { useEffect, useMemo, useRef, useState } from "react";

type View = "dashboard" | "home" | "report" | "questions" | "history" | "interviews" | "compare" | "sources" | "settings";
type ReportTab = "checks" | "public" | "time";
type Tone = "green" | "yellow" | "gray";
type InputMode = "text" | "image" | "url";

type PublicMetric = {
  key: string;
  label: string;
  value: string;
  year: string;
  scope: string;
  source: string;
  sourceUrl: string;
  retrievedAt: string;
  status: "published" | "unpublished";
};

type CompanyMatch = {
  corporateNumber: string;
  name: string;
  location: string;
  status: string;
  updateDate: string;
  sourceUrl: string;
  metrics: PublicMetric[];
};

type AiInsight = {
  severity: "attention" | "missing" | "positive";
  title: string;
  evidence: string;
  reason: string;
  question: string;
};

type ResearchSource = {
  title: string;
  url: string;
  kind: "official" | "public" | "news" | "other";
  publishedAt: string;
};

type ResearchFinding = {
  category: string;
  title: string;
  fact: string;
  whyItMatters: string;
  sourceTitle: string;
  sourceUrl: string;
};

type ResearchResult = {
  status: "completed" | "limited";
  summary: string;
  checkedAt: string;
  findings: ResearchFinding[];
  sources: ResearchSource[];
};

type AiAnalysis = {
  summary: string;
  confidence: number;
  insights: AiInsight[];
  questions: string[];
  research?: ResearchResult;
};

type JobData = {
  company: string;
  position: string;
  salary: string;
  fixedOvertime: string;
  workingHours: string;
  holidays: string;
  location: string;
  employment: string;
  benefits: string;
  description: string;
  claims: string[];
};

type SavedAnalysis = {
  version: 3;
  id: string;
  job: JobData;
  sourceText: string;
  sourceUrl?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  favorite: boolean;
  archived: boolean;
  deleted: boolean;
  tags: string[];
  notes: string;
  interviewDate: string;
  interviewStatus: "not_scheduled" | "scheduled" | "completed";
  applicationStatus: "interested" | "planning" | "applied" | "interview" | "completed" | "passed";
  reviewedChecks?: string[];
  questions: string[];
  answers: Record<string, string>;
  aiAnalysis?: AiAnalysis;
  companyMatch?: CompanyMatch;
  publicMetrics?: PublicMetric[];
};

const STORAGE_KEY = "job-xray-analyses-v3";
const DRAFT_KEY = "job-xray-draft-v3";
const LEGACY_STORAGE_KEYS = ["job-xray-analyses-v2", "job-xray-analyses-v1"];
const LEGACY_DRAFT_KEYS = ["job-xray-draft-v2", "job-xray-draft-v1"];

const emptyJob: JobData = {
  company: "", position: "", salary: "", fixedOvertime: "", workingHours: "",
  holidays: "", location: "", employment: "", claims: [],
  benefits: "", description: "",
};

const demoText = `株式会社ノースター
プロダクトデザイナー（正社員）
月給330,000円～
固定残業代：45時間分を含む。超過分は別途支給。
勤務時間：9:00〜18:00
年間休日120日、完全週休2日制
勤務地：東京都渋谷区
残業少なめ。有給を取得しやすく、長く働ける環境です。`;

const demoJob: JobData = {
  company: "株式会社ノースター",
  position: "プロダクトデザイナー",
  salary: "月給330,000円〜",
  fixedOvertime: "45時間分を含む",
  workingHours: "9:00〜18:00",
  holidays: "年間120日",
  location: "東京都渋谷区",
  employment: "正社員",
  benefits: "社会保険完備、交通費支給",
  description: "WebサービスのUI設計、ユーザー調査、デザインシステム運用",
  claims: ["残業少なめ", "有給を取得しやすい", "長く働ける環境"],
};

const demoMetrics: PublicMetric[] = [
  { key: "overtime", label: "月平均所定外労働時間", value: "28.6時間", year: "2025年度", scope: "会社全体", source: "しょくばらぼ", sourceUrl: "https://shokuba.mhlw.go.jp/", retrievedAt: "2026-08-22", status: "published" },
  { key: "paid_leave", label: "有給休暇取得率", value: "78%", year: "2025年度", scope: "会社全体", source: "しょくばらぼ", sourceUrl: "https://shokuba.mhlw.go.jp/", retrievedAt: "2026-08-22", status: "published" },
  { key: "tenure", label: "平均継続勤務年数", value: "7.2年", year: "2025年度", scope: "会社全体", source: "しょくばらぼ", sourceUrl: "https://shokuba.mhlw.go.jp/", retrievedAt: "2026-08-22", status: "published" },
  { key: "female_manager", label: "女性管理職比率", value: "未公開", year: "—", scope: "会社全体", source: "しょくばらぼ", sourceUrl: "https://shokuba.mhlw.go.jp/", retrievedAt: "2026-08-22", status: "unpublished" },
];

const demoCompanyMatch: CompanyMatch = {
  corporateNumber: "0000000000000",
  name: "株式会社ノースター（架空）",
  location: "東京都渋谷区",
  status: "表示サンプル",
  updateDate: "2026-08-22",
  sourceUrl: "https://info.gbiz.go.jp/",
  metrics: demoMetrics,
};

const demoAiAnalysis: AiAnalysis = {
  summary: "給与水準は明確ですが、45時間分の固定残業と『残業少なめ』という表現には確認が必要です。公開情報の表示サンプルと照らし合わせ、応募前に聞くことを整理しました。",
  confidence: 92,
  insights: [
    { severity: "attention", title: "固定残業45時間分を含む", evidence: "固定残業代：45時間分を含む。超過分は別途支給。", reason: "固定残業代の金額と基本給の内訳が書かれていないため、実際の条件を確認する必要があります。", question: "固定残業代の金額、基本給の内訳、45時間を超えた場合の支給方法を教えていただけますか？" },
    { severity: "attention", title: "『残業少なめ』と公開値に差がある", evidence: "残業少なめ", reason: "求人票は定性的な表現ですが、表示サンプルの会社全体平均は月28.6時間です。配属部署の実態を確認すると安心です。", question: "配属予定部署の月平均残業時間と、繁忙期の最大残業時間を教えていただけますか？" },
    { severity: "positive", title: "給与と年間休日は明確", evidence: "月給330,000円〜・年間休日120日", reason: "応募判断に重要な数値が求人票に明記されています。", question: "年間休日120日の内訳と、休日出勤が発生した場合の振替方法を教えていただけますか？" },
    { severity: "missing", title: "試用期間の条件が未記載", evidence: "求人票に記載なし", reason: "試用期間中に給与や福利厚生が変わる可能性があるため、書面での確認が必要です。", question: "試用期間の長さと、期間中に給与・福利厚生などの条件変更があるか教えていただけますか？" },
  ],
  questions: [
    "固定残業代の金額、基本給の内訳、45時間を超えた場合の支給方法を教えていただけますか？",
    "配属予定部署の月平均残業時間と、繁忙期の最大残業時間を教えていただけますか？",
    "試用期間の長さと、期間中に給与・福利厚生などの条件変更があるか教えていただけますか？",
    "このポジションの直近3年間の退職理由で多いものを教えていただけますか？",
  ],
  research: {
    status: "completed",
    summary: "表示サンプルとして、法人情報、職場データ、東京都の労働相談情報を照合しています。会社名・法人番号・会社数値はすべて架空で、実際の企業評価には使用できません。",
    checkedAt: "2026-08-23T02:00:00.000Z",
    findings: [
      { category: "法人", title: "雇用法人を特定（表示サンプル）", fact: "求人票の会社名と、架空の法人番号0000000000000を同一法人として照合した表示例です。", whyItMatters: "ブランド名と実際の雇用法人の取り違えを防ぐために確認します。", sourceTitle: "GビズINFO（参照先サンプル）", sourceUrl: "https://info.gbiz.go.jp/" },
      { category: "働き方", title: "会社全体の平均残業は月28.6時間（架空データ）", fact: "求人票の『残業少なめ』に対し、会社全体の公開値を月28.6時間とした表示サンプルです。", whyItMatters: "会社全体と配属部署では差があるため、面接で部署単位の実態を確認します。", sourceTitle: "しょくばらぼ（参照先サンプル）", sourceUrl: "https://shokuba.mhlw.go.jp/" },
      { category: "公的資料", title: "若手ほど労働条件を書面で確認", fact: "東京都の労働相談では、労働契約や退職などが主要な相談テーマになっています。", whyItMatters: "試用期間、固定残業、契約条件を応募前に質問する根拠になります。", sourceTitle: "東京都の労働相談の状況", sourceUrl: "https://www.sangyo-rodo.metro.tokyo.lg.jp/data/koyou/soudan/r7" },
    ],
    sources: [
      { title: "GビズINFO（参照先サンプル）", url: "https://info.gbiz.go.jp/", kind: "public", publishedAt: "" },
      { title: "しょくばらぼ（参照先サンプル）", url: "https://shokuba.mhlw.go.jp/", kind: "public", publishedAt: "" },
      { title: "東京都の労働相談の状況", url: "https://www.sangyo-rodo.metro.tokyo.lg.jp/data/koyou/soudan/r7", kind: "public", publishedAt: "2026-06" },
    ],
  },
};

const tokyoSignals = [
  { rank: "01", label: "職場の嫌がらせ", count: "12,759項目", question: "職場で困ったときの相談窓口と、対応の流れを教えてください。" },
  { rank: "02", label: "退職", count: "9,371項目", question: "このポジションの直近の退職理由で多いものを教えてください。" },
  { rank: "03", label: "労働契約", count: "7,653項目", question: "試用期間中と本採用後で、労働条件に違いはありますか？" },
  { rank: "04", label: "解雇", count: "5,436項目", question: "契約更新や試用期間の判断基準は、書面で確認できますか？" },
  { rank: "05", label: "休職・復職", count: "5,045項目", question: "休職制度と復職支援の利用条件を教えてください。" },
];

const sourceItems = [
  { name: "しょくばらぼ", owner: "厚生労働省", mode: "AI DIRECT SEARCH", about: "AIが企業名・法人番号で公開ページを直接探索。見つけた場合だけレポートに採用", url: "https://shokuba.mhlw.go.jp/" },
  { name: "GビズINFO", owner: "経済産業省", mode: "AI + API READY", about: "AI Web検索で法人情報を調査。API設定時は法人番号と職場数値も自動照合", url: "https://info.gbiz.go.jp/" },
  { name: "会社公式・採用ページ", owner: "公開Webページ", mode: "AI LIVE SEARCH", about: "事業内容、採用条件、求人票の記載をAIが直接検索し、証拠URLつきで整理", url: "" },
  { name: "ニュース・公的資料", owner: "公開Webページ", mode: "AI CROSS CHECK", about: "公式発表、行政資料、信頼できる報道を照合し、求職者に関係する事実を抽出", url: "" },
  { name: "東京都オープンデータ", owner: "東京都", mode: "LIVE CATALOG API", about: "公開カタログAPIから雇用・就業のデータセットを取得し、東京の労働市場コンテキストとして表示", url: "https://portal.data.metro.tokyo.lg.jp/" },
  { name: "東京都の労働相談の状況", owner: "東京都産業労働局", mode: "QUESTION SIGNAL", about: "都内の相談テーマを、AIが面接質問の優先順位を決める参考として使用", url: "https://www.sangyo-rodo.metro.tokyo.lg.jp/data/koyou/soudan/r7" },
  { name: "求人票", owner: "ユーザー入力", mode: "PRIMARY INPUT", about: "給与、勤務条件、仕事内容を読み取り、Webで見つけた外部情報と分けて表示", url: "" },
];

const applicationLabels: Record<SavedAnalysis["applicationStatus"], string> = {
  interested: "気になる", planning: "応募予定", applied: "応募済み", interview: "面接予定", completed: "面接済み", passed: "見送り",
};

function parseJob(text: string): JobData {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const find = (pattern: RegExp) => lines.find((line) => pattern.test(line)) || "";
  const company = find(/(株式会社|合同会社|有限会社|会社)/);
  const salaryLine = find(/(月給|年収|給与|時給)/);
  const overtimeLine = find(/(固定残業|みなし残業|\d+時間分)/);
  const hoursLine = find(/(勤務時間|就業時間|\d{1,2}:\d{2}.+\d{1,2}:\d{2})/);
  const holidayLine = find(/(年間休日|週休|休日)/);
  const locationLine = find(/(勤務地|東京都|大阪府|北海道|県|市)/);
  const employmentLine = find(/(正社員|契約社員|派遣社員|パート|アルバイト)/);
  const benefitsLine = find(/(福利厚生|社会保険|交通費|住宅手当|退職金)/);
  const descriptionLine = find(/(仕事内容|業務内容|職務内容)/);
  const claims = ["残業少なめ", "働きやすい", "長く働ける", "若手が活躍", "有給を取得しやすい", "女性が活躍", "ワークライフバランス"].filter((claim) => text.includes(claim));
  const possiblePosition = lines.find((line) => line !== company && /(デザイナー|エンジニア|営業|事務|企画|マネージャー|コンサル)/.test(line)) || "";
  return {
    company,
    position: possiblePosition.replace(/（.*?）/g, ""),
    salary: salaryLine.replace(/^給与[:：]?/, ""),
    fixedOvertime: overtimeLine.replace(/^固定残業代?[:：]?/, ""),
    workingHours: hoursLine.replace(/^(勤務時間|就業時間)[:：]?/, ""),
    holidays: holidayLine,
    location: locationLine.replace(/^勤務地[:：]?/, ""),
    employment: employmentLine.match(/正社員|契約社員|派遣社員|パート|アルバイト/)?.[0] || "",
    benefits: benefitsLine.replace(/^福利厚生[:：]?/, ""),
    description: descriptionLine.replace(/^(仕事内容|業務内容|職務内容)[:：]?/, ""),
    claims,
  };
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `jx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function comparableCompanyName(value: string) {
  return value.toLowerCase().replace(/[（(].*?[）)]/g, "").replace(/株式会社|合同会社|有限会社|inc\.?|ltd\.?|co\.?/gi, "").replace(/[\s・.,，。]/g, "");
}

function normalizeJob(value: unknown): JobData {
  const raw = value && typeof value === "object" ? value as Partial<JobData> : {};
  return {
    company: typeof raw.company === "string" ? raw.company : "",
    position: typeof raw.position === "string" ? raw.position : "",
    salary: typeof raw.salary === "string" ? raw.salary : "",
    fixedOvertime: typeof raw.fixedOvertime === "string" ? raw.fixedOvertime : "",
    workingHours: typeof raw.workingHours === "string" ? raw.workingHours : "",
    holidays: typeof raw.holidays === "string" ? raw.holidays : "",
    location: typeof raw.location === "string" ? raw.location : "",
    employment: typeof raw.employment === "string" ? raw.employment : "",
    benefits: typeof raw.benefits === "string" ? raw.benefits : "",
    description: typeof raw.description === "string" ? raw.description : "",
    claims: Array.isArray(raw.claims) ? raw.claims.filter((item): item is string => typeof item === "string") : [],
  };
}

function normalizeSourceUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch { return ""; }
}

function normalizeResearch(value: unknown): ResearchResult | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<ResearchResult>;
  const sources: ResearchSource[] = Array.isArray(raw.sources) ? raw.sources.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const source = item as Partial<ResearchSource>;
    const url = normalizeSourceUrl(source.url);
    if (!url) return [];
    return [{
      title: typeof source.title === "string" ? source.title : new URL(url).hostname,
      url,
      kind: ["official", "public", "news", "other"].includes(String(source.kind)) ? source.kind as ResearchSource["kind"] : "other",
      publishedAt: typeof source.publishedAt === "string" ? source.publishedAt : "",
    }];
  }).slice(0, 10) : [];
  const findings: ResearchFinding[] = Array.isArray(raw.findings) ? raw.findings.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const finding = item as Partial<ResearchFinding>;
    const sourceUrl = normalizeSourceUrl(finding.sourceUrl);
    if (typeof finding.title !== "string" || typeof finding.fact !== "string" || !sourceUrl) return [];
    return [{
      category: typeof finding.category === "string" ? finding.category : "企業情報",
      title: finding.title,
      fact: finding.fact,
      whyItMatters: typeof finding.whyItMatters === "string" ? finding.whyItMatters : "",
      sourceTitle: typeof finding.sourceTitle === "string" ? finding.sourceTitle : new URL(sourceUrl).hostname,
      sourceUrl,
    }];
  }).slice(0, 8) : [];
  return {
    status: findings.length || sources.length ? "completed" : "limited",
    summary: typeof raw.summary === "string" ? raw.summary : "",
    checkedAt: typeof raw.checkedAt === "string" ? raw.checkedAt : "",
    findings,
    sources,
  };
}

function normalizePublicMetrics(value: unknown): PublicMetric[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<PublicMetric>;
    if (typeof raw.label !== "string" || typeof raw.value !== "string") return [];
    return [{
      key: typeof raw.key === "string" ? raw.key : raw.label,
      label: raw.label,
      value: raw.value,
      year: typeof raw.year === "string" ? raw.year : "年度不明",
      scope: typeof raw.scope === "string" ? raw.scope : "法人全体",
      source: typeof raw.source === "string" ? raw.source : "GビズINFO",
      sourceUrl: normalizeSourceUrl(raw.sourceUrl) || "https://info.gbiz.go.jp/",
      retrievedAt: typeof raw.retrievedAt === "string" ? raw.retrievedAt : "",
      status: raw.status === "unpublished" ? "unpublished" : "published",
    }];
  });
}

function normalizeCompanyMatch(value: unknown): CompanyMatch | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<CompanyMatch>;
  if (typeof raw.corporateNumber !== "string" || typeof raw.name !== "string") return undefined;
  return {
    corporateNumber: raw.corporateNumber,
    name: raw.name,
    location: typeof raw.location === "string" ? raw.location : "",
    status: typeof raw.status === "string" ? raw.status : "",
    updateDate: typeof raw.updateDate === "string" ? raw.updateDate : "",
    sourceUrl: normalizeSourceUrl(raw.sourceUrl) || `https://info.gbiz.go.jp/hojin/ichiran?hojinBango=${encodeURIComponent(raw.corporateNumber)}`,
    metrics: normalizePublicMetrics(raw.metrics),
  };
}

function normalizeRecords(value: unknown): SavedAnalysis[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<SavedAnalysis>;
    const job = normalizeJob(raw.job);
    const now = new Date().toISOString();
    const questions = Array.isArray(raw.questions) ? raw.questions.filter((question): question is string => typeof question === "string") : defaultQuestions(job);
    const answers = raw.answers && typeof raw.answers === "object" ? Object.fromEntries(Object.entries(raw.answers).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : {};
    const aiRaw = raw.aiAnalysis && typeof raw.aiAnalysis === "object" ? raw.aiAnalysis as Partial<AiAnalysis> : undefined;
    const aiAnalysis: AiAnalysis | undefined = aiRaw ? {
      summary: typeof aiRaw.summary === "string" ? aiRaw.summary : "",
      confidence: typeof aiRaw.confidence === "number" ? Math.max(0, Math.min(100, aiRaw.confidence)) : 0,
      insights: Array.isArray(aiRaw.insights) ? aiRaw.insights.filter((insight): insight is AiInsight => Boolean(insight && typeof insight === "object" && typeof insight.title === "string" && typeof insight.question === "string")) : [],
      questions: Array.isArray(aiRaw.questions) ? aiRaw.questions.filter((question): question is string => typeof question === "string") : [],
      research: normalizeResearch(aiRaw.research),
    } : undefined;
    return [{
      version: 3,
      id: typeof raw.id === "string" && raw.id ? raw.id : `migrated-${Date.now()}-${index}`,
      job,
      sourceText: typeof raw.sourceText === "string" ? raw.sourceText : jobToText(job),
      sourceUrl: normalizeSourceUrl(raw.sourceUrl),
      isDemo: Boolean(raw.isDemo),
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      favorite: Boolean(raw.favorite), archived: Boolean(raw.archived), deleted: Boolean(raw.deleted),
      tags: Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === "string") : [],
      notes: typeof raw.notes === "string" ? raw.notes : "",
      interviewDate: typeof raw.interviewDate === "string" ? raw.interviewDate : "",
      interviewStatus: ["not_scheduled", "scheduled", "completed"].includes(String(raw.interviewStatus)) ? raw.interviewStatus as SavedAnalysis["interviewStatus"] : "not_scheduled",
      applicationStatus: ["interested", "planning", "applied", "interview", "completed", "passed"].includes(String(raw.applicationStatus)) ? raw.applicationStatus as SavedAnalysis["applicationStatus"] : raw.interviewStatus === "completed" ? "completed" : raw.interviewDate ? "interview" : "interested",
      reviewedChecks: Array.isArray(raw.reviewedChecks) ? raw.reviewedChecks.filter((label): label is string => typeof label === "string").slice(0, 20) : [],
      questions: questions.length ? questions : defaultQuestions(job),
      answers,
      aiAnalysis,
      companyMatch: normalizeCompanyMatch(raw.companyMatch),
      publicMetrics: normalizePublicMetrics(raw.publicMetrics),
    }];
  });
}

function parseMonthlySalary(value: string): number | null {
  if (!value.trim()) return null;
  const numeric = Number(value.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const yen = /万/.test(value) ? numeric * 10000 : numeric;
  return /(年収|年俸)/.test(value) ? Math.round(yen / 12) : Math.round(yen);
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(value); return; } catch { /* Use the HTTP-compatible fallback below. */ }
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function defaultQuestions(job: JobData) {
  return [
    job.fixedOvertime ? "固定残業代の金額と、超過分の支給方法を教えていただけますか？" : "このポジションの残業時間の目安を教えていただけますか？",
    "配属予定部署の月平均残業時間を教えていただけますか？",
    "このポジションの直近3年間の退職理由で多いものを教えていただけますか？",
  ];
}

function downloadText(filename: string, value: string, type = "text/plain") {
  const blob = new Blob([value], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function blobUrlToDataUrl(url: string) {
  const blob = await fetch(url).then((response) => response.blob());
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("画像を読み込めませんでした"));
    reader.readAsDataURL(blob);
  });
}

export default function Home() {
  const [view, setView] = useState<View>("home");
  const [tab, setTab] = useState<ReportTab>("checks");
  const [inputMode, setInputMode] = useState<InputMode>("text");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [job, setJob] = useState<JobData>(emptyJob);
  const [isDemo, setIsDemo] = useState(false);
  const [companyConfirmed, setCompanyConfirmed] = useState(false);
  const [companyMatch, setCompanyMatch] = useState<CompanyMatch>();
  const [publicMetrics, setPublicMetrics] = useState<PublicMetric[]>([]);
  const [copied, setCopied] = useState("");
  const [records, setRecords] = useState<SavedAnalysis[]>([]);
  const [currentRecordId, setCurrentRecordId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysis>();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [researchStage, setResearchStage] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const storageKey = [STORAGE_KEY, ...LEGACY_STORAGE_KEYS].find((key) => localStorage.getItem(key));
        const draftKey = [DRAFT_KEY, ...LEGACY_DRAFT_KEYS].find((key) => localStorage.getItem(key));
        const saved = storageKey ? localStorage.getItem(storageKey) : null;
        const draft = draftKey ? localStorage.getItem(draftKey) : null;
        if (saved) {
          const normalized = normalizeRecords(JSON.parse(saved));
          setRecords(normalized);
          if (normalized.some((record) => !record.deleted && !record.archived)) setView("dashboard");
        }
        if (draft) setText(draft);
      } catch { /* Keep a usable empty workspace when device data is unreadable. */ }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (hydrated) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
        LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
      } catch { /* Keep the current session usable if device storage is full. */ }
    }
  }, [records, hydrated]);

  useEffect(() => {
    if (hydrated) {
      try {
        localStorage.setItem(DRAFT_KEY, text);
        LEGACY_DRAFT_KEYS.forEach((key) => localStorage.removeItem(key));
      } catch { /* Draft saving is best effort on restricted browsers. */ }
    }
  }, [text, hydrated]);

  const go = (next: View) => { setView(next); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const startReview = async () => {
    setAiLoading(true);
    setResearchStage(0);
    setAiError("");
    setSourceUrl("");
    setIsDemo(false);
    setCompanyMatch(undefined);
    setPublicMetrics([]);
    const stageTimers = [
      window.setTimeout(() => setResearchStage(1), 1800),
      window.setTimeout(() => setResearchStage(2), 6500),
      window.setTimeout(() => setResearchStage(3), 13000),
    ];
    try {
      const imageDataUrl = inputMode === "image" ? await blobUrlToDataUrl(imageUrl) : undefined;
      const requestBody = inputMode === "image" ? { imageDataUrl } : inputMode === "url" ? { url } : { text };
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = await response.json() as { analysis?: AiAnalysis & { job: JobData }; sourceUrl?: string; error?: string };
      if (!response.ok || !payload.analysis) throw new Error(payload.error || "AI解析に失敗しました。");
      const analysis = payload.analysis;
      const nextJob = normalizeJob(analysis.job);
      const nextSourceUrl = normalizeSourceUrl(payload.sourceUrl);
      let match: CompanyMatch | undefined;
      if (nextJob.company) {
        try {
          const params = new URLSearchParams({ name: nextJob.company, location: nextJob.location });
          const companyResponse = await fetch(`/api/company?${params}`);
          const companyPayload = await companyResponse.json() as { candidates?: CompanyMatch[] };
          const candidates = Array.isArray(companyPayload.candidates) ? companyPayload.candidates.map((candidate) => ({ ...candidate, metrics: normalizePublicMetrics(candidate.metrics) })) : [];
          const expected = comparableCompanyName(nextJob.company);
          match = candidates.find((candidate) => comparableCompanyName(candidate.name) === expected) || (candidates.length === 1 ? candidates[0] : undefined);
        } catch { /* Web research remains available when the public registry is temporarily unavailable. */ }
      }
      try {
        const tokyoParams = new URLSearchParams({ position: nextJob.position, location: nextJob.location });
        const tokyoResponse = await fetch(`/api/tokyo-data?${tokyoParams}`);
        const tokyoPayload = await tokyoResponse.json() as { research?: ResearchResult };
        const tokyoResearch = normalizeResearch(tokyoPayload.research);
        if (tokyoResponse.ok && tokyoResearch) {
          const currentResearch = analysis.research;
          const mergedSources = [...(currentResearch?.sources || []), ...tokyoResearch.sources]
            .filter((source, index, all) => all.findIndex((candidate) => candidate.url === source.url) === index);
          const mergedFindings = [...(currentResearch?.findings || []), ...tokyoResearch.findings]
            .filter((finding, index, all) => all.findIndex((candidate) => candidate.sourceUrl === finding.sourceUrl && candidate.title === finding.title) === index);
          analysis.research = {
            status: mergedSources.length || mergedFindings.length ? "completed" : "limited",
            summary: [currentResearch?.summary, tokyoResearch.summary].filter(Boolean).join(" "),
            checkedAt: new Date().toISOString(),
            findings: mergedFindings.slice(0, 8),
            sources: mergedSources.slice(0, 10),
          };
        }
      } catch { /* AI research remains available if the Tokyo catalog is temporarily unavailable. */ }
      const now = new Date().toISOString();
      const id = createId();
      const metrics = match?.metrics || [];
      const record: SavedAnalysis = {
        version: 3, id, job: nextJob, sourceText: inputMode === "text" ? text : "", sourceUrl: nextSourceUrl || (inputMode === "url" ? normalizeSourceUrl(url) : ""), isDemo: false,
        createdAt: now, updatedAt: now, favorite: false, archived: false, deleted: false, tags: [], notes: "", interviewDate: "", interviewStatus: "not_scheduled", applicationStatus: "interested",
        questions: analysis.questions.length ? analysis.questions : defaultQuestions(nextJob), answers: {}, aiAnalysis: analysis, companyMatch: match, publicMetrics: metrics,
      };
      setResearchStage(3);
      setJob(nextJob);
      setAiAnalysis(analysis);
      setSourceUrl(record.sourceUrl || "");
      setCompanyMatch(match);
      setPublicMetrics(metrics);
      setRecords((items) => [record, ...items]);
      setCurrentRecordId(id);
      setCompanyConfirmed(true);
      localStorage.removeItem(DRAFT_KEY);
      go("report");
    } catch (error) {
      setJob(inputMode === "text" ? parseJob(text) : emptyJob);
      setAiAnalysis(undefined);
      const message = error instanceof Error ? error.message : "自動調査を完了できませんでした。";
      setAiError(message === "Failed to fetch" ? "サーバーに接続できませんでした。入力内容は残っています。ページを再読み込みして、もう一度「この求人の注意点を調べる」を押してください。" : message);
      go("home");
    } finally {
      stageTimers.forEach((timer) => window.clearTimeout(timer));
      setAiLoading(false);
      setResearchStage(0);
    }
  };
  const startDemo = () => {
    const now = new Date().toISOString();
    const demoRecord: SavedAnalysis = {
      version: 3, id: "job-xray-complete-demo", job: demoJob, sourceText: demoText, isDemo: true,
      createdAt: now, updatedAt: now, favorite: false, archived: false, deleted: false, tags: ["表示サンプル"], notes: "",
      interviewDate: "", interviewStatus: "not_scheduled", applicationStatus: "interested",
      questions: demoAiAnalysis.questions, answers: {}, aiAnalysis: demoAiAnalysis, companyMatch: demoCompanyMatch, publicMetrics: demoMetrics,
    };
    setText(demoText);
    setUrl("");
    setSourceUrl("");
    setJob(demoJob);
    setAiAnalysis(demoAiAnalysis);
    setAiError("");
    setIsDemo(true);
    setCompanyMatch(demoCompanyMatch);
    setPublicMetrics(demoMetrics);
    setCompanyConfirmed(true);
    setRecords((items) => [demoRecord, ...items.filter((item) => item.id !== demoRecord.id)]);
    setCurrentRecordId(demoRecord.id);
    go("report");
  };
  const handleImage = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageName(file.name);
    setImageUrl(URL.createObjectURL(file));
    setInputMode("image");
  };
  // Kept for the manual company-confirmation flow that can be re-enabled for API demos.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const confirmCompany = (match?: CompanyMatch) => {
    const now = new Date().toISOString();
    const metrics = match?.metrics || [];
    setCompanyMatch(match);
    setPublicMetrics(metrics);
    if (currentRecordId) {
      setRecords((items) => items.map((item) => item.id === currentRecordId ? { ...item, job, sourceText: text, sourceUrl, isDemo, aiAnalysis, companyMatch: match, publicMetrics: metrics, questions: aiAnalysis?.questions.length ? aiAnalysis.questions : item.questions, updatedAt: now } : item));
    } else {
      const id = createId();
      const record: SavedAnalysis = { version: 3, id, job, sourceText: text, sourceUrl, isDemo, createdAt: now, updatedAt: now, favorite: false, archived: false, deleted: false, tags: [], notes: "", interviewDate: "", interviewStatus: "not_scheduled", applicationStatus: "interested", questions: aiAnalysis?.questions.length ? aiAnalysis.questions : defaultQuestions(job), answers: {}, aiAnalysis, companyMatch: match, publicMetrics: metrics };
      setRecords((items) => [record, ...items]);
      setCurrentRecordId(id);
    }
    setCompanyConfirmed(true);
    localStorage.removeItem(DRAFT_KEY);
    go("report");
  };
  const copy = async (value: string) => { await copyText(value); setCopied(value); window.setTimeout(() => setCopied(""), 1400); };

  const currentRecord = records.find((record) => record.id === currentRecordId);
  const updateRecord = (id: string, changes: Partial<SavedAnalysis>) => setRecords((items) => items.map((item) => item.id === id ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item));
  const newAnalysis = () => { setText(""); setUrl(""); setSourceUrl(""); setJob(emptyJob); setAiAnalysis(undefined); setAiError(""); setIsDemo(false); setCompanyMatch(undefined); setPublicMetrics([]); setCompanyConfirmed(false); setCurrentRecordId(""); setImageName(""); setImageUrl(""); setInputMode("text"); go("home"); };
  const openRecord = (record: SavedAnalysis) => { setJob(record.job); setAiAnalysis(record.aiAnalysis); setAiError(""); setText(record.sourceText); setUrl(record.sourceUrl || ""); setSourceUrl(record.sourceUrl || ""); setIsDemo(record.isDemo); setCompanyMatch(record.companyMatch); setPublicMetrics(record.publicMetrics || []); setCompanyConfirmed(true); setCurrentRecordId(record.id); go("report"); };
  const duplicateRecord = (record: SavedAnalysis) => { const duplicate = { ...record, version: 3 as const, id: createId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), favorite: false, archived: false, deleted: false, tags: [...record.tags] }; setRecords((items) => [duplicate, ...items]); openRecord(duplicate); };

  const navItems: { key: View; label: string; icon: string }[] = [
    { key: "home", label: "求人を調べる", icon: "◇" },
    { key: "history", label: "分析履歴", icon: "◷" },
    { key: "interviews", label: "面接の準備", icon: "◎" },
  ];
  const hasActiveRecords = records.some((record) => !record.deleted && !record.archived);
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <button className="app-brand" onClick={() => go(hasActiveRecords ? "dashboard" : "home")}><span>X</span><div><b>JOB X-RAY</b><small>ブラックリスク × 入社前DD</small></div></button>
        <nav aria-label="メインメニュー">
          {navItems.map((item) => <button key={item.key} className={view === item.key || item.key === "history" && ["dashboard", "report", "questions"].includes(view) ? "active" : ""} onClick={() => go(item.key)} disabled={item.key === "report" && !companyConfirmed}><span>{item.icon}</span>{item.label}{item.key === "report" && !companyConfirmed && <small>未作成</small>}</button>)}
        </nav>
        <div className="side-principle"><i /> <div><small>大切なこと</small><b>決めつけず、<br />確かめる。</b></div></div>
        <p className="side-note">危険信号は強く表示し、企業そのものは断定しません。</p>
      </aside>

      <header className="mobile-header"><button className="app-brand" onClick={() => go(hasActiveRecords ? "dashboard" : "home")}><span>X</span><div><b>JOB X-RAY</b></div></button><small>{records.filter((record) => !record.deleted).length} RECORDS</small></header>

      <main className="app-main">
        {view === "dashboard" && <DashboardView records={records} onNew={newAnalysis} onOpen={openRecord} onGo={go} />}
        {view === "home" && <HomeView inputMode={inputMode} setInputMode={setInputMode} text={text} setText={setText} url={url} setUrl={setUrl} imageName={imageName} imageUrl={imageUrl} fileInput={fileInput} handleImage={handleImage} startReview={startReview} startDemo={startDemo} aiLoading={aiLoading} aiError={aiError} researchStage={researchStage} />}
        {view === "report" && <ReportView job={job} isDemo={isDemo} tab={tab} setTab={setTab} onQuestions={() => go("questions")} onHistory={() => go("history")} copy={copy} copied={copied} record={currentRecord} onUpdate={updateRecord} onNew={newAnalysis} companyMatch={companyMatch} publicMetrics={publicMetrics} />}
        {view === "questions" && <QuestionsView job={job} copy={copy} copied={copied} onBack={() => go("report")} record={currentRecord} onUpdate={updateRecord} />}
        {view === "history" && <HistoryView records={records} onOpen={openRecord} onUpdate={updateRecord} onDuplicate={duplicateRecord} onNew={newAnalysis} />}
        {view === "interviews" && <InterviewsView records={records} onOpen={openRecord} onUpdate={updateRecord} onQuestions={(record) => { openRecord(record); window.setTimeout(() => setView("questions"), 20); }} />}
        {view === "compare" && <CompareView records={records} />}
        {view === "sources" && <SourcesView />}
        {view === "settings" && <SettingsView records={records} setRecords={setRecords} />}
      </main>

      <nav className="mobile-nav" aria-label="モバイルメニュー">
        <button className={view === "home" ? "active" : ""} onClick={newAnalysis}><span>◇</span><b>調べる</b></button>
        <button className={["dashboard", "history", "report", "questions"].includes(view) ? "active" : ""} onClick={() => go("history")}><span>◷</span><b>履歴</b></button>
        <button className={view === "interviews" ? "active" : ""} onClick={() => go("interviews")}><span>◎</span><b>面接準備</b></button>
      </nav>
    </div>
  );
}

function DashboardView({ records, onNew, onOpen, onGo }: { records: SavedAnalysis[]; onNew: () => void; onOpen: (record: SavedAnalysis) => void; onGo: (view: View) => void }) {
  const active = records.filter((record) => !record.deleted && !record.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const favorites = active.filter((record) => record.favorite).length;
  const today = new Date().toISOString().slice(0, 10);
  const interviews = active.filter((record) => record.interviewDate >= today && record.interviewStatus !== "completed").sort((a, b) => a.interviewDate.localeCompare(b.interviewDate));
  const latest = active[0];
  const unanswered = latest ? latest.questions.filter((question) => !latest.answers[question]).length : 0;
  return <div className="view dashboard-view"><header className="return-header"><div><p className="kicker"><span /> ANALYSIS HISTORY</p><h1>調べた求人は、<br />ここに残ります。</h1><p>分析結果はこの端末に自動保存。過去の求人をいつでも開き直せます。</p></div><button className="primary-button" onClick={onNew}>＋ 新しい求人を調べる</button></header>
    {latest ? <section className="continue-card"><div className="continue-main"><span className="continue-mark">X</span><div><small>前回の分析を続ける</small><h2>{latest.job.company || "会社名未入力"}</h2><p>{latest.job.position || "職種未入力"} · {latest.job.salary || "給与未記載"}</p></div></div><div className="continue-next"><span>{latest.interviewDate ? `面接 ${latest.interviewDate}` : "次にやること"}</span><b>{unanswered ? `未記録の質問が${unanswered}件あります` : "確認内容を見直せます"}</b><button onClick={() => onOpen(latest)}>続きを開く <strong>→</strong></button></div></section> : <EmptyPanel title="最初の求人票を入れてください" text="URL・文章を貼り付けるか、スマホで撮影して始められます。" action="求人票をスキャン" onAction={onNew} />}
    <section className="dashboard-stats compact-stats"><div><small>分析履歴</small><b>{active.length}</b></div><div><small>お気に入り</small><b>{favorites}</b></div><div><small>面接予定</small><b>{interviews.length}</b></div></section>
    <div className="dashboard-grid"><section className="recent-panel"><div className="panel-head"><div><small>ANALYSIS HISTORY</small><h2>分析履歴</h2></div><button onClick={() => onGo("history")}>すべての履歴を見る →</button></div>{active.length ? <div className="recent-list">{active.slice(0, 5).map((record) => <button key={record.id} onClick={() => onOpen(record)}><span className={record.favorite ? "favorite" : ""}>{record.favorite ? "★" : "X"}</span><div><b>{record.job.company || "会社名未入力"}</b><small>{record.job.position || "職種未入力"} · {new Date(record.updatedAt).toLocaleDateString("ja-JP")}</small></div><i>{record.isDemo ? "SAMPLE" : "JOB CHECK"}</i><strong>→</strong></button>)}</div> : <EmptyPanel title="まだ分析履歴がありません" text="求人票を1件追加すると、ここから続きを開けます。" action="最初の求人を分析" onAction={onNew} />}</section>
      <aside className="dashboard-side"><section><div className="panel-head"><div><small>NEXT INTERVIEW</small><h2>次の面接</h2></div><button onClick={() => onGo("interviews")}>管理 →</button></div>{interviews[0] ? <button className="next-interview" onClick={() => onOpen(interviews[0])}><span>{new Date(interviews[0].interviewDate).toLocaleDateString("ja-JP", { month: "short", day: "numeric" })}</span><div><b>{interviews[0].job.company}</b><small>{interviews[0].job.position}</small></div></button> : <p className="quiet-empty">面接日を追加すると、次に準備する求人をここに表示します。</p>}</section><section className="quick-actions"><small>そのほか</small><button onClick={() => onGo("compare")}><span>↔</span><div><b>2つの求人を比較</b><small>保存した記録から選択</small></div></button><button onClick={() => onGo("settings")}><span>⚙</span><div><b>データ管理</b><small>バックアップ、復元、設定</small></div></button></section></aside></div>
  </div>;
}

function EmptyPanel({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return <div className="empty-panel"><span>◇</span><h3>{title}</h3><p>{text}</p><button onClick={onAction}>{action} →</button></div>;
}

function HomeView({ inputMode, setInputMode, text, setText, url, setUrl, imageName, imageUrl, fileInput, handleImage, startReview, startDemo, aiLoading, aiError, researchStage }: {
  inputMode: InputMode; setInputMode: (mode: InputMode) => void; text: string; setText: (value: string) => void; url: string; setUrl: (value: string) => void;
  imageName: string; imageUrl: string; fileInput: React.RefObject<HTMLInputElement | null>; handleImage: (files: FileList | null) => void; startReview: () => void; startDemo: () => void; aiLoading: boolean; aiError: string; researchStage: number;
}) {
  const ready = inputMode === "text" ? Boolean(text.trim()) : inputMode === "url" ? Boolean(url.trim()) : Boolean(imageName);
  const stages = ["求人情報を読み取る", "AIが6つのソースを並列検索", "企業と証拠リンクをクロスチェック", "応募判断と面接質問を生成"];
  return <div className="view home-view graduate-home"><header className="graduate-hero"><div><p className="graduate-kicker"><span>無料</span> BLACK RISK SCAN × OFFER DUE DILIGENCE</p><h1>その求人、<br /><em>ブラックのサイン</em>も<br />入社後の現実も。</h1><p>求人票を入れるだけ。AIが危険信号を見つけ、会社の公開情報まで反対調査。給与・時間・契約条件を、内定承諾前に確認できる形へ変換します。</p><div className="graduate-proof"><span>✓ ブラックリスクを検知</span><span>✓ 公開情報と照らし合わせ</span><span>✓ 入社前の確認項目を自動作成</span></div></div><aside className="graduate-example"><small>たとえば、こんな見落としを発見</small><article className="attention"><span>!</span><div><b>「残業少なめ」だけでは判断できません</b><p>固定残業45時間分が給与に含まれています。</p></div></article><article><span>?</span><div><b>試用期間の条件が書かれていません</b><p>給与や雇用条件が変わらないか確認が必要です。</p></div></article><button onClick={startDemo}>完全版X-RAYを見る <span>→</span></button></aside></header>
    <section className="graduate-start"><div className="graduate-start-heading"><span>01</span><div><h2>調べたい求人を入れてください</h2><p>会社名だけでも始められます。分かる情報だけで大丈夫です。</p></div></div><div className="scan-methods graduate-methods"><button className={inputMode === "text" ? "active" : ""} onClick={() => setInputMode("text")}><span>▤</span><div><b>文章を貼る</b><small>会社名だけでもOK</small></div></button><button className={inputMode === "url" ? "active" : ""} onClick={() => setInputMode("url")}><span>↗</span><div><b>求人URL</b><small>ページを読み取る</small></div></button><button className={inputMode === "image" ? "active" : ""} onClick={() => setInputMode("image")}><span>▣</span><div><b>画像・写真</b><small>スクリーンショット対応</small></div></button></div>
      <div className="simple-input-card investigation-card graduate-input-card"><div className="card-heading"><div><small>求人情報</small><h2>{inputMode === "text" ? "会社名や求人票の文章を貼り付ける" : inputMode === "url" ? "求人ページのURLを貼り付ける" : "求人票の画像を選ぶ"}</h2></div><span className="secure-badge">約30秒</span></div>
        {inputMode === "text" ? <div className="textarea-wrap"><textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="例：株式会社○○の営業職について調べて\n\n会社名だけ、または求人票の文章をそのまま貼り付けてもOKです。" /><span>{text.length.toLocaleString()} 文字</span></div> : inputMode === "url" ? <div className="url-input-wrap"><span>URL</span><input type="url" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && ready && !aiLoading) startReview(); }} placeholder="https://example.com/jobs/123" autoCapitalize="none" autoCorrect="off" /><small>求人詳細ページを入れるだけで、内容の読み取りと会社調査を続けて行います。</small></div> : <button className="image-drop" onClick={() => fileInput.current?.click()}><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onChange={(event) => handleImage(event.target.files)} />{imageUrl ? <img src={imageUrl} alt="選択した求人票" /> : <span className="camera-icon">▣</span>}<strong>{imageName || "求人票を撮影・画像から選択"}</strong><small>{imageName ? "この画像を読み取って調査します" : "PNG / JPG / WEBP"}</small></button>}
        {aiError && !aiLoading && <div className="investigation-error"><span>!</span><div><b>調査を完了できませんでした</b><p>{aiError}</p></div></div>}
        {aiLoading && <div className="graduate-research-progress"><span className="loading-dot" /><div><b>{stages[researchStage]}</b><p>しょくばらぼ、GビズINFO、東京都オープンデータとWebを同時に確認中です。</p></div></div>}
        <div className="ai-privacy-note"><b>安心して使うために</b><span>氏名・住所など、求人調査に不要な個人情報は入力しないでください。</span></div>
        <button className={`primary-button scan-submit ${aiLoading ? "is-loading" : ""}`} disabled={!ready || aiLoading} onClick={startReview}>{aiLoading ? <><i className="loading-dot" />この求人を調べています…</> : <>この求人の注意点を調べる<span>→</span></>}</button></div><div className="graduate-steps"><article><span>1</span><div><b>求人票を読み取る</b><small>給与・残業・休日などを整理</small></div></article><i>→</i><article><span>2</span><div><b>会社の裏側まで調べる</b><small>公式・公的な公開情報を優先</small></div></article><i>→</i><article><span>3</span><div><b>次に聞くことが分かる</b><small>面接で使える質問を作成</small></div></article></div>
    </section>
  </div>;
}

function Progress({ current }: { current: number }) {
  return <div className="progress simple-progress" aria-label={`3ステップ中${current}ステップ目`}>{["求人票", "確認", "結果"].map((label, index) => <div key={label} className={index + 1 <= current ? "done" : ""}><span>{index + 1 < current ? "✓" : index + 1}</span><b>{label}</b></div>)}</div>;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function ReviewView({ job, setJob, imageUrl, inputMode, onBack, onNext, aiAnalysis, aiError, sourceUrl }: { job: JobData; setJob: (job: JobData) => void; imageUrl: string; inputMode: InputMode; onBack: () => void; onNext: (match?: CompanyMatch) => void; aiAnalysis?: AiAnalysis; aiError: string; sourceUrl: string }) {
  const keyFields: { key: keyof Omit<JobData, "claims">; label: string; placeholder: string; required?: boolean }[] = [{ key: "company", label: "会社名", placeholder: "株式会社○○", required: true }, { key: "salary", label: "給与", placeholder: "例：月給30万円〜" }, { key: "fixedOvertime", label: "固定残業代", placeholder: "記載がなければ空欄" }, { key: "holidays", label: "年間休日", placeholder: "例：年間休日120日" }];
  const detailFields: { key: keyof Omit<JobData, "claims">; label: string; placeholder: string }[] = [{ key: "position", label: "職種", placeholder: "例：営業職" }, { key: "workingHours", label: "勤務時間", placeholder: "例：9:00〜18:00" }, { key: "location", label: "勤務地", placeholder: "記載なし" }, { key: "employment", label: "雇用形態", placeholder: "例：正社員" }, { key: "benefits", label: "福利厚生", placeholder: "記載なし" }, { key: "description", label: "仕事内容", placeholder: "記載なし" }];
  const [candidates, setCandidates] = useState<CompanyMatch[]>([]);
  const [selectedCorporateNumber, setSelectedCorporateNumber] = useState("");
  const [companyLoading, setCompanyLoading] = useState(false);
  const [companyLookupMessage, setCompanyLookupMessage] = useState("");
  const update = (key: keyof Omit<JobData, "claims">, value: string) => setJob({ ...job, [key]: value });
  const recognized = keyFields.filter((field) => Boolean(job[field.key])).length;

  useEffect(() => {
    if (!job.company.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCompanyLoading(true);
      setCompanyLookupMessage("");
      try {
        const params = new URLSearchParams({ name: job.company, location: job.location });
        const response = await fetch(`/api/company?${params}`, { signal: controller.signal });
        const payload = await response.json() as { candidates?: CompanyMatch[]; message?: string };
        const next = Array.isArray(payload.candidates) ? payload.candidates.map((candidate) => ({ ...candidate, metrics: normalizePublicMetrics(candidate.metrics) })) : [];
        setCandidates(next);
        setSelectedCorporateNumber(next.length === 1 ? next[0].corporateNumber : "");
        setCompanyLookupMessage(payload.message || (next.length ? "求人票の会社と同じ法人を選んでください。" : "一致する法人を確認できませんでした。"));
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") setCompanyLookupMessage("法人検索を完了できませんでした。未照合のまま続行できます。");
      } finally { if (!controller.signal.aborted) setCompanyLoading(false); }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [job.company, job.location]);

  const selectedCompany = candidates.find((candidate) => candidate.corporateNumber === selectedCorporateNumber);
  const gbizSearchUrl = `https://info.gbiz.go.jp/hojin/Top?name=${encodeURIComponent(job.company)}`;
  return <div className="view guided-review"><Progress current={2} /><header className="view-header compact-header"><div><p className="kicker"><span /> CHECK ONLY WHAT MATTERS</p><h1>重要なところだけ、<br />確認してください。</h1><p>{recognized} / 4項目を確認できました。分からない項目は空欄のまま進めます。</p></div></header>
    {aiAnalysis ? <div className="ai-result success"><span>AI</span><div><b>AIで解析しました</b><small>{aiAnalysis.summary || `求人票から${recognized}件の重要項目を抽出しました。`} · 抽出確度 {aiAnalysis.confidence}%</small>{sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">取得した求人ページを開く ↗</a>}</div></div> : aiError ? <div className="ai-result error"><span>!</span><div><b>AI解析を完了できませんでした</b><small>{aiError} 手入力してレポートを作成できます。</small></div></div> : null}
    <div className={`review-layout ${inputMode === "image" ? "with-image" : ""}`}>{inputMode === "image" && <aside className="source-preview">{imageUrl ? <img src={imageUrl} alt="求人票原画像" /> : <div>画像なし</div>}<span>入力時に画像を見ながら確認できます</span></aside>}<section className="form-card guided-form"><div className="key-field-list">{keyFields.map((field) => <label key={field.key} className={!job[field.key] ? "needs-input" : "recognized-field"}><span><i>{job[field.key] ? "✓" : "!"}</i>{field.label}{field.required && <b>必須</b>}</span><input value={String(job[field.key])} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} /><small>{job[field.key] ? "確認できました" : field.required ? "レポート作成に必要です" : "分からなければ空欄でOK"}</small></label>)}</div>
      <section className="company-match-step"><div className="company-match-title"><span>STEP 2</span><div><h2>雇用する法人を確認</h2><p>同じ名前やブランド名の取り違えを防ぎます。</p></div>{companyLoading && <i className="loading-dot" />}</div>
        {candidates.length > 0 ? <div className="company-candidates">{candidates.map((candidate) => <label key={candidate.corporateNumber} className={selectedCorporateNumber === candidate.corporateNumber ? "selected" : ""}><input type="radio" name="company-candidate" checked={selectedCorporateNumber === candidate.corporateNumber} onChange={() => setSelectedCorporateNumber(candidate.corporateNumber)} /><span><b>{candidate.name}</b><small>{candidate.location || "所在地未公開"}</small><em>法人番号 {candidate.corporateNumber} · {candidate.metrics.length}件の職場データ</em></span><strong>{selectedCorporateNumber === candidate.corporateNumber ? "確認中" : "選択"}</strong></label>)}</div> : <div className="company-lookup-empty"><b>{companyLoading ? "GビズINFOで検索中…" : "法人候補はまだ確定していません"}</b><p>{companyLookupMessage || "会社名を入力すると、公開法人情報を探します。"}</p>{!companyLoading && <a href={gbizSearchUrl} target="_blank" rel="noreferrer">GビズINFOで直接確認 ↗</a>}</div>}
        <p className="match-policy">※ 候補を選ばない場合は「未照合」として保存し、他社のデータは使いません。</p>
      </section>
      <details className="advanced-fields"><summary>その他の内容を確認する <span>＋</span></summary><div className="form-grid">{detailFields.map((field) => <label key={field.key}><span>{field.label}</span><input value={String(job[field.key])} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} /></label>)}</div><label className="claims-input"><span>求人票の表現</span><input value={job.claims.join("、")} onChange={(event) => setJob({ ...job, claims: event.target.value.split(/[,、]/).map((value) => value.trim()).filter(Boolean) })} placeholder="例：残業少なめ、長く働ける" /></label></details><div className="form-actions"><button className="secondary-button" onClick={onBack}>← 戻る</button><button className="primary-button" disabled={!job.company || companyLoading} onClick={() => onNext(selectedCompany)}>{selectedCompany ? "この法人でX-RAYを作る" : "未照合のままX-RAYを作る"} <span>→</span></button></div></section></div>
  </div>;
}

function ReportView({ job, isDemo, onQuestions, onHistory, copy, copied, record, onUpdate, onNew, companyMatch, publicMetrics }: { job: JobData; isDemo: boolean; tab: ReportTab; setTab: (tab: ReportTab) => void; onQuestions: () => void; onHistory: () => void; copy: (value: string) => void; copied: string; record?: SavedAnalysis; onUpdate: (id: string, changes: Partial<SavedAnalysis>) => void; onNew: () => void; companyMatch?: CompanyMatch; publicMetrics: PublicMetric[] }) {
  const checks = buildChecks(job, isDemo, record?.aiAnalysis, publicMetrics);
  const questions = (record?.questions?.length ? record.questions : defaultQuestions(job)).slice(0, 5);
  const questionReason = (question: string, index: number) => record?.aiAnalysis?.insights.find((insight) => insight.question === question)?.reason || (index === 0 && job.fixedOvertime ? "固定残業代の記載があるため" : index === 1 ? "求人票だけでは部署単位の実態が分からないため" : "入社後のミスマッチを減らすため");
  const research = record?.aiAnalysis?.research;
  const researchCount = record?.aiAnalysis?.research?.findings.length || 0;
  const hasResearchEvidence = Boolean(research && (research.findings.length || research.sources.length));
  const hasPublic = publicMetrics.some((metric) => metric.status === "published");
  const conditions = [
    { label: "給与", value: job.salary }, { label: "固定残業代", value: job.fixedOvertime },
    { label: "勤務時間", value: job.workingHours }, { label: "年間休日", value: job.holidays },
    { label: "勤務地", value: job.location }, { label: "雇用形態", value: job.employment },
    { label: "福利厚生", value: job.benefits },
  ];
  const knownCount = conditions.filter((item) => item.value).length;
  const missingCount = conditions.length - knownCount;
  const attentionCount = checks.filter((item) => item.tone === "yellow").length;
  const priorityChecks = [...checks.filter((item) => item.tone === "yellow"), ...checks.filter((item) => item.tone === "gray"), ...checks.filter((item) => item.tone === "green")].slice(0, 3);
  const monthlySalary = parseMonthlySalary(job.salary);
  const fixedOvertimeHours = Number(job.fixedOvertime.match(/(\d+(?:\.\d+)?)\s*時間/)?.[1] || 0);
  const estimatedMonthlyHours = fixedOvertimeHours ? 160 + fixedOvertimeHours : 160;
  const estimatedHourlyPay = monthlySalary ? Math.round(monthlySalary / estimatedMonthlyHours) : null;
  const annualSalaryFloor = monthlySalary ? monthlySalary * 12 : null;
  const annualHolidayDays = Number(job.holidays.match(/(\d{2,3})/)?.[1] || 0) || null;
  const overtimeMetric = publicMetrics.find((metric) => metric.key === "overtime");
  const paidLeaveMetric = publicMetrics.find((metric) => metric.key === "paid_leave");
  const tenureMetric = publicMetrics.find((metric) => metric.key === "tenure");
  const trialPeriodMissing = Boolean(record?.aiAnalysis?.insights.some((insight) => /試用期間/.test(insight.title) && insight.severity === "missing"));
  const transparencyDimensions = [
    { label: "給与", score: job.salary ? job.fixedOvertime && !/[円万]/.test(job.fixedOvertime) ? 65 : 90 : 20, note: job.salary ? "金額の記載あり" : "金額未確認" },
    { label: "労働時間", score: Math.min(100, (job.workingHours ? 55 : 20) + (overtimeMetric ? 35 : 0)), note: overtimeMetric ? "公開値と比較" : "部署データなし" },
    { label: "休日", score: job.holidays ? 90 : 25, note: job.holidays || "年間休日未確認" },
    { label: "雇用条件", score: Math.max(25, (job.employment ? 75 : 35) - (trialPeriodMissing ? 20 : 0)), note: trialPeriodMissing ? "試用期間が不明" : job.employment || "雇用形態未確認" },
    { label: "外部証拠", score: Math.min(100, (research?.sources.length || 0) * 25), note: research?.sources.length ? `${research.sources.length}件のリンク` : "照合できる情報なし" },
  ];
  const transparencyScore = Math.round(transparencyDimensions.reduce((sum, item) => sum + item.score, 0) / transparencyDimensions.length);
  const claimEvidenceRows = [
    job.claims.some((claim) => claim.includes("残業")) ? { claim: "「残業少なめ」", evidence: overtimeMetric ? `会社全体 月${overtimeMetric.value}` : "比較できる公開値なし", status: overtimeMetric ? "attention" : "unknown", verdict: overtimeMetric ? "部署単位の実態を確認" : "根拠不足" } : null,
    job.claims.some((claim) => claim.includes("有給")) ? { claim: "「有給を取得しやすい」", evidence: paidLeaveMetric ? `取得率 ${paidLeaveMetric.value}` : "比較できる公開値なし", status: paidLeaveMetric ? "support" : "unknown", verdict: paidLeaveMetric ? "公開値が表現を一部支持" : "根拠不足" } : null,
    job.claims.some((claim) => claim.includes("長く")) ? { claim: "「長く働ける環境」", evidence: tenureMetric ? `平均勤続 ${tenureMetric.value}` : "部署単位の定着情報なし", status: tenureMetric ? "support" : "unknown", verdict: tenureMetric ? "会社全体の傾向は確認" : "面接で確認" } : null,
    job.fixedOvertime ? { claim: job.salary || "給与条件", evidence: `固定残業 ${job.fixedOvertime}`, status: "attention", verdict: "基本給との内訳を確認" } : null,
  ].filter((item): item is { claim: string; evidence: string; status: string; verdict: string } => Boolean(item));
  const sourceText = record?.sourceText || "";
  const dueDiligenceChecks: Array<{ label: string; value: string; status: "clear" | "attention" | "unknown" }> = [
    { label: "雇用法人", value: companyMatch ? `法人番号 ${companyMatch.corporateNumber}` : job.company ? "会社名のみ確認" : "未確認", status: companyMatch ? "clear" : "unknown" },
    { label: "仕事内容", value: job.description || "記載なし", status: job.description ? "clear" : "unknown" },
    { label: "業務の変更範囲", value: /業務.*変更|変更の範囲/.test(sourceText) ? "記載あり" : "記載なし", status: /業務.*変更|変更の範囲/.test(sourceText) ? "clear" : "unknown" },
    { label: "雇用形態・契約", value: job.employment || "未確認", status: job.employment ? "clear" : "unknown" },
    { label: "試用期間", value: /試用期間/.test(sourceText) && !trialPeriodMissing ? "記載あり" : "条件未確認", status: trialPeriodMissing ? "attention" : /試用期間/.test(sourceText) ? "clear" : "unknown" },
    { label: "勤務地", value: job.location || "未確認", status: job.location ? "clear" : "unknown" },
    { label: "転勤・勤務地変更", value: /転勤|勤務地.*変更|就業場所.*変更/.test(sourceText) ? "記載あり" : "記載なし", status: /転勤|勤務地.*変更|就業場所.*変更/.test(sourceText) ? "clear" : "unknown" },
    { label: "勤務・休憩時間", value: job.workingHours || "未確認", status: job.workingHours ? "clear" : "unknown" },
    { label: "残業・固定残業", value: job.fixedOvertime || (overtimeMetric ? `公開値 ${overtimeMetric.value}` : "未確認"), status: job.fixedOvertime && !/[円万]/.test(job.fixedOvertime) ? "attention" : job.fixedOvertime || overtimeMetric ? "clear" : "unknown" },
    { label: "休日", value: job.holidays || "未確認", status: job.holidays ? "clear" : "unknown" },
    { label: "賃金の内訳", value: job.salary || "未確認", status: job.salary && (!job.fixedOvertime || /[円万]/.test(job.fixedOvertime)) ? "clear" : job.salary ? "attention" : "unknown" },
    { label: "社会保険", value: /社会保険|健康保険|厚生年金|雇用保険/.test(job.benefits) ? "記載あり" : "記載なし", status: /社会保険|健康保険|厚生年金|雇用保険/.test(job.benefits) ? "clear" : "unknown" },
  ];
  const xrayInput = (sourceText || jobToText(job)).trim();
  const xrayLines = xrayInput.split(/\n+/).map((line) => line.trim()).filter(Boolean).slice(0, 18).map((line) => {
    const matchedInsight = record?.aiAnalysis?.insights.find((insight) => insight.evidence.length > 4 && (line.includes(insight.evidence) || insight.evidence.includes(line)));
    if (matchedInsight?.severity === "attention" || /固定残業|みなし残業|残業.*含/.test(line)) return { line, tone: "attention", label: "RISK SIGNAL", note: matchedInsight?.reason || "給与や実際の労働時間への影響を確認する必要があります。" };
    if (job.claims.some((claim) => line.includes(claim)) || /残業少なめ|働きやすい|長く働ける|若手が活躍|女性が活躍/.test(line)) return { line, tone: "claim", label: "CLAIM", note: "定性的な表現です。公開値や配属部署の実態と照合してください。" };
    if (/月給|年収|時給|年間休日|勤務時間|就業時間|正社員|契約社員|勤務地/.test(line)) return { line, tone: "clear", label: "STATED FACT", note: "求人票に具体的な条件として記載されています。労働条件通知書でも確認してください。" };
    return { line, tone: "neutral", label: "SOURCE TEXT", note: "求人票から読み取った原文です。" };
  });
  const [selectedXrayLine, setSelectedXrayLine] = useState(0);
  const activeXrayIndex = Math.min(selectedXrayLine, Math.max(0, xrayLines.length - 1));
  const activeXrayLine = xrayLines[activeXrayIndex];
  const ddClearCount = dueDiligenceChecks.filter((item) => item.status === "clear").length;
  const ddAttentionCount = dueDiligenceChecks.filter((item) => item.status === "attention").length;
  const reviewedChecks = new Set(record?.reviewedChecks || []);
  const manuallyReviewedCount = dueDiligenceChecks.filter((item) => item.status !== "clear" && reviewedChecks.has(item.label)).length;
  const resolvedCheckCount = ddClearCount + manuallyReviewedCount;
  const gateProgress = Math.round(resolvedCheckCount / dueDiligenceChecks.length * 100);
  const gateStatus = resolvedCheckCount === dueDiligenceChecks.length ? "READY" : resolvedCheckCount >= 9 ? "CHECK" : "HOLD";
  const toggleReviewedCheck = (label: string) => {
    if (!record) return;
    const next = reviewedChecks.has(label) ? (record.reviewedChecks || []).filter((item) => item !== label) : [...(record.reviewedChecks || []), label];
    onUpdate(record.id, { reviewedChecks: next });
  };
  const unsupportedClaims = claimEvidenceRows.filter((item) => item.status !== "support").length;
  const blackRiskScore = Math.min(100, Math.round(
    attentionCount * 12
    + Math.min(missingCount * 5, 20)
    + (fixedOvertimeHours >= 40 ? 22 : fixedOvertimeHours >= 20 ? 10 : 0)
    + (trialPeriodMissing ? 8 : 0)
    + Math.min(unsupportedClaims * 4, 12)
    + (!hasResearchEvidence ? 6 : 0)
  ));
  const blackRiskLevel = blackRiskScore >= 70 ? "HIGH" : blackRiskScore >= 40 ? "WATCH" : "LOW";
  const blackRiskLabel = blackRiskScore >= 70 ? "強い危険信号あり" : blackRiskScore >= 40 ? "注意して確認" : "大きな信号は少ない";
  const reportCode = (record?.id || "live-scan").replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase().padStart(8, "0");
  const analysisConfidence = record?.aiAnalysis?.confidence || 0;
  const verdictTone = attentionCount ? "attention" : missingCount ? "incomplete" : "clear";
  const verdictTitle = attentionCount
    ? `応募前に${attentionCount}件、優先して確認してください`
    : missingCount
    ? `${missingCount}項目が未確認です。面接で補えば判断できます`
    : "主要な求人条件を確認できました";
  const verdictText = record?.aiAnalysis?.summary || "求人情報と公開情報を整理し、確認が必要な点を抽出しました。";
  return <div className="view report-view graduate-report"><div className="report-company graduate-report-company"><div><span className="report-mark">X</span><div><small>ブラックリスク × 入社前デューデリジェンス</small><h1>{job.company || "企業名未入力"}</h1><p>{job.position || "職種未入力"} · {job.employment || "雇用形態未入力"}</p></div></div><div className="report-company-actions"><button className="history-return-button" onClick={onHistory}>← 分析履歴</button>{record && <button className={record.favorite ? "fav active" : "fav"} onClick={() => onUpdate(record.id, { favorite: !record.favorite })}>{record.favorite ? "★ お気に入り" : "☆ お気に入り"}</button>}<button className="new-scan-button" onClick={onNew}>別の求人を調べる</button></div></div>
    <section className="investigation-hero" aria-label="AI調査サマリー">
      <div className="investigation-scanline" />
      <header><span><i /> INVESTIGATION COMPLETE</span><small>REPORT #{reportCode}</small></header>
      <div className="investigation-main"><div><small>JOB X-RAY / TARGET ENTITY</small><h2>{job.company || "企業名未入力"}</h2><p>{job.position || "職種未入力"} <span>/</span> {job.location || "勤務地未確認"}</p></div><div className={`investigation-signal ${blackRiskLevel.toLowerCase()}`}><span>{blackRiskLevel}</span><b>{blackRiskScore}</b><small>RISK SIGNAL</small></div></div>
      <div className="investigation-metrics"><div><small>ATTENTION</small><b>{String(attentionCount).padStart(2, "0")}</b><span>優先確認</span></div><div><small>MISSING</small><b>{String(missingCount).padStart(2, "0")}</b><span>情報不足</span></div><div><small>VERIFIED</small><b>{String(research?.sources.length || 0).padStart(2, "0")}</b><span>証拠リンク</span></div><div><small>ENTITY</small><b>{companyMatch ? "MATCH" : "OPEN"}</b><span>{companyMatch ? "法人照合済み" : "照合待ち"}</span></div><div><small>AI CONFIDENCE</small><b>{analysisConfidence || "—"}{analysisConfidence ? "%" : ""}</b><span>解析信頼度</span></div></div>
      <footer><span>求人票</span><i className="complete" /><span>条件抽出</span><i className="complete" /><span>法人照合</span><i className={companyMatch ? "complete" : "pending"} /><span>公開情報</span><i className={hasResearchEvidence ? "complete" : "pending"} /><strong>REPORT READY</strong></footer>
    </section>
    <section className={`graduate-verdict ${verdictTone}`}><div className="graduate-verdict-icon">{attentionCount ? "!" : missingCount ? "?" : "✓"}</div><div><small>BLACK RISK FLASH REPORT</small><h2>{verdictTitle}</h2><p>{verdictText}</p><div className="graduate-verdict-facts"><span><b>{attentionCount}</b> 要確認</span><span><b>{missingCount}</b> 未確認</span><span><b>{researchCount}</b> 外部情報</span></div></div></section>
    {isDemo && <div className="graduate-demo-banner"><b>完成レポートの表示サンプル</b><span>会社名、法人番号、会社の職場数値はすべて架空です。画面の機能と情報の見せ方を確認するためのデータです。</span></div>}

    <section className="xray-intelligence">
      <header className="xray-intelligence-head"><div><small>X-RAY 360°</small><h2>危険信号を暴き、入社条件を確かめる。</h2></div><p>強い表現でリスクを見逃さず、公開証拠と求人条件で冷静に検証します。スコアは企業の断定ではなく、確認の優先度です。</p></header>
      <div className="dual-engine-strip">
        <section className={`black-risk-engine ${blackRiskLevel.toLowerCase()}`}><div><small>BLACK RISK SIGNAL</small><strong>{blackRiskLevel}</strong></div><b>{blackRiskScore}<span>/100</span></b><p>{blackRiskLabel}<small>高いほど、応募前に確認すべき信号が多い</small></p></section>
        <section className="dd-engine"><div><small>OFFER DUE DILIGENCE</small><strong>{ddClearCount}/{dueDiligenceChecks.length}</strong></div><b>{Math.round(ddClearCount / dueDiligenceChecks.length * 100)}<span>%</span></b><p>入社条件の確認度<small>{ddAttentionCount ? `${ddAttentionCount}項目は記載があっても要注意` : "重大な矛盾は未検出"}</small></p></section>
      </div>
      <section className="document-xray"><header><div><small>LIVE DOCUMENT X-RAY</small><h3>{sourceText ? "求人票の原文を透視する" : "求人票から抽出した条件を透視する"}</h3></div><div className="xray-legend"><span className="attention">危険信号</span><span className="claim">宣伝表現</span><span className="clear">明確な条件</span></div></header><div className="document-xray-grid"><div className="xray-document" aria-label="求人票の解析行">{xrayLines.length ? xrayLines.map((item, index) => <button type="button" className={`${item.tone} ${activeXrayIndex === index ? "active" : ""}`} key={`${item.line}-${index}`} onClick={() => setSelectedXrayLine(index)}><span>{String(index + 1).padStart(2, "0")}</span><b>{item.line}</b><i /></button>) : <p>解析できる求人票テキストがありません。</p>}</div><aside className={activeXrayLine?.tone || "neutral"}><small>SELECTED SIGNAL</small><strong>{activeXrayLine?.label || "NO SIGNAL"}</strong><p>{activeXrayLine?.note || "求人票の行を選ぶと、AIの読み取り理由を表示します。"}</p>{activeXrayLine && <blockquote>{activeXrayLine.line}</blockquote>}<span>行をタップして解析ポイントを切り替え</span></aside></div></section>
      <div className="xray-overview">
        <section className="transparency-fingerprint"><div className="fingerprint-score"><span><b>{transparencyScore}</b><small>/ 100</small></span><div><small>求人透明度</small><b>{transparencyScore >= 80 ? "情報が比較的明確" : transparencyScore >= 55 ? "確認すれば判断できる" : "情報不足が多い"}</b></div></div><div className="fingerprint-bars">{transparencyDimensions.map((item) => <div key={item.label}><header><b>{item.label}</b><span>{item.score}</span></header><i><span style={{ width: `${item.score}%` }} /></i><small>{item.note}</small></div>)}</div></section>
        <section className="work-reality"><div className="work-reality-head"><small>WORK REALITY SIMULATOR</small><h3>数字に直すと、こう見える。</h3></div><div className="reality-grid"><div><small>月給</small><b>{monthlySalary ? `¥${monthlySalary.toLocaleString("ja-JP")}` : "算出不可"}</b><span>求人票ベース</span></div><div className={fixedOvertimeHours >= 40 ? "attention" : ""}><small>固定残業</small><b>{fixedOvertimeHours ? `${fixedOvertimeHours}h` : "記載なし"}</b><span>月あたり</span></div><div><small>想定月間時間</small><b>{monthlySalary ? `${estimatedMonthlyHours}h` : "算出不可"}</b><span>所定160hとして試算</span></div><div><small>実質時給目安</small><b>{estimatedHourlyPay ? `¥${estimatedHourlyPay.toLocaleString("ja-JP")}` : "算出不可"}</b><span>固定残業を全て働いた場合</span></div><div><small>年収下限目安</small><b>{annualSalaryFloor ? `¥${Math.round(annualSalaryFloor / 10000).toLocaleString("ja-JP")}万` : "算出不可"}</b><span>賞与を含まない</span></div><div><small>年間休日</small><b>{annualHolidayDays ? `${annualHolidayDays}日` : "未確認"}</b><span>求人票ベース</span></div></div><p>※ 求人票から機械的に換算した比較用の目安です。実際の手取り・労働時間を保証するものではありません。</p></section>
      </div>
      <section className="claim-evidence-board"><header><div><small>CLAIM vs EVIDENCE</small><h3>求人票の主張と、外部情報を照合</h3></div><span>{claimEvidenceRows.length} SIGNALS</span></header><div className="claim-evidence-table"><div className="claim-evidence-row table-head"><span>求人票の表現</span><span>確認できた情報</span><span>判定</span></div>{claimEvidenceRows.length ? claimEvidenceRows.map((item) => <div className={`claim-evidence-row ${item.status}`} key={`${item.claim}-${item.evidence}`}><b>{item.claim}</b><span>{item.evidence}</span><strong>{item.status === "support" ? "✓ " : item.status === "attention" ? "! " : "— "}{item.verdict}</strong></div>) : <div className="claim-evidence-empty">比較できる宣伝表現や公開データがまだありません。</div>}</div></section>
      {research?.sources.length ? <EvidenceConstellation research={research} company={companyMatch?.name || job.company} /> : null}
      <section className="due-diligence-board"><header><div><small>12-POINT OFFER DD</small><h3>内定承諾前に、書面で確認する条件</h3></div><span><b>{ddClearCount}</b> 確認済み · <b>{dueDiligenceChecks.length - ddClearCount}</b> 要確認</span></header><div className="dd-check-grid">{dueDiligenceChecks.map((item, index) => <article className={item.status} key={item.label}><span>{String(index + 1).padStart(2, "0")}</span><div><b>{item.label}</b><small>{item.value}</small></div><strong>{item.status === "clear" ? "確認" : item.status === "attention" ? "注意" : "未確認"}</strong></article>)}</div><footer>求人票に書かれていない項目は違反と断定せず、面接・労働条件通知書で確認する項目として扱います。</footer></section>
      <section className={`offer-gate ${gateStatus.toLowerCase()}`}><div className="offer-gate-status"><small>OFFER DECISION GATE</small><strong>{gateStatus}</strong><p>{gateStatus === "READY" ? "主要条件の確認が完了しました。最終判断に進める状態です。" : gateStatus === "CHECK" ? "あと少しです。残る条件を書面または面接で確認してください。" : `未確認の条件が${dueDiligenceChecks.length - resolvedCheckCount}件あります。承諾前に確認を進めてください。`}</p><div><i><span style={{ width: `${gateProgress}%` }} /></i><b>{gateProgress}% READY</b></div></div><div className="offer-gate-checks">{dueDiligenceChecks.map((item) => { const resolved = item.status === "clear" || reviewedChecks.has(item.label); return <button type="button" key={item.label} className={`${item.status} ${resolved ? "resolved" : ""}`} disabled={!record || item.status === "clear"} onClick={() => toggleReviewedCheck(item.label)}><span>{resolved ? "✓" : item.status === "attention" ? "!" : "·"}</span><div><b>{item.label}</b><small>{item.status === "clear" ? "求人票・公開情報で確認" : reviewedChecks.has(item.label) ? "自分で確認済みに設定" : "確認したらタップ"}</small></div></button>; })}</div><footer><button type="button" onClick={() => window.print()}>調査レポートを印刷 / PDF</button><button type="button" className="gate-primary" onClick={onQuestions}>未確認項目を面接で聞く →</button></footer></section>
    </section>

    <div className="graduate-result-layout"><section className="graduate-priority"><div className="graduate-section-heading"><span>01</span><div><h2>見落としやすいポイント</h2><p>重要な順に3つだけ表示しています。</p></div></div><div className="graduate-risk-list">{priorityChecks.map((item, index) => <article key={`${item.title}-${index}`} className={item.tone}><header><span>{item.tone === "yellow" ? "要確認" : item.tone === "green" ? "条件明確" : "情報なし"}</span><small>{item.source}</small></header><h3>{item.title}</h3><p>{item.message}</p><details><summary>なぜ注意が必要？ <span>＋</span></summary><div><b>{item.jobValue}</b><p>{item.dataLabel}: {item.dataValue}</p></div></details></article>)}</div></section>

      <aside className="graduate-next-actions"><div className="graduate-section-heading"><span>02</span><div><h2>面接でこう聞こう</h2><p>そのまま使える質問です。</p></div></div><div className="graduate-question-list">{questions.slice(0, 3).map((question, index) => <article key={question}><span>{index + 1}</span><div><b>{question}</b><small>{questionReason(question, index)}</small></div><button aria-label="質問をコピー" onClick={() => copy(question)}>{copied === question ? "✓" : "コピー"}</button></article>)}</div><button className="primary-button graduate-interview-button" onClick={onQuestions}>面接用に質問を準備する <span>→</span></button></aside></div>

    <details className="graduate-details" open><summary><div><span>03</span><b>求人票の条件を確認</b></div><small>{knownCount}件確認済み・{missingCount}件未確認</small></summary><div className="condition-grid">{conditions.map((item) => <article key={item.label} className={item.value ? "known" : "missing"}><small>{item.label}</small><b>{item.value || "未確認"}</b><span>{item.value ? "求人票に記載" : "面接で確認"}</span></article>)}</div>{job.description && <details className="report-fold"><summary>仕事内容の詳細を見る <span>＋</span></summary><p>{job.description}</p></details>}</details>

    {research && hasResearchEvidence ? <details className="graduate-details"><summary><div><span>04</span><b>会社の公開情報と証拠を見る</b></div><small>{researchCount || research.sources.length}件の外部情報</small></summary><CompanyResearch research={research} companyMatch={companyMatch} />{research.sources.length ? <ReportSources research={research} /> : null}</details> : research ? <section className="graduate-no-evidence"><span>04</span><div><b>今回は照合できる公開情報が見つかりませんでした</b><p>求人票以外の情報で裏付けできなかったため、推測せず、確認が必要な点を面接質問に変えています。</p></div></section> : null}

    <details className="graduate-details"><summary><div><span>＋</span><b>便利な補助ツール</b></div><small>用語解説・給与計算</small></summary><div className="graduate-tools"><LanguageAid job={job} />{job.salary && <section><h3>給与・時間を試算</h3><TimeCalculator job={job} /></section>}{(hasPublic || isDemo) && <section><h3>法人の公開データ</h3><PublicData isDemo={isDemo} companyMatch={companyMatch} metrics={publicMetrics} /></section>}</div></details>

  </div>;
}

function EvidenceConstellation({ research, company }: { research: ResearchResult; company: string }) {
  const kindLabels: Record<ResearchSource["kind"], string> = { official: "公式", public: "公的", news: "報道", other: "Web" };
  const nodes = research.sources.slice(0, 6);
  return <section className="evidence-constellation"><header><div><small>EVIDENCE CONSTELLATION</small><h3>AIがつないだ証拠ネットワーク</h3></div><span><i /> {nodes.length} LIVE SOURCES</span></header><div className="evidence-orbit"><div className="evidence-core"><small>TARGET ENTITY</small><b>{company || "企業名未入力"}</b><span>{research.findings.length} findings verified</span></div><div className="evidence-nodes">{nodes.map((source, index) => <a href={source.url} target="_blank" rel="noreferrer" key={source.url} className={`node-${index + 1}`}><i>{String(index + 1).padStart(2, "0")}</i><div><small>{kindLabels[source.kind]} SOURCE</small><b>{source.title}</b><span>{new URL(source.url).hostname.replace(/^www\./, "")}</span></div><strong>↗</strong></a>)}</div></div><footer>点灯しているノードは、この調査で実際にアクセスを確認できたページです。</footer></section>;
}

function ReportSectionTitle({ number, title, description, aside }: { number: string; title: string; description: string; aside?: React.ReactNode }) {
  return <header className="report-section-title"><span>{number}</span><div><h2>{title}</h2><p>{description}</p></div>{aside && <aside>{aside}</aside>}</header>;
}

function CompanyResearch({ research, companyMatch }: { research: ResearchResult; companyMatch?: CompanyMatch }) {
  const hosts = research.sources.map((source) => new URL(source.url).hostname.replace(/^www\./, ""));
  const trace = [
    { label: "しょくばらぼ", hit: hosts.some((host) => host.includes("shokuba.mhlw.go.jp")) },
    { label: "GビズINFO", hit: hosts.some((host) => host.includes("gbiz.go.jp")) },
    { label: "企業公式", hit: research.sources.some((source) => source.kind === "official") },
    { label: "ニュース", hit: research.sources.some((source) => source.kind === "news") },
    { label: "東京都OD", hit: hosts.some((host) => host.includes("data.metro.tokyo.lg.jp")) },
  ];
  return <section className="report-block company-research-block" id="company-research"><ReportSectionTitle number="03" title="AI自律会社調査" description="AIが求人票の外へ出て、複数のWebソースを検索・照合した結果です。" /><div className="research-trace"><div><small>AGENT TRACE</small><b>{research.sources.length}ページの証拠リンクを確認</b></div>{trace.map((item) => <span key={item.label} className={item.hit ? "hit" : "miss"}><i>{item.hit ? "✓" : "—"}</i>{item.label}<small>{item.hit ? "HIT" : "NO PUBLIC HIT"}</small></span>)}</div><div className="company-research-summary"><div><small>AI RESEARCH SUMMARY</small><b>{research.status === "completed" ? `${research.findings.length}件の外部情報を抽出` : "公開情報が限定的"}</b><p>{research.summary || "公開Web上で確認できた情報を整理しました。"}</p></div>{companyMatch && <aside><small>確認した法人</small><b>{companyMatch.name}</b><span>法人番号 {companyMatch.corporateNumber}</span></aside>}</div>{research.findings.length ? <div className="company-finding-grid">{research.findings.map((finding, index) => <article key={`${finding.sourceUrl}-${index}`}><header><span>{String(index + 1).padStart(2, "0")}</span><small>{finding.category}</small></header><h3>{finding.title}</h3><p>{finding.fact}</p>{finding.whyItMatters && <div><b>求職者にとって</b><span>{finding.whyItMatters}</span></div>}<a href={finding.sourceUrl} target="_blank" rel="noreferrer">{finding.sourceTitle}で証拠を開く ↗</a></article>)}</div> : <div className="company-research-empty"><b>外部ソースでは証拠を十分に確認できませんでした</b><p>求人票の内容をベースに、AIが面接で確認する質問に変換しています。</p></div>}</section>;
}

function ReportSources({ research }: { research: ResearchResult }) {
  const kindLabels: Record<ResearchSource["kind"], string> = { official: "公式", public: "公的資料", news: "報道", other: "参考" };
  return <section className="report-block report-sources-block"><ReportSectionTitle number="05" title="AIが実際に使った情報源" description={`この調査で確認できた${research.sources.length}ページです。固定の情報源一覧ではありません。`} /><div className="source-proof-banner"><span><i /> LIVE WEB RESEARCH COMPLETE</span><b>{research.sources.length} VERIFIED LINKS</b><small>AIの検索結果のうち、アクセスを確認できたURLのみ掲載</small></div><div className="report-source-list">{research.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer"><i>{kindLabels[source.kind]}</i><span><b>{source.title}</b><small>{new URL(source.url).hostname}{source.publishedAt ? ` · ${source.publishedAt}` : ""}</small></span><strong>↗</strong></a>)}</div><footer>AI調査実行日時 {research.checkedAt ? new Date(research.checkedAt).toLocaleString("ja-JP") : "不明"}</footer></section>;
}

type CheckData = { tone: Tone; toneLabel?: string; label: string; title: string; jobValue: string; dataLabel: string; dataValue: string; message: string; question: string; source: string };

function buildChecks(job: JobData, isDemo: boolean, aiAnalysis?: AiAnalysis, publicMetrics: PublicMetric[] = []): CheckData[] {
  const items: CheckData[] = aiAnalysis?.insights.length ? aiAnalysis.insights.map((insight) => ({
    tone: insight.severity === "attention" ? "yellow" : insight.severity === "positive" ? "green" : "gray",
    toneLabel: insight.severity === "attention" ? "要確認" : insight.severity === "positive" ? "記載が明確" : "未記載",
    label: "第1層 · 求人票",
    title: insight.title,
    jobValue: insight.evidence,
    dataLabel: "AIによる整理",
    dataValue: insight.severity === "attention" ? "確認推奨" : insight.severity === "positive" ? "記載あり" : "情報不足",
    message: insight.reason,
    question: insight.question,
    source: "求人票 / AI解析",
  })) : [];
  if (job.fixedOvertime) items.push({ tone: "yellow", label: "求人票チェック", title: "固定残業の内訳", jobValue: job.fixedOvertime, dataLabel: "基本給・固定残業金額", dataValue: "記載内容を要確認", message: "固定残業代の金額、対応時間、超過分の支給方法を確認すると安心です。", question: "固定残業代の金額と、超過分の支給方法を教えていただけますか？", source: "求人票" });
  const overtimeMetric = publicMetrics.find((metric) => metric.key === "overtime");
  if (job.claims.some((claim) => claim.includes("残業少なめ"))) items.push({ tone: overtimeMetric ? "yellow" : "gray", label: "第2層 · 法人公開データ", title: "残業時間", jobValue: "「残業少なめ」", dataLabel: "月平均所定外労働時間", dataValue: overtimeMetric?.value || "未公開", message: overtimeMetric ? "求人は定性表現、公開値は法人全体です。配属部署と繁忙期の実態を確認しましょう。" : "一致する公開値がないため、求人票の表現だけでは判断しません。", question: "配属予定部署の月平均残業時間と、繁忙期の最大値を教えていただけますか？", source: overtimeMetric ? `${overtimeMetric.source} / ${overtimeMetric.year}` : "未公開" });
  const paidLeaveMetric = publicMetrics.find((metric) => metric.key === "paid_leave");
  if (job.claims.some((claim) => claim.includes("有給"))) items.push({ tone: paidLeaveMetric ? "green" : "gray", label: "第2層 · 法人公開データ", title: "有給休暇の取得", jobValue: "「有給を取得しやすい」", dataLabel: "有給休暇取得率", dataValue: paidLeaveMetric?.value || "未公開", message: paidLeaveMetric ? "法人全体の公開値があります。配属予定部署の取得日数は別途確認できます。" : "公開値がないため、「取得しやすい」の口径を面接で確認しましょう。", question: "配属予定部署では、年間で何日程度の有給を取得されていますか？", source: paidLeaveMetric ? `${paidLeaveMetric.source} / ${paidLeaveMetric.year}` : "未公開" });
  if (!job.holidays) items.push({ tone: "gray", label: "求人票チェック", title: "年間休日", jobValue: "求人票に記載なし", dataLabel: "確認できる情報", dataValue: "なし", message: "年間休日の記載がないため、実際の休日数を確認する価値があります。", question: "年間休日と、休日出勤が発生する場合の振替方法を教えていただけますか？", source: "求人票" });
  items.push({ tone: "gray", label: "求人票チェック", title: "配属部署の定着状況", jobValue: job.claims.find((claim) => claim.includes("長く")) ? "「長く働ける」" : "記載なし", dataLabel: "部署単位の定着情報", dataValue: "公開データなし", message: "会社全体の数値があっても、配属部署の状況と同じとは限りません。", question: "このポジションの直近3年間の退職理由で多いものを教えていただけますか？", source: "部署データ未公開" });
  return items.filter((item, index, all) => all.findIndex((candidate) => candidate.title === item.title && candidate.question === item.question) === index).slice(0, 8);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function CheckItem({ tone, toneLabel: customToneLabel, label, title, jobValue, dataLabel, dataValue, message, question, source, copy, copied }: { tone: Tone; toneLabel?: string; label: string; title: string; jobValue: string; dataLabel: string; dataValue: string; message: string; question: string; source: string; copy: (value: string) => void; copied: string }) {
  const toneLabel = customToneLabel || (tone === "green" ? "公開データ上、大きな差なし" : tone === "yellow" ? "面接で確認をおすすめ" : "比較できるデータなし");
  return <article className={`new-check ${tone}`}><div className="check-top"><span className="check-tone"><i />{toneLabel}</span><small>{label}</small></div><h3>{title}</h3><div className="comparison-row"><div><small>求人票</small><b>{jobValue}</b></div><span>→</span><div><small>{dataLabel}</small><b>{dataValue}</b></div></div><p>{message}</p><div className="question-strip"><div><small>面接で聞く</small><b>{question}</b></div><button onClick={() => copy(question)}>{copied === question ? "コピー済み ✓" : "コピー"}</button></div><details><summary>根拠を見る <span>＋</span></summary><div className="evidence-grid"><div><small>求人票原文</small><p>{jobValue}</p></div><div><small>比較情報</small><p>{dataLabel}：{dataValue}</p></div><div><small>SOURCE</small><p>{source}</p></div></div></details></article>;
}

function PublicData({ isDemo, companyMatch, metrics }: { isDemo: boolean; companyMatch?: CompanyMatch; metrics: PublicMetric[] }) {
  return <section className="report-section"><div className="section-title"><div><small>PUBLIC WORKPLACE DATA</small><h2>法人・職場・東京の証拠</h2></div><span>データ値はAIで生成しません</span></div>
    {isDemo && <div className="demo-warning"><b>表示サンプル</b><span>法人名と企業数値は架空です。東京都の労働相談件数は公開資料の実数です。</span></div>}
    {companyMatch ? <article className="entity-passport"><span>✓</span><div><small>LEGAL ENTITY CONFIRMED</small><h3>{companyMatch.name}</h3><p>{companyMatch.location || "所在地未公開"}</p></div><div><small>法人番号</small><b>{companyMatch.corporateNumber}</b><a href={companyMatch.sourceUrl} target="_blank" rel="noreferrer">GビズINFOで確認 ↗</a></div></article> : <div className="public-empty compact"><span>◌</span><h3>法人未照合</h3><p>求人票の会社と法人を特定できなかったため、他社のデータは表示しません。</p></div>}
    {metrics.length ? <div className="public-grid evidence-public-grid">{metrics.map((metric) => <article key={metric.key} className={metric.status === "unpublished" ? "muted" : ""}><span>{metric.label}</span><b>{metric.value}</b><div><small>{metric.year} · {metric.scope}</small><a href={metric.sourceUrl} target="_blank" rel="noreferrer">{metric.source} ↗</a></div><footer><span>取得日 {metric.retrievedAt || "不明"}</span><b>{metric.status === "published" ? "公開値" : "未公開"}</b></footer></article>)}</div> : <div className="data-unpublished"><b>職場数値は未公開</b><p>法人の職場情報が取得できない場合も、推測値は表示しません。</p></div>}
    <section className="tokyo-radar"><div className="tokyo-radar-head"><div><small>TOKYO LABOR SIGNALS · 2025</small><h3>東京で実際に多い労働相談</h3><p>企業の評価ではなく、面接で何を優先して聞くかに使います。</p></div><a href="https://www.sangyo-rodo.metro.tokyo.lg.jp/data/koyou/soudan/r7" target="_blank" rel="noreferrer">東京都データ ↗</a></div><div className="tokyo-signal-list">{tokyoSignals.map((signal) => <article key={signal.rank}><span>{signal.rank}</span><div><b>{signal.label}</b><small>{signal.count}</small></div><p>{signal.question}</p></article>)}</div><footer>SOURCE: 東京都産業労働局「令和7年 東京都の労働相談の状況」 · 2026年6月公表</footer></section>
  </section>;
}

function LanguageAid({ job }: { job: JobData }) {
  const [language, setLanguage] = useState<"easy" | "zh">("easy");
  const rows = [
    job.fixedOvertime && { term: "固定残業代", easy: "給料に、決められた時間分の残業代が先に含まれています。時間数・金額・超過分を確認しましょう。", zh: "工资中已预先包含一定时数的加班费。需要确认包含时数、金额和超出后的支付方式。" },
    job.holidays && { term: "年間休日", easy: "1年間に会社が休みと定める日数です。有給休暇は通常別です。", zh: "指公司规定的年度休息日数，通常不包含带薪年假。" },
    job.employment && { term: "雇用形態", easy: `この求人は「${job.employment}」です。契約期間、更新条件、試用期間を書面で確認しましょう。`, zh: `该职位的雇佣形式是“${job.employment}”。建议书面确认合同期限、续约条件和试用期。` },
  ].filter(Boolean) as Array<{ term: string; easy: string; zh: string }>;
  if (!rows.length) return null;
  return <details className="language-aid"><summary><span>あ</span><div><b>むずかしい求人用語をかんたんに</b><small>やさしい日本語 / 中文</small></div><strong>＋</strong></summary><div className="language-switch"><button className={language === "easy" ? "active" : ""} onClick={() => setLanguage("easy")}>やさしい日本語</button><button className={language === "zh" ? "active" : ""} onClick={() => setLanguage("zh")}>中文</button></div><div className="language-rows">{rows.map((row) => <article key={row.term}><b>{row.term}</b><p>{row[language]}</p></article>)}</div></details>;
}

function TimeCalculator({ job }: { job: JobData }) {
  const parsedSalary = parseMonthlySalary(job.salary);
  const [days, setDays] = useState(21);
  const [hours, setHours] = useState(8);
  const [overtime, setOvertime] = useState(20);
  const fixedHours = Number(job.fixedOvertime.match(/(\d+(?:\.\d+)?)\s*時間/)?.[1] || 0);
  const baseHours = days * hours;
  const scenarios = parsedSalary ? [{ label: "残業 0h", hours: 0 }, { label: `自分の想定 ${overtime}h`, hours: overtime }, ...(fixedHours ? [{ label: `固定残業 ${fixedHours}h相当`, hours: fixedHours }] : [])] : [];
  return <section className="report-section"><div className="section-title"><div><small>TIME VALUE</small><h2>働く時間まで含めて見る</h2></div></div>{parsedSalary ? <><div className="time-settings"><label><span>月の勤務日数</span><b>{days}日</b><input type="range" min="18" max="24" value={days} onChange={(event) => setDays(Number(event.target.value))} /></label><label><span>1日の所定労働時間</span><b>{hours}時間</b><input type="range" min="6" max="10" step="0.5" value={hours} onChange={(event) => setHours(Number(event.target.value))} /></label><label><span>比較する残業時間</span><b>{overtime}時間</b><input type="range" min="0" max="60" step="5" value={overtime} onChange={(event) => setOvertime(Number(event.target.value))} /></label></div><div className="time-scenarios">{scenarios.map((scenario) => <article key={scenario.label}><small>{scenario.label}</small><b>¥{Math.round(parsedSalary / (baseHours + scenario.hours)).toLocaleString()}</b><span>推定時間単価 / 時間</span><p>想定労働時間 {(baseHours + scenario.hours).toLocaleString()}h</p></article>)}</div></> : <div className="time-empty"><span>¥</span><div><h3>給与が確認できないため計算していません</h3><p>給与を入力すると、複数の残業時間で比較できます。存在しない金額は補いません。</p></div></div>}<p className="simulation-caption">※ 求人票の給与と入力条件に基づく単純なシミュレーションです。実際の勤務時間、手取り額、割増賃金を示すものではありません。</p></section>;
}

function QuestionsView({ job, copy, copied, onBack, record, onUpdate }: { job: JobData; copy: (value: string) => void; copied: string; onBack: () => void; record?: SavedAnalysis; onUpdate: (id: string, changes: Partial<SavedAnalysis>) => void }) {
  const [questions, setQuestions] = useState(record?.questions?.length ? record.questions : defaultQuestions(job));
  const [custom, setCustom] = useState("");
  const [interviewMode, setInterviewMode] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const persistQuestions = (next: string[]) => { setQuestions(next); if (record) onUpdate(record.id, { questions: next }); };
  const add = () => { if (custom.trim()) { persistQuestions([...questions, custom.trim()]); setCustom(""); } };
  const changeQuestion = (index: number, value: string) => { const previous = questions[index]; persistQuestions(questions.map((item, i) => i === index ? value : item)); if (record && previous !== value && record.answers[previous]) { const answers = { ...record.answers, [value]: record.answers[previous] }; delete answers[previous]; onUpdate(record.id, { answers }); } };
  const focusQuestion = questions[focusIndex] || "";
  if (interviewMode && focusQuestion) return <div className="view interview-focus"><header><button onClick={() => setInterviewMode(false)}>× 通常表示に戻る</button><span>{focusIndex + 1} / {questions.length}</span></header><main><small>LIVE INTERVIEW · {job.company || "会社名未入力"}</small><h1>{focusQuestion}</h1><button className="focus-copy" onClick={() => copy(focusQuestion)}>{copied === focusQuestion ? "コピー済み ✓" : "質問をコピー"}</button>{record ? <label><span>回答メモ</span><textarea value={record.answers[focusQuestion] || ""} onChange={(event) => onUpdate(record.id, { answers: { ...record.answers, [focusQuestion]: event.target.value } })} placeholder="面接官の回答をその場で記録…" /></label> : <p>分析を保存すると回答を記録できます。</p>}<nav><button disabled={focusIndex === 0} onClick={() => setFocusIndex((index) => Math.max(0, index - 1))}>← 前の質問</button><button disabled={focusIndex === questions.length - 1} onClick={() => setFocusIndex((index) => Math.min(questions.length - 1, index + 1))}>次の質問 →</button></nav></main></div>;
  return <div className="view"><button className="back-link" onClick={onBack}>← レポートに戻る</button><header className="view-header"><div><p className="kicker"><span /> INTERVIEW KIT</p><h1>質問して、<br />回答を残す。</h1><p>{job.company || "この企業"} · 面接でそのまま使える形に編集できます。</p></div><div className="question-header-actions"><button className="secondary-button live-button" onClick={() => { setFocusIndex(0); setInterviewMode(true); }}>● 面接モード</button><button className="secondary-button" onClick={() => downloadText(`interview-${job.company || "questions"}.txt`, questions.map((q, i) => `${i + 1}. ${q}`).join("\n\n"))}>書き出し</button><button className="primary-button compact" onClick={() => copy(questions.map((q, i) => `${i + 1}. ${q}`).join("\n"))}>{copied.includes("1. ") ? "コピー済み ✓" : "すべてコピー"}</button></div></header><div className="question-editor">{questions.map((question, index) => <article key={`${index}-${question.slice(0, 12)}`}><span>{String(index + 1).padStart(2, "0")}</span><div><textarea value={question} onChange={(event) => changeQuestion(index, event.target.value)} /><small>質問文は自由に編集できます。</small>{record && <textarea className="answer-input" value={record.answers[question] || ""} onChange={(event) => onUpdate(record.id, { answers: { ...record.answers, [question]: event.target.value } })} placeholder="面接官の回答をここに記録" />}</div><button aria-label="質問をコピー" onClick={() => copy(question)}>{copied === question ? "✓" : "❐"}</button></article>)}<div className="add-question"><input value={custom} onChange={(event) => setCustom(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") add(); }} placeholder="自分の質問を追加" /><button onClick={add}>追加 ＋</button></div></div></div>;
}

function HistoryView({ records, onOpen, onUpdate, onDuplicate, onNew }: { records: SavedAnalysis[]; onOpen: (record: SavedAnalysis) => void; onUpdate: (id: string, changes: Partial<SavedAnalysis>) => void; onDuplicate: (record: SavedAnalysis) => void; onNew: () => void }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"active" | "favorite" | "archived" | "trash">("active");
  const [selected, setSelected] = useState<string[]>([]);
  const visible = records.filter((record) => {
    if (filter === "trash") return record.deleted;
    if (record.deleted) return false;
    if (filter === "archived") return record.archived;
    if (filter === "favorite") return record.favorite && !record.archived;
    return !record.archived;
  }).filter((record) => `${record.job.company} ${record.job.position} ${record.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const toggleSelect = (id: string) => setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  const bulk = (changes: Partial<SavedAnalysis>) => { selected.forEach((id) => onUpdate(id, changes)); setSelected([]); };
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> ANALYSIS HISTORY</p><h1>分析履歴</h1><p>調べた求人は自動保存されます。{records.filter((record) => !record.deleted).length}件のレポートを、いつでも開き直せます。</p></div><button className="primary-button" onClick={onNew}>新しい求人を調べる <span>＋</span></button></header><div className="history-controls"><div className="history-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="会社名、職種、タグで履歴を検索" /></div><div className="history-filters">{[["active", "すべての履歴"], ["favorite", "お気に入り"], ["archived", "アーカイブ"], ["trash", "ゴミ箱"]].map(([value, label]) => <button key={value} className={filter === value ? "active" : ""} onClick={() => { setFilter(value as typeof filter); setSelected([]); }}>{label}</button>)}</div></div>
    {selected.length > 0 && <div className="bulk-bar"><b>{selected.length}件を選択中</b><div>{filter === "trash" ? <button onClick={() => bulk({ deleted: false })}>復元</button> : filter === "archived" ? <><button onClick={() => bulk({ archived: false })}>一覧に戻す</button><button onClick={() => bulk({ deleted: true })}>ゴミ箱へ</button></> : <><button onClick={() => bulk({ favorite: true })}>気になる</button><button onClick={() => bulk({ archived: true })}>保管</button><button onClick={() => bulk({ deleted: true })}>ゴミ箱へ</button></>}</div></div>}
    {visible.length ? <div className="history-list">{visible.map((record) => <article key={record.id} className={selected.includes(record.id) ? "selected" : ""}><div className="record-select"><input aria-label={`${record.job.company || "会社名未入力"}を選択`} type="checkbox" checked={selected.includes(record.id)} onChange={() => toggleSelect(record.id)} /><span /></div><button className="history-main" onClick={() => onOpen(record)}><div className={record.favorite ? "history-mark favorite" : "history-mark"}>{record.favorite ? "★" : "X"}</div><div><div className="history-title"><h2>{record.job.company || "会社名未入力"}</h2>{record.isDemo && <span>SAMPLE</span>}<span className="application-chip">{applicationLabels[record.applicationStatus]}</span></div><p>{record.job.position || "職種未入力"} · {record.job.salary || "給与未記載"}</p><div className="tag-row">{record.tags.length ? record.tags.map((tag) => <span key={tag}>#{tag}</span>) : <span className="empty-tag">次の操作：記録を開く</span>}</div></div><div className="history-meta"><small>UPDATED</small><b>{new Date(record.updatedAt).toLocaleDateString("ja-JP")}</b><span>{record.interviewDate ? `面接 ${record.interviewDate}` : `${record.questions.filter((question) => !record.answers[question]).length}件 未回答`}</span></div></button><div className="history-actions">{filter === "trash" ? <button onClick={() => onUpdate(record.id, { deleted: false })}>復元</button> : filter === "archived" ? <><button onClick={() => onUpdate(record.id, { archived: false })}>戻す</button><button onClick={() => onUpdate(record.id, { deleted: true })}>削除</button></> : <><button aria-label="気になる" className={record.favorite ? "active" : ""} onClick={() => onUpdate(record.id, { favorite: !record.favorite })}>{record.favorite ? "★" : "☆"}</button><button onClick={() => onDuplicate(record)}>複製</button><button onClick={() => onUpdate(record.id, { archived: true })}>保管</button><button onClick={() => onUpdate(record.id, { deleted: true })}>削除</button></>}</div></article>)}</div> : <EmptyPanel title="条件に合う履歴がありません" text="検索条件や表示する分類を変更してください。" action="新規分析" onAction={onNew} />}
  </div>;
}

function InterviewsView({ records, onOpen, onUpdate, onQuestions }: { records: SavedAnalysis[]; onOpen: (record: SavedAnalysis) => void; onUpdate: (id: string, changes: Partial<SavedAnalysis>) => void; onQuestions: (record: SavedAnalysis) => void }) {
  const active = records.filter((record) => !record.deleted && !record.archived);
  const scheduled = active.filter((record) => record.interviewDate && record.interviewStatus !== "completed").sort((a, b) => a.interviewDate.localeCompare(b.interviewDate));
  const completed = active.filter((record) => record.interviewStatus === "completed");
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> INTERVIEW WORKSPACE</p><h1>次に聞くことが、<br />すぐ分かる。</h1><p>質問、予定、回答を求人ごとにまとめています。</p></div></header><div className="interview-columns"><section><div className="panel-head"><div><small>UPCOMING</small><h2>今後の面接</h2></div><span>{scheduled.length}件</span></div>{scheduled.length ? <div className="interview-list">{scheduled.map((record) => <article key={record.id}><div className="date-tile"><b>{new Date(record.interviewDate).getDate()}</b><span>{new Date(record.interviewDate).toLocaleDateString("ja-JP", { month: "short" })}</span></div><div><h3>{record.job.company}</h3><p>{record.job.position}</p><small>{record.questions.filter((question) => !record.answers[question]).length}件の回答が未記録</small></div><div><button onClick={() => onQuestions(record)}>質問と回答</button><button onClick={() => onOpen(record)}>求人を開く</button><button onClick={() => onUpdate(record.id, { interviewStatus: "completed", applicationStatus: "completed" })}>面接済みにする</button></div></article>)}</div> : <p className="quiet-empty">求人記録に面接日を入れると、ここに次の準備を表示します。</p>}</section><section><div className="panel-head"><div><small>COMPLETED</small><h2>面接済み</h2></div><span>{completed.length}件</span></div>{completed.length ? <div className="completed-list">{completed.map((record) => <button key={record.id} onClick={() => onQuestions(record)}><span>✓</span><div><b>{record.job.company}</b><small>{Object.values(record.answers).filter(Boolean).length}件の回答を記録</small></div><strong>→</strong></button>)}</div> : <p className="quiet-empty">面接後に回答を残すと、次の求人選びにも使えます。</p>}</section></div></div>;
}

function SettingsView({ records, setRecords }: { records: SavedAnalysis[]; setRecords: (records: SavedAnalysis[]) => void }) {
  const importRef = useRef<HTMLInputElement>(null);
  const storageSize = new Blob([JSON.stringify(records)]).size;
  const importData = (files: FileList | null) => { const file = files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => { try { const data = JSON.parse(String(reader.result)); if (!Array.isArray(data)) throw new Error("invalid backup"); const normalized = normalizeRecords(data); if (data.length && !normalized.length) throw new Error("empty migration"); if (window.confirm(`現在の記録を、バックアップの${normalized.length}件で置き換えますか？`)) setRecords(normalized); } catch { window.alert("JOB X-RAYのバックアップとして読み込めませんでした。"); } }; reader.readAsText(file); };
  const clear = () => { if (window.confirm("この端末に保存された分析データをすべて削除しますか？")) { setRecords([]); localStorage.removeItem(STORAGE_KEY); } };
  return <div className="view settings-view"><header className="view-header"><div><p className="kicker"><span /> SETTINGS</p><h1>データの保存とプライバシー。</h1><p>現在はゲストモードで、分析記録をこのブラウザにのみ保存しています。</p></div></header><div className="settings-list"><section><div><small>STORAGE MODE</small><h2>この端末に保存</h2><p>アカウント登録は不要です。他の端末とは自動同期されません。旧形式の記録は自動変換します。</p></div><span className="setting-status"><i /> 有効</span></section><section><div><small>DATA SUMMARY</small><h2>保存データ</h2><p>{records.length}件の分析 · 約{Math.max(1, Math.round(storageSize / 1024))}KBを使用中</p></div><div className="setting-actions"><button onClick={() => downloadText(`job-x-ray-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(records, null, 2), "application/json")}>バックアップを保存</button><button onClick={() => importRef.current?.click()}>バックアップを復元</button><input ref={importRef} type="file" accept="application/json" onChange={(event) => importData(event.target.files)} hidden /></div></section><section><div><small>ADD TO HOME SCREEN</small><h2>ホーム画面から開く</h2><p>HTTPSで公開した場合、対応ブラウザの共有メニューからホーム画面に追加できます。オフライン利用には対応していません。</p></div><span className="setting-status neutral">ホーム画面対応</span></section><section className="danger-setting"><div><small>DELETE ALL DATA</small><h2>すべてのデータを削除</h2><p>バックアップを保存していない場合、削除後に復元できません。</p></div><button onClick={clear}>すべて削除</button></section></div></div>;
}

function CompareView({ records }: { records: SavedAnalysis[] }) {
  const [aText, setAText] = useState(demoText);
  const [bText, setBText] = useState(`ミナトデジタル株式会社\nUIデザイナー（正社員）\n月給295,000円\n勤務時間：9:30〜18:30\n年間休日125日\n勤務地：東京都品川区`);
  const a = useMemo(() => parseJob(aText), [aText]);
  const b = useMemo(() => parseJob(bText), [bText]);
  const [priorities, setPriorities] = useState<string[]>([]);
  const [selectedA, setSelectedA] = useState("");
  const [selectedB, setSelectedB] = useState("");
  const toggle = (value: string) => setPriorities(priorities.includes(value) ? priorities.filter((item) => item !== value) : [...priorities, value]);
  const choose = (side: "a" | "b", id: string) => { const record = records.find((item) => item.id === id); if (side === "a") { setSelectedA(id); setAText(record ? record.sourceText || jobToText(record.job) : ""); } else { setSelectedB(id); setBText(record ? record.sourceText || jobToText(record.job) : ""); } };
  const recordA = records.find((item) => item.id === selectedA);
  const recordB = records.find((item) => item.id === selectedB);
  const publicOvertimeA = recordA?.publicMetrics?.find((metric) => metric.key === "overtime")?.value || "未公開";
  const publicOvertimeB = recordB?.publicMetrics?.find((metric) => metric.key === "overtime")?.value || "未公開";
  const salaryA = parseMonthlySalary(a.salary); const salaryB = parseMonthlySalary(b.salary);
  const holidayA = Number(a.holidays.match(/\d+/)?.[0] || 0); const holidayB = Number(b.holidays.match(/\d+/)?.[0] || 0);
  const highlights = [{ label: "月額給与", value: salaryA && salaryB ? `${salaryA === salaryB ? "差なし" : salaryA > salaryB ? `Aが約¥${(salaryA - salaryB).toLocaleString()}高い` : `Bが約¥${(salaryB - salaryA).toLocaleString()}高い`}` : "両方の月額給与が必要" }, { label: "年間休日", value: holidayA && holidayB ? `${holidayA === holidayB ? "差なし" : holidayA > holidayB ? `Aが${holidayA - holidayB}日多い` : `Bが${holidayB - holidayA}日多い`}` : "両方の年間休日が必要" }];
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> OFFER COMPARE</p><h1>2つ選ぶだけで、<br />違いが分かる。</h1><p>どちらが良いかは決めず、求人票と確認済みの公開値を同じ口径で並べます。</p></div></header>{records.some((record) => !record.deleted && !record.archived) && <div className="compare-picker"><label><span>COMPANY A</span><select value={selectedA} onChange={(event) => choose("a", event.target.value)}><option value="">新しい求人を入力</option>{records.filter((r) => !r.deleted && !r.archived).map((r) => <option value={r.id} key={r.id}>{r.job.company} / {r.job.position}</option>)}</select></label><label><span>COMPANY B</span><select value={selectedB} onChange={(event) => choose("b", event.target.value)}><option value="">新しい求人を入力</option>{records.filter((r) => !r.deleted && !r.archived).map((r) => <option value={r.id} key={r.id}>{r.job.company} / {r.job.position}</option>)}</select></label></div>}<div className="compare-inputs"><OfferInput label="A" value={aText} setValue={setAText} job={a} /><OfferInput label="B" value={bText} setValue={setBText} job={b} /></div><div className="difference-highlights">{highlights.map((item) => <article key={item.label}><small>{item.label}</small><b>{item.value}</b></article>)}</div><section className="difference-card"><div className="section-title"><div><small>DIFFERENCE</small><h2>条件の違い</h2></div><span>法人照合できた数値だけを公開データとして表示</span></div><div className="difference-table"><div className="table-head"><span>項目</span><b>COMPANY A</b><b>COMPANY B</b></div>{[["会社名", a.company, b.company], ["法人照合", recordA?.companyMatch ? "確認済み" : "未照合", recordB?.companyMatch ? "確認済み" : "未照合"], ["職種", a.position, b.position], ["給与", a.salary, b.salary], ["固定残業", a.fixedOvertime || "記載なし", b.fixedOvertime || "記載なし"], ["公開平均残業", publicOvertimeA, publicOvertimeB], ["勤務時間", a.workingHours, b.workingHours], ["年間休日", a.holidays, b.holidays]].map(([label, av, bv]) => <div className="table-row" key={label}><span>{label}</span><b>{av || "未記載"}</b><b>{bv || "未記載"}</b></div>)}</div></section><section className="priority-card"><small>YOUR PRIORITY</small><h2>あなたは何を重視しますか？</h2><p>大切な順にタップしてください。選んだ順番を面接準備に使えます。</p>{priorities.length > 0 && <ol className="priority-order">{priorities.map((item) => <li key={item}>{item}</li>)}</ol>}<div>{["給与の高さ", "働く時間", "休日", "働く場所", "長く働けること", "雇用の安定性"].map((item) => <button key={item} className={priorities.includes(item) ? "selected" : ""} onClick={() => toggle(item)}>{item}<span>{priorities.includes(item) ? priorities.indexOf(item) + 1 : "＋"}</span></button>)}</div></section></div>;
}

function jobToText(job: JobData) { return [job.company, job.position, job.salary, job.fixedOvertime, job.workingHours, job.holidays, job.location, job.employment, job.benefits, job.description, ...job.claims].filter(Boolean).join("\n"); }

function OfferInput({ label, value, setValue, job }: { label: string; value: string; setValue: (value: string) => void; job: JobData }) {
  return <section className="offer-input"><div><span>COMPANY {label}</span><b>{job.company || "会社名未記載"}</b></div><textarea value={value} onChange={(event) => setValue(event.target.value)} aria-label={`比較する求人${label}のテキスト`} /><small>求人票のテキストを貼り付けると、比較表に自動反映されます。</small></section>;
}

function SourcesView() {
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> AI RESEARCH NETWORK</p><h1>AIは、ここまで<br />勝手に調べに行く。</h1><p>以下はAIの検索対象です。各レポートでは、実際に見つかったURLだけを「使用した情報源」として表示します。</p></div></header><div className="source-cards">{sourceItems.map((source, index) => <article key={source.name}><span>0{index + 1}</span><div><small>{source.mode}</small><h2>{source.name}</h2></div><p>{source.about}</p>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.owner} ↗</a> : <b>{source.owner}</b>}</article>)}</div><section className="source-policy"><div><small>HACKATHON MODE</small><h2>AIが探し、読み、<br />求職者の次の一手に変える。</h2></div><p>公開WebをAIが自律調査し、会社の情報を応募判断と面接質問に変換します。見つからないときは「NO PUBLIC HIT」とし、別企業の情報は混ぜません。</p></section></div>;
}
