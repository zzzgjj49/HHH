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

type AiInsight = {
  severity: "attention" | "missing" | "positive";
  title: string;
  evidence: string;
  reason: string;
  question: string;
};

const MAX_TEXT_LENGTH = 40_000;
const MAX_IMAGE_LENGTH = 8_000_000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 8;
const requestWindows = new Map<string, { count: number; resetAt: number }>();

function asString(value: unknown, max = 2_000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function asStringList(value: unknown, limit: number) {
  return Array.isArray(value)
    ? value.map((item) => asString(item, 300)).filter(Boolean).slice(0, limit)
    : [];
}

function cleanJson(value: string) {
  return value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

function rateLimited(request: Request) {
  const key = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "local";
  const now = Date.now();
  const current = requestWindows.get(key);
  if (!current || now >= current.resetAt) {
    requestWindows.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > MAX_REQUESTS_PER_WINDOW;
}

function normalizeResult(value: unknown) {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const rawJob = raw.job && typeof raw.job === "object" ? raw.job as Record<string, unknown> : {};
  const job: JobData = {
    company: asString(rawJob.company),
    position: asString(rawJob.position),
    salary: asString(rawJob.salary),
    fixedOvertime: asString(rawJob.fixedOvertime),
    workingHours: asString(rawJob.workingHours),
    holidays: asString(rawJob.holidays),
    location: asString(rawJob.location),
    employment: asString(rawJob.employment),
    benefits: asString(rawJob.benefits),
    description: asString(rawJob.description),
    claims: asStringList(rawJob.claims, 8),
  };
  const insights: AiInsight[] = Array.isArray(raw.insights)
    ? raw.insights.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const insight = item as Record<string, unknown>;
        const severity = ["attention", "missing", "positive"].includes(String(insight.severity))
          ? insight.severity as AiInsight["severity"]
          : "missing";
        const title = asString(insight.title, 120);
        const question = asString(insight.question, 300);
        if (!title || !question) return [];
        return [{
          severity,
          title,
          evidence: asString(insight.evidence, 500) || "求人票に明確な記載なし",
          reason: asString(insight.reason, 500) || "条件を具体的に確認すると、入社後の認識違いを減らせます。",
          question,
        }];
      }).slice(0, 6)
    : [];
  const questions = [...new Set([
    ...asStringList(raw.questions, 6),
    ...insights.map((item) => item.question),
  ])].slice(0, 6);
  const rawConfidence = Number(raw.confidence);
  const confidence = rawConfidence >= 0 && rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence;
  return {
    job,
    summary: asString(raw.summary, 500),
    insights,
    questions,
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, Math.round(confidence))) : 0,
  };
}

export async function POST(request: Request) {
  if (rateLimited(request)) {
    return Response.json({ error: "短時間の解析回数が上限に達しました。10分ほど待ってから再度お試しください。" }, { status: 429 });
  }

  const apiKey = process.env.DASHSCOPE_API_KEY;
  const baseUrl = (process.env.DASHSCOPE_BASE_URL || "https://dashscope-intl.aliyuncs.com/compatible-mode/v1").replace(/\/$/, "");
  const model = process.env.DASHSCOPE_MODEL || "qwen3.8-max";
  if (!apiKey) {
    return Response.json({ error: "AI解析がまだ設定されていません。" }, { status: 503 });
  }

  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_IMAGE_LENGTH + 100_000) {
      return Response.json({ error: "画像サイズが大きすぎます。8MB以下の画像を選んでください。" }, { status: 413 });
    }
    const body = await request.json() as { text?: unknown; imageDataUrl?: unknown };
    const text = asString(body.text, MAX_TEXT_LENGTH);
    const imageDataUrl = asString(body.imageDataUrl, MAX_IMAGE_LENGTH);
    const validImage = /^data:image\/(?:jpeg|png|webp);base64,/i.test(imageDataUrl);
    if (!text && !validImage) {
      return Response.json({ error: "求人票の文章または画像が必要です。" }, { status: 400 });
    }

    const instructions = `あなたは日本の求職者向け求人票解析アシスタントです。求人票に書かれた事実だけを抽出し、曖昧・不足・確認推奨の条件を見つけます。企業の良し悪しを断定せず、法的判断もしません。入力にない情報は推測せず空文字にしてください。必ず日本語のJSONだけを返してください。

JSON形式:
{"job":{"company":"","position":"","salary":"","fixedOvertime":"","workingHours":"","holidays":"","location":"","employment":"","benefits":"","description":"","claims":[]},"summary":"求人の特徴を2文以内","confidence":0,"insights":[{"severity":"attention|missing|positive","title":"","evidence":"求人票の根拠表現","reason":"求職者が確認する理由","question":"面接でそのまま使える丁寧な質問"}],"questions":["特に重要な質問"]}

insightsは重要順に3〜6件、questionsは重複なしで3〜6件。positiveは数値などの条件が明確な場合だけ使ってください。固定残業代は金額・対象時間・超過分支給の3点を確認してください。給与の幅、試用期間、休日、勤務場所、雇用形態、業務範囲に曖昧さがあれば指摘してください。`;
    const userContent: string | Array<Record<string, unknown>> = validImage
      ? [
          { type: "image_url", image_url: { url: imageDataUrl } },
          { type: "text", text: "この求人票画像を読み取り、指定されたJSON形式で解析してください。" },
        ]
      : `次の求人票を解析してください。\n\n${text}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55_000);
    let upstream: Response;
    try {
      upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "system", content: instructions }, { role: "user", content: userContent }],
          response_format: { type: "json_object" },
          enable_thinking: false,
          temperature: 0.1,
          max_tokens: 2200,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error("Qwen analysis failed", upstream.status, detail.slice(0, 500));
      return Response.json({ error: upstream.status === 401 || upstream.status === 403 ? "AI密钥或模型权限无效です。" : "AI解析に失敗しました。少し待ってから再度お試しください。" }, { status: 502 });
    }
    const completion = await upstream.json() as { choices?: Array<{ message?: { content?: string } }>; usage?: unknown };
    const content = completion.choices?.[0]?.message?.content;
    if (!content) throw new Error("Qwen returned no content");
    const analysis = normalizeResult(JSON.parse(cleanJson(content)));
    return Response.json({ analysis, model }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("AI analysis error", error instanceof Error ? error.message : "unknown error");
    const message = error instanceof Error && error.name === "AbortError"
      ? "AI解析がタイムアウトしました。もう一度お試しください。"
      : "AIの回答を読み取れませんでした。もう一度お試しください。";
    return Response.json({ error: message }, { status: 500 });
  }
}
