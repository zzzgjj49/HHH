"use client";
/* eslint-disable @next/next/no-img-element -- previews use device-local object/data URLs. */

import { useEffect, useMemo, useRef, useState } from "react";

type View = "dashboard" | "home" | "review" | "report" | "questions" | "history" | "interviews" | "compare" | "sources" | "settings";
type ReportTab = "checks" | "public" | "time";
type Tone = "green" | "yellow" | "gray";
type InputMode = "text" | "image" | "url";

type AiInsight = {
  severity: "attention" | "missing" | "positive";
  title: string;
  evidence: string;
  reason: string;
  question: string;
};

type AiAnalysis = {
  summary: string;
  confidence: number;
  insights: AiInsight[];
  questions: string[];
  model: string;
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
  questions: string[];
  answers: Record<string, string>;
  aiAnalysis?: AiAnalysis;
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

const sourceItems = [
  { name: "しょくばらぼ", owner: "厚生労働省", about: "残業時間、有給休暇、定着率などの職場情報" },
  { name: "GビズINFO", owner: "経済産業省", about: "法人番号、所在地などの法人基本情報" },
  { name: "労働局公表情報", owner: "都道府県労働局", about: "労働関係法令に基づき公表される情報" },
  { name: "求人票", owner: "ユーザー入力", about: "企業が記載した給与、勤務条件、仕事内容" },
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
      model: typeof aiRaw.model === "string" ? aiRaw.model : "qwen3.8-max",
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
      questions: questions.length ? questions : defaultQuestions(job),
      answers,
      aiAnalysis,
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

function recordText(record: SavedAnalysis) {
  const lines = [
    "JOB X-RAY REPORT",
    record.job.company,
    record.job.position,
    "",
    `給与: ${record.job.salary || "未記載"}`,
    `固定残業: ${record.job.fixedOvertime || "未記載"}`,
    `勤務時間: ${record.job.workingHours || "未記載"}`,
    `年間休日: ${record.job.holidays || "未記載"}`,
    `福利厚生: ${record.job.benefits || "未記載"}`,
    `仕事内容: ${record.job.description || "未記載"}`,
    ...(record.sourceUrl ? [`求人URL: ${record.sourceUrl}`] : []),
    "",
    "面接で確認すること",
    ...record.questions.map((question, index) => `${index + 1}. ${question}`),
    "",
    `メモ: ${record.notes || "なし"}`,
    "",
    "※ JOB X-RAYは企業を評価せず、面接前の確認材料を整理するツールです。",
  ];
  return lines.join("\n");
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
  const [copied, setCopied] = useState("");
  const [records, setRecords] = useState<SavedAnalysis[]>([]);
  const [currentRecordId, setCurrentRecordId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysis>();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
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
    setAiError("");
    setSourceUrl("");
    setIsDemo(false);
    try {
      const imageDataUrl = inputMode === "image" ? await blobUrlToDataUrl(imageUrl) : undefined;
      const requestBody = inputMode === "image" ? { imageDataUrl } : inputMode === "url" ? { url } : { text };
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = await response.json() as { analysis?: Omit<AiAnalysis, "model"> & { job: JobData }; model?: string; sourceUrl?: string; error?: string };
      if (!response.ok || !payload.analysis) throw new Error(payload.error || "AI解析に失敗しました。");
      const analysis = { ...payload.analysis, model: payload.model || "qwen3.8-max" };
      setJob(normalizeJob(analysis.job));
      setAiAnalysis(analysis);
      setSourceUrl(normalizeSourceUrl(payload.sourceUrl));
    } catch (error) {
      setJob(inputMode === "text" ? parseJob(text) : emptyJob);
      setAiAnalysis(undefined);
      setAiError(error instanceof Error ? error.message : "AI解析に失敗しました。重要項目を手入力してください。");
    } finally {
      setAiLoading(false);
      go("review");
    }
  };
  const startDemo = () => { setText(demoText); setUrl(""); setSourceUrl(""); setJob(demoJob); setAiAnalysis(undefined); setAiError(""); setIsDemo(true); setCompanyConfirmed(true); setCurrentRecordId(""); go("report"); };
  const handleImage = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageName(file.name);
    setImageUrl(URL.createObjectURL(file));
    setInputMode("image");
  };
  const confirmCompany = () => {
    const now = new Date().toISOString();
    if (currentRecordId) {
      setRecords((items) => items.map((item) => item.id === currentRecordId ? { ...item, job, sourceText: text, sourceUrl, isDemo, aiAnalysis, questions: aiAnalysis?.questions.length ? aiAnalysis.questions : item.questions, updatedAt: now } : item));
    } else {
      const id = createId();
      const record: SavedAnalysis = { version: 3, id, job, sourceText: text, sourceUrl, isDemo, createdAt: now, updatedAt: now, favorite: false, archived: false, deleted: false, tags: [], notes: "", interviewDate: "", interviewStatus: "not_scheduled", applicationStatus: "interested", questions: aiAnalysis?.questions.length ? aiAnalysis.questions : defaultQuestions(job), answers: {}, aiAnalysis };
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
  const newAnalysis = () => { setText(""); setUrl(""); setSourceUrl(""); setJob(emptyJob); setAiAnalysis(undefined); setAiError(""); setIsDemo(false); setCompanyConfirmed(false); setCurrentRecordId(""); setImageName(""); setImageUrl(""); setInputMode("text"); go("home"); };
  const openRecord = (record: SavedAnalysis) => { setJob(record.job); setAiAnalysis(record.aiAnalysis); setAiError(""); setText(record.sourceText); setUrl(record.sourceUrl || ""); setSourceUrl(record.sourceUrl || ""); setIsDemo(record.isDemo); setCompanyConfirmed(true); setCurrentRecordId(record.id); go("report"); };
  const duplicateRecord = (record: SavedAnalysis) => { const duplicate = { ...record, version: 3 as const, id: createId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), favorite: false, archived: false, deleted: false, tags: [...record.tags] }; setRecords((items) => [duplicate, ...items]); openRecord(duplicate); };

  const navItems: { key: View; label: string; icon: string }[] = [
    { key: "dashboard", label: "ワークスペース", icon: "▦" },
    { key: "home", label: "新規分析", icon: "◇" },
    { key: "history", label: "履歴", icon: "◷" },
    { key: "report", label: "レポート", icon: "◫" },
    { key: "compare", label: "求人比較", icon: "↔" },
    { key: "interviews", label: "面接ツール", icon: "◎" },
    { key: "sources", label: "データ出典", icon: "▦" },
    { key: "settings", label: "設定", icon: "⚙" },
  ];
  const hasActiveRecords = records.some((record) => !record.deleted && !record.archived);
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <button className="app-brand" onClick={() => go(hasActiveRecords ? "dashboard" : "home")}><span>X</span><div><b>JOB X-RAY</b><small>JOB DATA VIEWER</small></div></button>
        <nav aria-label="メインメニュー">
          {navItems.map((item) => <button key={item.key} className={view === item.key ? "active" : ""} onClick={() => go(item.key)} disabled={item.key === "report" && !companyConfirmed}><span>{item.icon}</span>{item.label}{item.key === "report" && !companyConfirmed && <small>未作成</small>}</button>)}
        </nav>
        <div className="side-principle"><i /> <div><small>OUR PRINCIPLE</small><b>判断ではなく、<br />確認材料。</b></div></div>
        <p className="side-note">企業の総合評価は行いません。</p>
      </aside>

      <header className="mobile-header"><button className="app-brand" onClick={() => go(hasActiveRecords ? "dashboard" : "home")}><span>X</span><div><b>JOB X-RAY</b></div></button><small>{records.filter((record) => !record.deleted).length} RECORDS</small></header>

      <main className="app-main">
        {view === "dashboard" && <DashboardView records={records} onNew={newAnalysis} onOpen={openRecord} onGo={go} />}
        {view === "home" && <HomeView inputMode={inputMode} setInputMode={setInputMode} text={text} setText={setText} url={url} setUrl={setUrl} imageName={imageName} imageUrl={imageUrl} fileInput={fileInput} handleImage={handleImage} startReview={startReview} startDemo={startDemo} aiLoading={aiLoading} />}
        {view === "review" && <ReviewView job={job} setJob={setJob} imageUrl={imageUrl} inputMode={inputMode} onBack={() => go("home")} onNext={confirmCompany} aiAnalysis={aiAnalysis} aiError={aiError} sourceUrl={sourceUrl} />}
        {view === "report" && <ReportView job={job} isDemo={isDemo} tab={tab} setTab={setTab} onQuestions={() => go("questions")} copy={copy} copied={copied} record={currentRecord} onUpdate={updateRecord} onNew={newAnalysis} />}
        {view === "questions" && <QuestionsView job={job} copy={copy} copied={copied} onBack={() => go("report")} record={currentRecord} onUpdate={updateRecord} />}
        {view === "history" && <HistoryView records={records} onOpen={openRecord} onUpdate={updateRecord} onDuplicate={duplicateRecord} onNew={newAnalysis} />}
        {view === "interviews" && <InterviewsView records={records} onOpen={openRecord} onUpdate={updateRecord} onQuestions={(record) => { openRecord(record); window.setTimeout(() => setView("questions"), 20); }} />}
        {view === "compare" && <CompareView records={records} />}
        {view === "sources" && <SourcesView />}
        {view === "settings" && <SettingsView records={records} setRecords={setRecords} />}
      </main>

      <nav className="mobile-nav" aria-label="モバイルメニュー">
        <button className={view === "home" ? "active" : ""} onClick={newAnalysis}><span>◇</span><b>スキャン</b></button>
        <button className={["dashboard", "history", "report", "questions"].includes(view) ? "active" : ""} onClick={() => go(hasActiveRecords ? "dashboard" : "history")}><span>◷</span><b>記録</b></button>
        <button className={view === "interviews" ? "active" : ""} onClick={() => go("interviews")}><span>◎</span><b>面接</b></button>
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
  return <div className="view dashboard-view"><header className="return-header"><div><p className="kicker"><span /> YOUR NEXT STEP</p><h1>続きから、<br />すぐ始める。</h1><p>最後に触った求人と、次にやることをまとめました。</p></div><button className="primary-button" onClick={onNew}>＋ 新しい求人をスキャン</button></header>
    {latest ? <section className="continue-card"><div className="continue-main"><span className="continue-mark">X</span><div><small>前回の分析を続ける</small><h2>{latest.job.company || "会社名未入力"}</h2><p>{latest.job.position || "職種未入力"} · {latest.job.salary || "給与未記載"}</p></div></div><div className="continue-next"><span>{latest.interviewDate ? `面接 ${latest.interviewDate}` : "次にやること"}</span><b>{unanswered ? `未記録の質問が${unanswered}件あります` : "確認内容を見直せます"}</b><button onClick={() => onOpen(latest)}>続きを開く <strong>→</strong></button></div></section> : <EmptyPanel title="最初の求人票を入れてください" text="URL・文章を貼り付けるか、スマホで撮影して始められます。" action="求人票をスキャン" onAction={onNew} />}
    <section className="dashboard-stats compact-stats"><div><small>保存した求人</small><b>{active.length}</b></div><div><small>気になる</small><b>{favorites}</b></div><div><small>面接予定</small><b>{interviews.length}</b></div></section>
    <div className="dashboard-grid"><section className="recent-panel"><div className="panel-head"><div><small>RECENT ANALYSES</small><h2>最近の記録</h2></div><button onClick={() => onGo("history")}>すべて見る →</button></div>{active.length ? <div className="recent-list">{active.slice(0, 5).map((record) => <button key={record.id} onClick={() => onOpen(record)}><span className={record.favorite ? "favorite" : ""}>{record.favorite ? "★" : "X"}</span><div><b>{record.job.company || "会社名未入力"}</b><small>{record.job.position || "職種未入力"} · {new Date(record.updatedAt).toLocaleDateString("ja-JP")}</small></div><i>{record.isDemo ? "SAMPLE" : "JOB CHECK"}</i><strong>→</strong></button>)}</div> : <EmptyPanel title="まだ分析履歴がありません" text="求人票を1件追加すると、ここから続きを開けます。" action="最初の求人を分析" onAction={onNew} />}</section>
      <aside className="dashboard-side"><section><div className="panel-head"><div><small>NEXT INTERVIEW</small><h2>次の面接</h2></div><button onClick={() => onGo("interviews")}>管理 →</button></div>{interviews[0] ? <button className="next-interview" onClick={() => onOpen(interviews[0])}><span>{new Date(interviews[0].interviewDate).toLocaleDateString("ja-JP", { month: "short", day: "numeric" })}</span><div><b>{interviews[0].job.company}</b><small>{interviews[0].job.position}</small></div></button> : <p className="quiet-empty">面接日を追加すると、次に準備する求人をここに表示します。</p>}</section><section className="quick-actions"><small>そのほか</small><button onClick={() => onGo("compare")}><span>↔</span><div><b>2つの求人を比較</b><small>保存した記録から選択</small></div></button><button onClick={() => onGo("settings")}><span>⚙</span><div><b>データ管理</b><small>バックアップ、復元、設定</small></div></button></section></aside></div>
  </div>;
}

function EmptyPanel({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return <div className="empty-panel"><span>◇</span><h3>{title}</h3><p>{text}</p><button onClick={onAction}>{action} →</button></div>;
}

function HomeView({ inputMode, setInputMode, text, setText, url, setUrl, imageName, imageUrl, fileInput, handleImage, startReview, startDemo, aiLoading }: {
  inputMode: InputMode; setInputMode: (mode: InputMode) => void; text: string; setText: (value: string) => void; url: string; setUrl: (value: string) => void;
  imageName: string; imageUrl: string; fileInput: React.RefObject<HTMLInputElement | null>; handleImage: (files: FileList | null) => void; startReview: () => void; startDemo: () => void; aiLoading: boolean;
}) {
  const ready = inputMode === "text" ? Boolean(text.trim()) : inputMode === "url" ? Boolean(url.trim()) : Boolean(imageName);
  return <div className="view home-view simple-home"><header className="scan-intro"><p className="prism-badge"><i /> QWEN AI ANALYSIS</p><h1>求人票を<br /><em>入れてください。</em></h1><p>千問AIが条件を読み取り、見落としやすい点と面接質問を作ります。企業の評価はしません。</p><button className="sample-link" onClick={startDemo}>まずはサンプルを見る →</button></header>
    <section className="simple-import"><div className="scan-methods"><button className={inputMode === "url" ? "active" : ""} onClick={() => setInputMode("url")}><span>↗</span><div><b>URLを貼り付け</b><small>求人ページをAIが確認</small></div></button><button className={inputMode === "image" ? "active" : ""} onClick={() => { setInputMode("image"); window.setTimeout(() => fileInput.current?.click(), 0); }}><span>▣</span><div><b>求人票を撮影</b><small>スマホのカメラ・画像</small></div></button><button className={inputMode === "text" ? "active" : ""} onClick={() => setInputMode("text")}><span>▤</span><div><b>内容を貼り付け</b><small>求人サイトの文章をコピー</small></div></button></div>
      <div className="simple-input-card"><div className="card-heading"><div><small>STEP 1 OF 3</small><h2>{inputMode === "text" ? "求人票の内容を貼り付け" : inputMode === "url" ? "求人ページのURLを貼り付け" : "求人票の画像を選択"}</h2></div><span className="secure-badge">QWEN 3.8 MAX</span></div>
        {inputMode === "text" ? <div className="textarea-wrap"><textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="求人票の内容をそのまま貼り付けてください。" /><span>{text.length.toLocaleString()} 文字</span></div> : inputMode === "url" ? <div className="url-input-wrap"><span>URL</span><input type="url" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && ready && !aiLoading) startReview(); }} placeholder="https://example.com/jobs/123" autoCapitalize="none" autoCorrect="off" /><small>求人詳細が表示されるページのURLを入力してください。ログインが必要なページは読み取れない場合があります。</small></div> : <button className="image-drop" onClick={() => fileInput.current?.click()}><input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onChange={(event) => handleImage(event.target.files)} />{imageUrl ? <img src={imageUrl} alt="選択した求人票" /> : <span className="camera-icon">▣</span>}<strong>{imageName || "求人票を撮影・画像から選択"}</strong><small>{imageName ? "タップして別の画像に変更" : "PNG / JPG / WEBP"}</small></button>}
        <div className="ai-privacy-note"><b>AI解析について</b><span>入力した求人票は解析のためAlibaba Cloud Model Studioへ送信されます。氏名・住所など不要な個人情報は含めないでください。</span></div>
        <button className={`primary-button scan-submit ${aiLoading ? "is-loading" : ""}`} disabled={!ready || aiLoading} onClick={startReview}>{aiLoading ? <><i className="loading-dot" />{inputMode === "url" ? "ページを取得して解析中…" : "千問AIが解析中…"}</> : <>{inputMode === "text" ? "AIで求人票を解析する" : inputMode === "url" ? "URLからAI解析する" : "AIで画像を読み取る"}<span>→</span></>}</button></div><div className="simple-promise"><span>1</span><p><b>AIの抽出結果を確認</b><small>間違いがあればその場で修正</small></p><i>→</i><span>2</span><p><b>すぐ質問が完成</b><small>面接でそのまま使えます</small></p></div>
    </section>
  </div>;
}

function Progress({ current }: { current: number }) {
  return <div className="progress simple-progress" aria-label={`3ステップ中${current}ステップ目`}>{["求人票", "確認", "結果"].map((label, index) => <div key={label} className={index + 1 <= current ? "done" : ""}><span>{index + 1 < current ? "✓" : index + 1}</span><b>{label}</b></div>)}</div>;
}

function ReviewView({ job, setJob, imageUrl, inputMode, onBack, onNext, aiAnalysis, aiError, sourceUrl }: { job: JobData; setJob: (job: JobData) => void; imageUrl: string; inputMode: InputMode; onBack: () => void; onNext: () => void; aiAnalysis?: AiAnalysis; aiError: string; sourceUrl: string }) {
  const keyFields: { key: keyof Omit<JobData, "claims">; label: string; placeholder: string; required?: boolean }[] = [{ key: "company", label: "会社名", placeholder: "株式会社○○", required: true }, { key: "salary", label: "給与", placeholder: "例：月給30万円〜" }, { key: "fixedOvertime", label: "固定残業代", placeholder: "記載がなければ空欄" }, { key: "holidays", label: "年間休日", placeholder: "例：年間休日120日" }];
  const detailFields: { key: keyof Omit<JobData, "claims">; label: string; placeholder: string }[] = [{ key: "position", label: "職種", placeholder: "例：営業職" }, { key: "workingHours", label: "勤務時間", placeholder: "例：9:00〜18:00" }, { key: "location", label: "勤務地", placeholder: "記載なし" }, { key: "employment", label: "雇用形態", placeholder: "例：正社員" }, { key: "benefits", label: "福利厚生", placeholder: "記載なし" }, { key: "description", label: "仕事内容", placeholder: "記載なし" }];
  const update = (key: keyof Omit<JobData, "claims">, value: string) => setJob({ ...job, [key]: value });
  const recognized = keyFields.filter((field) => Boolean(job[field.key])).length;
  return <div className="view guided-review"><Progress current={2} /><header className="view-header compact-header"><div><p className="kicker"><span /> CHECK ONLY WHAT MATTERS</p><h1>重要なところだけ、<br />確認してください。</h1><p>{recognized} / 4項目を確認できました。分からない項目は空欄のまま進めます。</p></div></header>
    {aiAnalysis ? <div className="ai-result success"><span>AI</span><div><b>千問 3.8 Maxで解析しました</b><small>{aiAnalysis.summary || `求人票から${recognized}件の重要項目を抽出しました。`} · 抽出確度 {aiAnalysis.confidence}%</small>{sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">取得した求人ページを開く ↗</a>}</div></div> : aiError ? <div className="ai-result error"><span>!</span><div><b>AI解析を完了できませんでした</b><small>{aiError} 手入力してレポートを作成できます。</small></div></div> : null}
    <div className={`review-layout ${inputMode === "image" ? "with-image" : ""}`}>{inputMode === "image" && <aside className="source-preview">{imageUrl ? <img src={imageUrl} alt="求人票原画像" /> : <div>画像なし</div>}<span>入力時に画像を見ながら確認できます</span></aside>}<section className="form-card guided-form"><div className="key-field-list">{keyFields.map((field) => <label key={field.key} className={!job[field.key] ? "needs-input" : "recognized-field"}><span><i>{job[field.key] ? "✓" : "!"}</i>{field.label}{field.required && <b>必須</b>}</span><input value={String(job[field.key])} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} /><small>{job[field.key] ? "確認できました" : field.required ? "レポート作成に必要です" : "分からなければ空欄でOK"}</small></label>)}</div><details className="advanced-fields"><summary>その他の内容を確認する <span>＋</span></summary><div className="form-grid">{detailFields.map((field) => <label key={field.key}><span>{field.label}</span><input value={String(job[field.key])} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} /></label>)}</div><label className="claims-input"><span>求人票の表現</span><input value={job.claims.join("、")} onChange={(event) => setJob({ ...job, claims: event.target.value.split(/[,、]/).map((value) => value.trim()).filter(Boolean) })} placeholder="例：残業少なめ、長く働ける" /></label></details><div className="form-actions"><button className="secondary-button" onClick={onBack}>← 戻る</button><button className="primary-button" disabled={!job.company} onClick={onNext}>この内容で結果を見る <span>→</span></button></div></section></div>
  </div>;
}

function ReportView({ job, isDemo, tab, setTab, onQuestions, copy, copied, record, onUpdate, onNew }: { job: JobData; isDemo: boolean; tab: ReportTab; setTab: (tab: ReportTab) => void; onQuestions: () => void; copy: (value: string) => void; copied: string; record?: SavedAnalysis; onUpdate: (id: string, changes: Partial<SavedAnalysis>) => void; onNew: () => void }) {
  const checks = buildChecks(job, isDemo, record?.aiAnalysis);
  const questions = (record?.questions?.length ? record.questions : defaultQuestions(job)).slice(0, 3);
  const questionReason = (question: string, index: number) => record?.aiAnalysis?.insights.find((insight) => insight.question === question)?.reason || (index === 0 && job.fixedOvertime ? "固定残業代の記載があるため" : index === 1 ? "求人票だけでは部署単位の実態が分からないため" : "入社後のミスマッチを減らすため");
  const hasAi = Boolean(record?.aiAnalysis);
  return <div className="view report-view"><Progress current={3} /><div className="report-company"><div><span className="report-mark">X</span><div><small>YOUR ACTION REPORT</small><h1>{job.company || "企業名未入力"}</h1><p>{job.position || "職種未入力"} · {job.employment || "雇用形態未入力"}</p></div></div><div className="report-company-actions"><span className={isDemo ? "coverage demo" : "coverage"}>{isDemo ? "架空サンプル" : "求人票チェック"}</span>{record && <button className={record.favorite ? "fav active" : "fav"} onClick={() => onUpdate(record.id, { favorite: !record.favorite })}>{record.favorite ? "★ 気になる" : "☆ 気になる"}</button>}</div></div>
    {record && <div className="record-toolbar"><span><i /> この端末に自動保存済み</span><div>{record.sourceUrl && <button onClick={() => window.open(record.sourceUrl, "_blank", "noopener,noreferrer")}>元の求人 ↗</button>}<button onClick={() => copy(recordText(record))}>概要をコピー</button><button onClick={() => downloadText(`job-xray-${record.job.company || "report"}.txt`, recordText(record))}>テキスト書き出し</button><button onClick={() => window.print()}>印刷 / PDF</button><button onClick={onNew}>＋ 新規分析</button></div></div>}
    <div className={isDemo ? "capability-notice demo" : hasAi ? "capability-notice ai" : "capability-notice"}><span>{isDemo ? "SAMPLE" : hasAi ? "QWEN AI" : "現在の確認範囲"}</span><div><b>{isDemo ? "公開データの表示例を使用しています" : hasAi ? "千問AIが求人票を整理しました" : "求人票の記載だけを確認しました"}</b><small>{isDemo ? "企業・数値はすべて架空です。" : hasAi ? `${record?.aiAnalysis?.summary || "条件と確認ポイントを抽出しました。"} 公開企業データとの照合はまだ行っていません。` : "企業検索と公開データ取得は未接続です。取得できない状態でも求人票チェックは続けられます。"}</small></div></div>
    <section className="action-first"><div className="action-first-head"><div><small>まず、ここだけ見ればOK</small><h2>面接前に確認したい3つ</h2></div><button onClick={onQuestions}>編集・回答を記録 →</button></div><div className="action-question-list">{questions.map((question, index) => <article key={question}><span>0{index + 1}</span><div><b>{question}</b><small>{questionReason(question, index)}</small></div><button aria-label="質問をコピー" onClick={() => copy(question)}>{copied === question ? "✓" : "コピー"}</button></article>)}</div><button className="primary-button action-record" onClick={onQuestions}>面接の回答を記録する <span>→</span></button></section>
    <div className="report-summary simple-summary"><div><small>確認カード</small><b>{checks.length}</b><span>詳細を下に整理</span></div><div><small>公開データ</small><b>{isDemo ? "DEMO" : "未取得"}</b><span>{isDemo ? "架空の表示例" : "求人票のみで確認"}</span></div><div className="summary-question"><small>質問</small><b>{questions.length}</b><span>編集・コピーできます</span><button onClick={onQuestions}>質問を見る →</button></div></div>
    <div className="report-tabs" role="tablist"><button className={tab === "checks" ? "active" : ""} onClick={() => setTab("checks")}>確認ポイント</button><button className={tab === "public" ? "active" : ""} onClick={() => setTab("public")}>公開データ</button><button className={tab === "time" ? "active" : ""} onClick={() => setTab("time")}>給与・時間</button></div>
    {tab === "checks" && <div className="report-section"><div className="section-title"><div><small>CHECK POINTS</small><h2>面接前に確認したいこと</h2></div><StatusLegend /></div><div className="check-list">{checks.map((item, index) => <CheckItem key={`${item.title}-${index}`} {...item} copy={copy} copied={copied} />)}</div></div>}
    {tab === "public" && <PublicData isDemo={isDemo} />}
    {tab === "time" && <TimeCalculator job={job} />}
    {record && <section className="record-details"><div className="section-title"><div><small>MY NEXT STEP</small><h2>応募・面接の記録</h2></div><span>入力内容は自動保存されます</span></div><div className="record-detail-grid"><label><span>現在の状態</span><select value={record.applicationStatus} onChange={(event) => onUpdate(record.id, { applicationStatus: event.target.value as SavedAnalysis["applicationStatus"] })}><option value="interested">気になる</option><option value="planning">応募予定</option><option value="applied">応募済み</option><option value="interview">面接予定</option><option value="completed">面接済み</option><option value="passed">見送り</option></select></label><label><span>面接日</span><input type="date" value={record.interviewDate} onChange={(event) => onUpdate(record.id, { interviewDate: event.target.value, interviewStatus: event.target.value ? "scheduled" : "not_scheduled", applicationStatus: event.target.value ? "interview" : record.applicationStatus })} /></label><label><span>タグ（任意）</span><input value={record.tags.join("、")} onChange={(event) => onUpdate(record.id, { tags: event.target.value.split(/[,、]/).map((value) => value.trim()).filter(Boolean) })} placeholder="例：本命、リモート" /></label><label className="wide"><span>個人メモ</span><textarea value={record.notes} onChange={(event) => onUpdate(record.id, { notes: event.target.value })} placeholder="志望動機、確認したいこと、面接後の気づきなど" /></label></div></section>}
  </div>;
}

type CheckData = { tone: Tone; toneLabel?: string; label: string; title: string; jobValue: string; dataLabel: string; dataValue: string; message: string; question: string; source: string };

function buildChecks(job: JobData, isDemo: boolean, aiAnalysis?: AiAnalysis): CheckData[] {
  if (aiAnalysis?.insights.length) return aiAnalysis.insights.map((insight) => ({
    tone: insight.severity === "attention" ? "yellow" : insight.severity === "positive" ? "green" : "gray",
    toneLabel: insight.severity === "attention" ? "面接で確認をおすすめ" : insight.severity === "positive" ? "求人票の記載が明確" : "求人票の記載が不足",
    label: "千問AI 求人票解析",
    title: insight.title,
    jobValue: insight.evidence,
    dataLabel: "AIによる整理",
    dataValue: insight.severity === "attention" ? "確認推奨" : insight.severity === "positive" ? "記載あり" : "情報不足",
    message: insight.reason,
    question: insight.question,
    source: `求人票 / ${aiAnalysis.model}`,
  }));
  const items: CheckData[] = [];
  if (job.fixedOvertime) items.push({ tone: "yellow", label: "求人票チェック", title: "固定残業の内訳", jobValue: job.fixedOvertime, dataLabel: "基本給・固定残業金額", dataValue: "記載内容を要確認", message: "固定残業代の金額、対応時間、超過分の支給方法を確認すると安心です。", question: "固定残業代の金額と、超過分の支給方法を教えていただけますか？", source: "求人票" });
  if (job.claims.some((claim) => claim.includes("残業少なめ"))) items.push({ tone: isDemo ? "yellow" : "gray", label: "公開データ照合", title: "残業時間", jobValue: "「残業少なめ」", dataLabel: "月平均残業時間", dataValue: isDemo ? "28.6時間 / 月" : "公開データなし", message: isDemo ? "会社全体の表示サンプルと求人の表現には、確認したい差があります。" : "比較できる公開データがないため、求人票の記載だけでは判断できません。", question: "配属予定部署の月平均残業時間を教えていただけますか？", source: isDemo ? "しょくばらぼ（架空サンプル）" : "未取得" });
  if (job.claims.some((claim) => claim.includes("有給"))) items.push({ tone: isDemo ? "green" : "gray", label: "公開データ照合", title: "有給休暇の取得", jobValue: "「有給を取得しやすい」", dataLabel: "有給休暇取得率", dataValue: isDemo ? "78%" : "公開データなし", message: isDemo ? "表示サンプル上では、大きな確認ポイントは見当たりません。部署単位の状況は別途確認できます。" : "公開情報がないため比較できません。", question: "配属予定部署では、年間で何日程度の有給を取得されていますか？", source: isDemo ? "しょくばらぼ（架空サンプル）" : "未取得" });
  if (!job.holidays) items.push({ tone: "gray", label: "求人票チェック", title: "年間休日", jobValue: "求人票に記載なし", dataLabel: "確認できる情報", dataValue: "なし", message: "年間休日の記載がないため、実際の休日数を確認する価値があります。", question: "年間休日と、休日出勤が発生する場合の振替方法を教えていただけますか？", source: "求人票" });
  items.push({ tone: "gray", label: "求人票チェック", title: "配属部署の定着状況", jobValue: job.claims.find((claim) => claim.includes("長く")) ? "「長く働ける」" : "記載なし", dataLabel: "部署単位の定着情報", dataValue: "公開データなし", message: "会社全体の数値があっても、配属部署の状況と同じとは限りません。", question: "このポジションの直近3年間の退職理由で多いものを教えていただけますか？", source: "部署データ未公開" });
  return items;
}

function StatusLegend() { return <div className="legend"><span className="green"><i />記載が明確</span><span className="yellow"><i />確認おすすめ</span><span className="gray"><i />記載不足</span></div>; }

function CheckItem({ tone, toneLabel: customToneLabel, label, title, jobValue, dataLabel, dataValue, message, question, source, copy, copied }: { tone: Tone; toneLabel?: string; label: string; title: string; jobValue: string; dataLabel: string; dataValue: string; message: string; question: string; source: string; copy: (value: string) => void; copied: string }) {
  const toneLabel = customToneLabel || (tone === "green" ? "公開データ上、大きな差なし" : tone === "yellow" ? "面接で確認をおすすめ" : "比較できるデータなし");
  return <article className={`new-check ${tone}`}><div className="check-top"><span className="check-tone"><i />{toneLabel}</span><small>{label}</small></div><h3>{title}</h3><div className="comparison-row"><div><small>求人票</small><b>{jobValue}</b></div><span>→</span><div><small>{dataLabel}</small><b>{dataValue}</b></div></div><p>{message}</p><div className="question-strip"><div><small>面接で聞く</small><b>{question}</b></div><button onClick={() => copy(question)}>{copied === question ? "コピー済み ✓" : "コピー"}</button></div><details><summary>根拠を見る <span>＋</span></summary><div className="evidence-grid"><div><small>求人票原文</small><p>{jobValue}</p></div><div><small>比較情報</small><p>{dataLabel}：{dataValue}</p></div><div><small>SOURCE</small><p>{source}</p></div></div></details></article>;
}

function PublicData({ isDemo }: { isDemo: boolean }) {
  const rows = isDemo ? [["月平均残業時間", "28.6時間", "2025年度"], ["有給休暇取得率", "78%", "2025年度"], ["平均勤続年数", "7.2年", "2025年度"], ["新卒3年定着率", "62%", "2025年度"], ["男女賃金差", "未公開", "—"], ["平均年齢", "未公開", "—"]] : [];
  return <section className="report-section"><div className="section-title"><div><small>PUBLIC WORKPLACE DATA</small><h2>公開されている職場データ</h2></div></div>{isDemo ? <><div className="demo-warning"><b>表示サンプル</b><span>ここに表示される企業と数値はすべて架空です。実在企業の公開データではありません。</span></div><div className="public-grid">{rows.map(([label, value, year]) => <article key={label} className={value === "未公開" ? "muted" : ""}><span>{label}</span><b>{value}</b><div><small>SOURCE: しょくばらぼ</small><small>{year}</small></div></article>)}</div></> : <div className="public-empty"><span>◌</span><h3>PUBLIC DATA NOT FOUND</h3><p>企業を特定できなかったため、公開情報との比較は行っていません。</p><div><b>表示中のレポートについて</b><span>求人票に記載された条件だけを使って、面接前の確認ポイントを整理しています。</span></div></div>}</section>;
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
  const persistQuestions = (next: string[]) => { setQuestions(next); if (record) onUpdate(record.id, { questions: next }); };
  const add = () => { if (custom.trim()) { persistQuestions([...questions, custom.trim()]); setCustom(""); } };
  const changeQuestion = (index: number, value: string) => { const previous = questions[index]; persistQuestions(questions.map((item, i) => i === index ? value : item)); if (record && previous !== value && record.answers[previous]) { const answers = { ...record.answers, [value]: record.answers[previous] }; delete answers[previous]; onUpdate(record.id, { answers }); } };
  return <div className="view"><button className="back-link" onClick={onBack}>← レポートに戻る</button><header className="view-header"><div><p className="kicker"><span /> INTERVIEW KIT</p><h1>質問して、<br />回答を残す。</h1><p>{job.company || "この企業"} · 面接でそのまま使える形に編集できます。</p></div><div className="question-header-actions"><button className="secondary-button" onClick={() => downloadText(`interview-${job.company || "questions"}.txt`, questions.map((q, i) => `${i + 1}. ${q}`).join("\n\n"))}>書き出し</button><button className="primary-button compact" onClick={() => copy(questions.map((q, i) => `${i + 1}. ${q}`).join("\n"))}>{copied.includes("1. ") ? "コピー済み ✓" : "すべてコピー"}</button></div></header><div className="question-editor">{questions.map((question, index) => <article key={`${index}-${question.slice(0, 12)}`}><span>{String(index + 1).padStart(2, "0")}</span><div><textarea value={question} onChange={(event) => changeQuestion(index, event.target.value)} /><small>質問文は自由に編集できます。</small>{record && <textarea className="answer-input" value={record.answers[question] || ""} onChange={(event) => onUpdate(record.id, { answers: { ...record.answers, [question]: event.target.value } })} placeholder="面接官の回答をここに記録" />}</div><button aria-label="質問をコピー" onClick={() => copy(question)}>{copied === question ? "✓" : "❐"}</button></article>)}<div className="add-question"><input value={custom} onChange={(event) => setCustom(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") add(); }} placeholder="自分の質問を追加" /><button onClick={add}>追加 ＋</button></div></div></div>;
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
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> ANALYSIS HISTORY</p><h1>求人と面接の記録を<br />ひとつにまとめる。</h1><p>{records.filter((record) => !record.deleted).length}件の分析をこの端末に保存中。</p></div><button className="primary-button" onClick={onNew}>新規分析 <span>＋</span></button></header><div className="history-controls"><div className="history-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="会社名、職種、タグで検索" /></div><div className="history-filters">{[["active", "すべて"], ["favorite", "お気に入り"], ["archived", "アーカイブ"], ["trash", "ゴミ箱"]].map(([value, label]) => <button key={value} className={filter === value ? "active" : ""} onClick={() => { setFilter(value as typeof filter); setSelected([]); }}>{label}</button>)}</div></div>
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
  const salaryA = parseMonthlySalary(a.salary); const salaryB = parseMonthlySalary(b.salary);
  const holidayA = Number(a.holidays.match(/\d+/)?.[0] || 0); const holidayB = Number(b.holidays.match(/\d+/)?.[0] || 0);
  const highlights = [{ label: "月額給与", value: salaryA && salaryB ? `${salaryA === salaryB ? "差なし" : salaryA > salaryB ? `Aが約¥${(salaryA - salaryB).toLocaleString()}高い` : `Bが約¥${(salaryB - salaryA).toLocaleString()}高い`}` : "両方の月額給与が必要" }, { label: "年間休日", value: holidayA && holidayB ? `${holidayA === holidayB ? "差なし" : holidayA > holidayB ? `Aが${holidayA - holidayB}日多い` : `Bが${holidayB - holidayA}日多い`}` : "両方の年間休日が必要" }];
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> OFFER COMPARE</p><h1>2つ選ぶだけで、<br />違いが分かる。</h1><p>どちらが良いかは決めず、求人票に書かれた条件だけを整理します。</p></div></header>{records.some((record) => !record.deleted && !record.archived) && <div className="compare-picker"><label><span>COMPANY A</span><select value={selectedA} onChange={(event) => choose("a", event.target.value)}><option value="">新しい求人を入力</option>{records.filter((r) => !r.deleted && !r.archived).map((r) => <option value={r.id} key={r.id}>{r.job.company} / {r.job.position}</option>)}</select></label><label><span>COMPANY B</span><select value={selectedB} onChange={(event) => choose("b", event.target.value)}><option value="">新しい求人を入力</option>{records.filter((r) => !r.deleted && !r.archived).map((r) => <option value={r.id} key={r.id}>{r.job.company} / {r.job.position}</option>)}</select></label></div>}<div className="compare-inputs"><OfferInput label="A" value={aText} setValue={setAText} job={a} /><OfferInput label="B" value={bText} setValue={setBText} job={b} /></div><div className="difference-highlights">{highlights.map((item) => <article key={item.label}><small>{item.label}</small><b>{item.value}</b></article>)}</div><section className="difference-card"><div className="section-title"><div><small>DIFFERENCE</small><h2>条件の違い</h2></div><span>公開データは未接続のため、求人票の記載のみ比較</span></div><div className="difference-table"><div className="table-head"><span>項目</span><b>COMPANY A</b><b>COMPANY B</b></div>{[["会社名", a.company, b.company], ["職種", a.position, b.position], ["給与", a.salary, b.salary], ["固定残業", a.fixedOvertime || "記載なし", b.fixedOvertime || "記載なし"], ["勤務時間", a.workingHours, b.workingHours], ["年間休日", a.holidays, b.holidays]].map(([label, av, bv]) => <div className="table-row" key={label}><span>{label}</span><b>{av || "未記載"}</b><b>{bv || "未記載"}</b></div>)}</div></section><section className="priority-card"><small>YOUR PRIORITY</small><h2>あなたは何を重視しますか？</h2><p>大切な順にタップしてください。選んだ順番を面接準備に使えます。</p>{priorities.length > 0 && <ol className="priority-order">{priorities.map((item) => <li key={item}>{item}</li>)}</ol>}<div>{["給与の高さ", "働く時間", "休日", "働く場所", "長く働けること", "雇用の安定性"].map((item) => <button key={item} className={priorities.includes(item) ? "selected" : ""} onClick={() => toggle(item)}>{item}<span>{priorities.includes(item) ? priorities.indexOf(item) + 1 : "＋"}</span></button>)}</div></section></div>;
}

function jobToText(job: JobData) { return [job.company, job.position, job.salary, job.fixedOvertime, job.workingHours, job.holidays, job.location, job.employment, job.benefits, job.description, ...job.claims].filter(Boolean).join("\n"); }

function OfferInput({ label, value, setValue, job }: { label: string; value: string; setValue: (value: string) => void; job: JobData }) {
  return <section className="offer-input"><div><span>COMPANY {label}</span><b>{job.company || "会社名未記載"}</b></div><textarea value={value} onChange={(event) => setValue(event.target.value)} aria-label={`比較する求人${label}のテキスト`} /><small>求人票のテキストを貼り付けると、比較表に自動反映されます。</small></section>;
}

function SourcesView() {
  return <div className="view"><header className="view-header"><div><p className="kicker"><span /> DATA SOURCES</p><h1>どの情報を、<br />どこから見ているか。</h1><p>公開データを使った項目には、出典・年度・取得範囲を表示します。</p></div></header><div className="source-cards">{sourceItems.map((source, index) => <article key={source.name}><span>0{index + 1}</span><div><small>SOURCE</small><h2>{source.name}</h2></div><p>{source.about}</p><b>{source.owner}</b></article>)}</div><section className="source-policy"><div><small>DATA POLICY</small><h2>データがないときは、<br />「未公開」と表示します。</h2></div><p>数値を推測したり、似た名前の企業の情報を自動で使用したりしません。比較に使う企業は、必ずユーザーが確認します。</p></section></div>;
}
