# 教培课后反馈生成器 MVP

一个本地运行的网页 Demo：老师填写学生课堂表现信息，后端调用 OpenAI 生成适合发给家长的课后反馈。前端保存最近 20 条历史记录到 LocalStorage。

## 安装依赖

```bash
npm install
```

## 配置 `.env`

复制示例文件到后端目录：

```bash
cp .env.example server/.env
```

编辑 `server/.env`：

```env
OPENAI_API_KEY=你的 OpenAI API Key
OPENAI_MODEL=gpt-4o-mini
PORT=3001
```

如果接入 Qwen/DashScope 这类 OpenAI-compatible 服务，可以改成：

```env
OPENAI_API_KEY=你的 DashScope API Key
OPENAI_MODEL=qwen3.6-plus
OPENAI_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
OPENAI_API_MODE=chat
PORT=3001
```

`OPENAI_API_MODE` 默认为 `chat`。只有在模型和服务商明确支持 Responses API 时，才改成 `responses`，并搭配对应的 Responses 专用 base URL。

如果接入 DeepSeek API，可以改成：

```env
OPENAI_API_KEY=你的 DeepSeek API Key
OPENAI_MODEL=deepseek-v4-flash
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_API_MODE=chat
PORT=3001
```

`OPENAI_API_KEY` 只会被后端读取，不会暴露给前端。没有配置 key 时，后端会返回清晰错误，不会崩溃。

## 启动前端和后端

同时启动：

```bash
npm run dev
```

也可以分开启动：

```bash
npm run dev --workspace server
npm run dev --workspace client
```

默认地址：

- 前端：http://localhost:5173
- 后端：http://localhost:3001

Vite 已配置代理，前端请求 `/api` 会转发到后端。

## 测试接口

```bash
curl -X POST http://localhost:3001/api/generate-feedback \
  -H "Content-Type: application/json" \
  -d '{
    "name": "小明",
    "grade": "三年级",
    "subject": "数学",
    "topic": "分数初步认识",
    "performance": "积极",
    "mastery": "基本掌握",
    "strength": "能主动回答问题",
    "problem": "计算时偶尔粗心",
    "suggestion": "课后完成 5 道同类练习",
    "tone": "温和鼓励",
    "length": "120字以内"
  }'
```

返回格式：

```json
{
  "feedback": "生成后的课后反馈"
}
```

## 项目目录

```text
feedback-demo/
  package.json
  .env.example
  README.md
  client/
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    src/
      App.tsx
      main.tsx
      styles.css
  server/
    package.json
    tsconfig.json
    src/
      index.ts
```

## 常用命令

```bash
npm run typecheck
npm run build
```
