import { FormEvent, useEffect, useMemo, useState } from "react";

type FeedbackForm = {
  name: string;
  grade: string;
  subject: string;
  topic: string;
  performance: string;
  mastery: string;
  strength: string;
  problem: string;
  suggestion: string;
  tone: string;
  length: string;
};

type HistoryItem = {
  id: string;
  createdAt: string;
  form: FeedbackForm;
  feedback: string;
};

const emptyForm: FeedbackForm = {
  name: "",
  grade: "",
  subject: "",
  topic: "",
  performance: "",
  mastery: "",
  strength: "",
  problem: "",
  suggestion: "",
  tone: "温和鼓励",
  length: "120字以内"
};

const performanceOptions = ["专注", "积极", "一般", "分心"];
const masteryOptions = ["掌握很好", "基本掌握", "需要巩固", "暂未掌握"];
const toneOptions = ["温和鼓励", "正式客观", "直接提醒", "简短微信风"];
const lengthOptions = ["80字以内", "120字以内", "180字以内"];
const phraseGroups: Array<{ field: "strength" | "problem" | "suggestion"; title: string; phrases: string[] }> = [
  {
    field: "strength",
    title: "课堂亮点",
    phrases: ["主动回答问题", "听讲比较专注", "解题思路清楚", "能跟上课堂节奏", "愿意尝试新方法"]
  },
  {
    field: "problem",
    title: "存在问题",
    phrases: ["计算时偶尔粗心", "步骤书写不够完整", "概念理解还需巩固", "注意力容易分散", "审题不够细致"]
  },
  {
    field: "suggestion",
    title: "课后建议",
    phrases: ["完成 5 道同类练习", "复盘今天的错题", "口述一遍解题思路", "注意写清关键步骤", "下次课前先预习相关内容"]
  }
];
const polishActions = ["更短一点", "更口语", "更委婉", "更具体", "去掉emoji"];
const historyKey = "feedback-generator-history";

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(historyKey);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  localStorage.setItem(historyKey, JSON.stringify(items.slice(0, 20)));
}

function App() {
  const [form, setForm] = useState<FeedbackForm>(emptyForm);
  const [feedback, setFeedback] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [polishing, setPolishing] = useState("");
  const [error, setError] = useState("");
  const [copyText, setCopyText] = useState("复制反馈");

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const requiredMissing = useMemo(() => {
    const required: Array<keyof FeedbackForm> = ["name", "subject", "topic", "performance", "mastery"];
    return required.some((key) => !form[key].trim());
  }, [form]);

  const updateField = (field: keyof FeedbackForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const appendPhrase = (field: "strength" | "problem" | "suggestion", phrase: string) => {
    setForm((current) => {
      const currentValue = current[field].trim();
      if (currentValue.includes(phrase)) return current;

      return {
        ...current,
        [field]: currentValue ? `${currentValue}；${phrase}` : phrase
      };
    });
  };

  const addHistory = (nextFeedback: string, nextForm: FeedbackForm) => {
    const item: HistoryItem = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      form: nextForm,
      feedback: nextFeedback
    };
    const nextHistory = [item, ...history].slice(0, 20);
    setHistory(nextHistory);
    saveHistory(nextHistory);
  };

  const generateFeedback = async () => {
    setError("");
    setCopyText("复制反馈");

    if (requiredMissing) {
      setError("请先填写学生姓名、学科、本节课内容、课堂表现和掌握情况。");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/generate-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "生成失败，请稍后重试。");
      }

      setFeedback(data.feedback);
      addHistory(data.feedback, form);
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络异常，请检查后端服务是否启动。");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void generateFeedback();
  };

  const copyFeedback = async () => {
    if (!feedback.trim()) return;
    try {
      await navigator.clipboard.writeText(feedback);
      setCopyText("已复制");
      window.setTimeout(() => setCopyText("复制反馈"), 1600);
    } catch {
      setError("复制失败，请手动选中文本复制。");
    }
  };

  const polishFeedback = async (instruction: string) => {
    if (!feedback.trim()) return;

    setError("");
    setCopyText("复制反馈");
    setPolishing(instruction);

    try {
      const response = await fetch("/api/polish-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback,
          instruction,
          form
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "润色失败，请稍后重试。");
      }

      setFeedback(data.feedback);
    } catch (err) {
      setError(err instanceof Error ? err.message : "网络异常，请检查后端服务是否启动。");
    } finally {
      setPolishing("");
    }
  };

  const clearForm = () => {
    setForm(emptyForm);
    setFeedback("");
    setError("");
    setCopyText("复制反馈");
    setPolishing("");
  };

  const restoreHistory = (item: HistoryItem) => {
    setForm(item.form);
    setFeedback(item.feedback);
    setError("");
    setCopyText("复制反馈");
  };

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="topbar">
          <div>
            <p className="eyebrow">Teacher Feedback MVP</p>
            <h1>教培课后反馈生成器</h1>
          </div>
          <span className="status-pill">本地 Demo</span>
        </div>

        <div className="layout">
          <form className="panel form-panel" onSubmit={handleSubmit}>
            <div className="section-title">
              <h2>课堂信息</h2>
              <p>填写越具体，反馈越像老师本人写的。</p>
            </div>

            <div className="grid two">
              <label>
                学生姓名 <span>*</span>
                <input value={form.name} onChange={(e) => updateField("name", e.target.value)} placeholder="如：小明" />
              </label>
              <label>
                年级
                <input value={form.grade} onChange={(e) => updateField("grade", e.target.value)} placeholder="如：三年级" />
              </label>
              <label>
                学科 <span>*</span>
                <input value={form.subject} onChange={(e) => updateField("subject", e.target.value)} placeholder="如：数学" />
              </label>
              <label>
                本节课内容 <span>*</span>
                <input value={form.topic} onChange={(e) => updateField("topic", e.target.value)} placeholder="如：分数初步认识" />
              </label>
            </div>

            <div className="grid two">
              <label>
                课堂表现 <span>*</span>
                <select value={form.performance} onChange={(e) => updateField("performance", e.target.value)}>
                  <option value="">请选择</option>
                  {performanceOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                掌握情况 <span>*</span>
                <select value={form.mastery} onChange={(e) => updateField("mastery", e.target.value)}>
                  <option value="">请选择</option>
                  {masteryOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                语气
                <select value={form.tone} onChange={(e) => updateField("tone", e.target.value)}>
                  {toneOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                字数
                <select value={form.length} onChange={(e) => updateField("length", e.target.value)}>
                  {lengthOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              课堂亮点
              <textarea value={form.strength} onChange={(e) => updateField("strength", e.target.value)} placeholder="如：能主动回答问题，解题思路清楚" />
            </label>
            <label>
              存在问题
              <textarea value={form.problem} onChange={(e) => updateField("problem", e.target.value)} placeholder="如：计算时偶尔粗心，步骤书写不够完整" />
            </label>
            <label>
              课后建议
              <textarea value={form.suggestion} onChange={(e) => updateField("suggestion", e.target.value)} placeholder="如：课后完成 5 道同类练习，注意写清步骤" />
            </label>

            <div className="phrase-panel">
              <div className="section-title compact">
                <h2>常用短语</h2>
                <p>点击后会追加到对应输入框。</p>
              </div>
              {phraseGroups.map((group) => (
                <div className="phrase-group" key={group.field}>
                  <strong>{group.title}</strong>
                  <div className="chip-row">
                    {group.phrases.map((phrase) => (
                      <button key={phrase} type="button" className="chip-button" onClick={() => appendPhrase(group.field, phrase)}>
                        {phrase}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {error && <div className="error-box">{error}</div>}

            <div className="button-row">
              <button type="submit" className="primary" disabled={loading}>
                {loading ? "生成中..." : "生成课后反馈"}
              </button>
              <button type="button" onClick={() => void generateFeedback()} disabled={loading || requiredMissing}>
                重新生成
              </button>
              <button type="button" onClick={clearForm}>
                清空表单
              </button>
            </div>
          </form>

          <aside className="side-stack">
            <section className="panel result-panel">
              <div className="section-title">
                <h2>生成结果</h2>
                <p>可以直接修改后复制给家长。</p>
              </div>
              <textarea
                className="feedback-area"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="生成后的课后反馈会显示在这里。"
              />
              <div className="polish-toolbar">
                {polishActions.map((action) => (
                  <button
                    key={action}
                    type="button"
                    className="polish-button"
                    onClick={() => void polishFeedback(action)}
                    disabled={!feedback.trim() || Boolean(polishing)}
                  >
                    {polishing === action ? "处理中..." : action}
                  </button>
                ))}
              </div>
              <button type="button" className="copy-button" onClick={() => void copyFeedback()} disabled={!feedback.trim()}>
                {copyText}
              </button>
            </section>

            <section className="panel history-panel">
              <div className="section-title">
                <h2>最近历史</h2>
                <p>最多保存 20 条，点击可恢复。</p>
              </div>
              {history.length === 0 ? (
                <p className="empty">暂无生成记录</p>
              ) : (
                <div className="history-list">
                  {history.map((item) => (
                    <button key={item.id} type="button" className="history-item" onClick={() => restoreHistory(item)}>
                      <strong>
                        {item.form.name || "未命名"} · {item.form.subject || "未填写学科"}
                      </strong>
                      <span>{new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false })}</span>
                      <p>{item.feedback}</p>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      </section>
    </main>
  );
}

export default App;
