import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { SUBJECTS } from "@/lib/subjects";
import { mistakeOcrMessages } from "@/lib/prompts";
import { chatComplete, AIError, aiErrorHttpStatus } from "@/lib/ai";

// 约 4.5MB 图片；客户端应先把图片压缩到长边 ≤1280 再上传
const MAX_IMAGE_BASE64 = 6 * 1024 * 1024;
const ALLOWED_MIME = /^image\/(png|jpeg|jpg|webp)$/i;

// 模型按「科目：xx / 题目： / 正文」纯文本格式输出（LaTeX 反斜杠放进 JSON 经常导致解析失败）
function matchSubject(raw: string): string {
  const s = raw
    .replace(/^[\s#>*\-•]+/, "")
    .replace(/^(科目|学科)\s*[:：]\s*/, "")
    .replace(/[*`"'「」“”【】\[\]（）()：:。.\s]/g, "");
  if (!s || s === "无" || s === "未知" || s === "其他" || s.length > 12) return "";
  return (SUBJECTS as readonly string[]).find((x) => s === x || s.startsWith(x) || s.includes(x)) ?? "";
}

function parseOcrText(raw: string): { subject: string; question: string } {
  const lines = raw.replace(/^\s*```[a-z]*\s*$/gim, "").split(/\r?\n/);
  let subject = "";
  let awaitingSubject = false;
  let started = false;
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (started) {
      out.push(line);
      continue;
    }
    if (awaitingSubject) {
      if (!t) continue;
      const hs = matchSubject(t);
      awaitingSubject = false;
      if (hs) {
        subject = hs;
        continue;
      }
    }
    if (!t) continue;
    const sm = /^科目\s*[:：]\s*(.*)$/.exec(t);
    if (sm) {
      // 值既可能写在同行，也可能换行写在下一行
      if (sm[1].trim()) subject = matchSubject(sm[1]);
      else awaitingSubject = true;
      continue;
    }
    const qm = /^题目\s*[:：]\s*(.*)$/.exec(t);
    if (qm) {
      started = true;
      if (qm[1].trim()) out.push(qm[1].trim());
      continue;
    }
    // 模型有时省略「科目：」标签，首行只写科目名（如「数学」后直接跟「题目：」）
    const bare = matchSubject(t);
    if (bare) {
      subject = bare;
      continue;
    }
    started = true;
    out.push(line);
  }
  return { subject, question: out.join("\n").trim() };
}

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ image?: unknown }>(req);
  const raw = typeof body.image === "string" ? body.image.trim() : "";
  if (!raw) return errResponse("请上传题目图片");

  let mime = "image/jpeg";
  let b64 = raw;
  const m = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(raw);
  if (m) {
    mime = m[1].trim().toLowerCase();
    b64 = m[2];
  }
  if (!ALLOWED_MIME.test(mime)) return errResponse("仅支持 JPG、PNG、WebP 格式的图片");
  b64 = b64.replace(/\s+/g, "");
  if (b64.length < 64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return errResponse("图片数据格式不正确");
  if (b64.length > MAX_IMAGE_BASE64) return errResponse("图片过大，请压缩后再试");
  const dataUrl = `data:${mime === "image/jpg" ? "image/jpeg" : mime};base64,${b64}`;

  try {
    const text = await chatComplete(user!.id, mistakeOcrMessages(dataUrl), { temperature: 0.1, maxTokens: 2000 });
    const { subject, question } = parseOcrText(text);
    if (!question) return errResponse("未能识别出题目文字，请换一张更清晰的图片重试");
    return Response.json({ ok: true, subject, question: question.slice(0, 4000) });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse("AI 识别失败，请重试", 502);
  }
}
