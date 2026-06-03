import cors from "cors";
import dotenv from "dotenv";
import express, { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import OpenAI from "openai";

const envPath = findEnvPath();
dotenv.config(envPath ? { path: envPath } : undefined);

type FeedbackRequest = {
  name: string;
  grade?: string;
  subject: string;
  topic: string;
  performance: string;
  mastery: string;
  strength?: string;
  problem?: string;
  suggestion?: string;
  tone?: string;
  length?: string;
};

type PolishRequest = {
  feedback: string;
  instruction: string;
  form?: Partial<FeedbackRequest>;
};

const app = express();
const port = Number(process.env.PORT) || 3001;
const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
const apiMode = readApiMode(process.env.OPENAI_API_MODE);
const systemPrompt = "你是一名专业、温和、真实的教培老师。你会写适合直接复制到微信发给家长的中文课后反馈。可以加入适当的emoji以增加亲和力，但不要过度使用。";

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post("/api/generate-feedback", async (req: Request, res: Response) => {
  const body = normalizeBody(req.body);
  const validationError = validateFeedbackRequest(body);

  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({ error: "后端未配置 OPENAI_API_KEY，请在 server/.env 中配置后重启服务。" });
    return;
  }

  try {
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: normalizeBaseURL(process.env.OPENAI_BASE_URL, apiMode)
    });

    const feedback = await generateFeedback(client, body as FeedbackRequest);
    if (!feedback) {
      res.status(502).json({ error: "LLM 未返回有效内容，请稍后重试。" });
      return;
    }

    res.json({ feedback });
  } catch (error) {
    const apiError = readApiError(error);
    console.error("OpenAI request failed:", apiError);
    res.status(502).json({ error: buildUserFacingError(apiError) });
  }
});

app.post("/api/polish-feedback", async (req: Request, res: Response) => {
  const body = normalizePolishBody(req.body);
  const validationError = validatePolishRequest(body);

  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({ error: "后端未配置 OPENAI_API_KEY，请在 server/.env 中配置后重启服务。" });
    return;
  }

  try {
    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: normalizeBaseURL(process.env.OPENAI_BASE_URL, apiMode)
    });

    const feedback = await polishFeedback(client, body as PolishRequest);
    if (!feedback) {
      res.status(502).json({ error: "LLM 未返回有效内容，请稍后重试。" });
      return;
    }

    res.json({ feedback });
  } catch (error) {
    const apiError = readApiError(error);
    console.error("OpenAI polish request failed:", apiError);
    res.status(502).json({ error: buildUserFacingError(apiError) });
  }
});

app.listen(port, () => {
  console.log(`Feedback server is running at http://localhost:${port}`);
});

function findEnvPath(): string | undefined {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "server/.env"),
    path.resolve(currentDir, "../.env")
  ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}

function readApiMode(value: string | undefined): "chat" | "responses" {
  return value === "responses" ? "responses" : "chat";
}

function normalizeBaseURL(baseURL: string | undefined, mode: "chat" | "responses"): string | undefined {
  if (!baseURL || mode === "responses") return baseURL;

  return baseURL.replace(
    "/api/v2/apps/protocols/compatible-mode/v1",
    "/compatible-mode/v1"
  );
}

async function generateFeedback(client: OpenAI, input: FeedbackRequest): Promise<string> {
  if (apiMode === "responses") {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: buildPrompt(input)
        }
      ],
      temperature: 0.7,
      max_output_tokens: 500
    });

    return response.output_text?.trim() || "";
  }

  const response = await client.chat.completions.create({
    model,
    messages: [
      {
        role: "system",
        content: systemPrompt
      },
      {
        role: "user",
        content: buildPrompt(input)
      }
    ],
    temperature: 0.7,
    max_tokens: 500
  });

  const content = response.choices[0]?.message.content;
  return typeof content === "string" ? content.trim() : "";
}

async function polishFeedback(client: OpenAI, input: PolishRequest): Promise<string> {
  if (apiMode === "responses") {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: buildPolishPrompt(input)
        }
      ],
      temperature: 0.5,
      max_output_tokens: 500
    });

    return response.output_text?.trim() || "";
  }

  const response = await client.chat.completions.create({
    model,
    messages: [
      {
        role: "system",
        content: systemPrompt
      },
      {
        role: "user",
        content: buildPolishPrompt(input)
      }
    ],
    temperature: 0.5,
    max_tokens: 500
  });

  const content = response.choices[0]?.message.content;
  return typeof content === "string" ? content.trim() : "";
}

function readApiError(error: unknown): { message: string; status?: number; code?: string } {
  const source = error as { message?: unknown; status?: unknown; code?: unknown };
  return {
    message: typeof source.message === "string" ? source.message : "未知错误",
    status: typeof source.status === "number" ? source.status : undefined,
    code: typeof source.code === "string" ? source.code : undefined
  };
}

function buildUserFacingError(error: { status?: number }): string {
  if (error.status === 401) {
    return "LLM 认证失败，请检查 API Key、OPENAI_BASE_URL、OPENAI_API_MODE 是否属于同一个服务商和接口模式。";
  }

  return "生成失败，请检查 API Key、模型配置或网络状态后重试。";
}

function normalizeBody(body: unknown): Partial<FeedbackRequest> {
  if (!body || typeof body !== "object") return {};

  const source = body as Record<string, unknown>;
  return {
    name: readString(source.name),
    grade: readString(source.grade),
    subject: readString(source.subject),
    topic: readString(source.topic),
    performance: readString(source.performance),
    mastery: readString(source.mastery),
    strength: readString(source.strength),
    problem: readString(source.problem),
    suggestion: readString(source.suggestion),
    tone: readString(source.tone),
    length: readString(source.length)
  };
}

function normalizePolishBody(body: unknown): Partial<PolishRequest> {
  if (!body || typeof body !== "object") return {};

  const source = body as Record<string, unknown>;
  return {
    feedback: readString(source.feedback),
    instruction: readString(source.instruction),
    form: normalizeBody(source.form)
  };
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validateFeedbackRequest(body: Partial<FeedbackRequest>): string | null {
  const requiredFields: Array<[keyof FeedbackRequest, string]> = [
    ["name", "学生姓名"],
    ["subject", "学科"],
    ["topic", "本节课内容"],
    ["performance", "课堂表现"],
    ["mastery", "掌握情况"]
  ];

  for (const [key, label] of requiredFields) {
    if (!body[key]) return `缺少必填字段：${label}`;
  }

  const allowedPerformance = ["专注", "积极", "一般", "分心"];
  const allowedMastery = ["掌握很好", "基本掌握", "需要巩固", "暂未掌握"];
  const allowedTone = ["温和鼓励", "正式客观", "直接提醒", "简短微信风", ""];
  const allowedLength = ["80字以内", "120字以内", "180字以内", ""];

  if (body.performance && !allowedPerformance.includes(body.performance)) return "课堂表现选项无效。";
  if (body.mastery && !allowedMastery.includes(body.mastery)) return "掌握情况选项无效。";
  if (body.tone && !allowedTone.includes(body.tone)) return "语气选项无效。";
  if (body.length && !allowedLength.includes(body.length)) return "字数选项无效。";

  return null;
}

function validatePolishRequest(body: Partial<PolishRequest>): string | null {
  if (!body.feedback) return "缺少需要润色的反馈内容。";
  if (!body.instruction) return "缺少润色要求。";

  const allowedInstructions = ["更短一点", "更口语", "更委婉", "更具体", "去掉emoji"];
  if (!allowedInstructions.includes(body.instruction)) return "润色要求选项无效。";

  return null;
}

function buildPrompt(input: FeedbackRequest): string {
  return `
请根据老师输入的信息生成一段发给家长的课后反馈。

要求：
- 中文输出
- 语气自然，不要像 AI 套话
- 先肯定表现，再说明问题，最后给出建议
- 不要过度夸张
- 不要编造输入中没有的信息
- 根据 tone 调整语气
- 根据 length 控制字数
- 适合直接复制到微信发给家长
- 只输出反馈正文，不要输出标题、解释或项目符号

老师输入：
- 学生姓名 name：${input.name}
- 年级 grade：${input.grade || "未填写"}
- 学科 subject：${input.subject}
- 本节课内容 topic：${input.topic}
- 课堂表现 performance：${input.performance}
- 掌握情况 mastery：${input.mastery}
- 课堂亮点 strength：${input.strength || "未填写"}
- 存在问题 problem：${input.problem || "未填写"}
- 课后建议 suggestion：${input.suggestion || "未填写"}
- 语气 tone：${input.tone || "温和鼓励"}
- 字数 length：${input.length || "120字以内"}
`.trim();
}

function buildPolishPrompt(input: PolishRequest): string {
  const form = input.form || {};

  return `
请根据润色要求改写下面这段课后反馈。

要求：
- 只输出改写后的反馈正文
- 保留原意，不要编造新课堂事实
- 仍然适合直接复制到微信发给家长
- 如果有学生姓名、学科、课堂内容等上下文，可以自然保留
- 润色要求：${input.instruction}

课堂上下文：
- 学生姓名 name：${form.name || "未填写"}
- 年级 grade：${form.grade || "未填写"}
- 学科 subject：${form.subject || "未填写"}
- 本节课内容 topic：${form.topic || "未填写"}
- 课堂表现 performance：${form.performance || "未填写"}
- 掌握情况 mastery：${form.mastery || "未填写"}
- 课堂亮点 strength：${form.strength || "未填写"}
- 存在问题 problem：${form.problem || "未填写"}
- 课后建议 suggestion：${form.suggestion || "未填写"}

原反馈：
${input.feedback}
`.trim();
}
