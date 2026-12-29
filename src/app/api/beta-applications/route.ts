import { get, run } from "@/lib/db";
import { errResponse, readBody } from "@/lib/auth";
import { nowISO } from "@/lib/dates";
import { GRADES } from "@/lib/subjects";

const USERNAME_RE = /^[a-zA-Z0-9_\u4e00-\u9fa5]{3,20}$/;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const recentByIp = new Map<string, number[]>();

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "local";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function recentSubmits(ip: string, now: number): number[] {
  const list = (recentByIp.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length) recentByIp.set(ip, list);
  else recentByIp.delete(ip);
  return list;
}

export async function POST(req: Request) {
  const body = await readBody<{ nickname?: unknown; username?: unknown; contact?: unknown; role?: unknown; grade?: unknown; website?: unknown }>(req);

  // 蜜罐字段：正常用户看不到也不会填写；被填写时假装成功但不入库
  const okMessage = "申请已提交！管理员审核后会通过你填写的联系方式与你联系。";
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return Response.json({ ok: true, message: okMessage });
  }

  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const contact = typeof body.contact === "string" ? body.contact.trim() : "";

  if (!nickname) return errResponse("请填写昵称");
  if (nickname.length > 20) return errResponse("昵称不能超过 20 个字");
  if (!username) return errResponse("请填写希望使用的用户名");
  if (!USERNAME_RE.test(username)) return errResponse("用户名需为 3-20 位字母、数字、下划线或中文");
  if (!contact) return errResponse("请填写联系方式");
  if (contact.length < 3 || contact.length > 100) return errResponse("联系方式长度需为 3-100 个字符");
  if (/[\r\n\t]/.test(contact)) return errResponse("联系方式不能包含换行符");

  const role = body.role === "student" || body.role === "mentor" ? body.role : "";
  if (!role) return errResponse("请选择身份");
  let grade: string | null = null;
  if (role === "student") {
    const g = typeof body.grade === "string" ? body.grade.trim() : "";
    if (!(GRADES as readonly string[]).includes(g)) return errResponse("请选择年级");
    grade = g;
  }

  if (get("SELECT id FROM users WHERE username = ?", username)) return errResponse("该用户名已被使用，请换一个");
  if (get("SELECT id FROM beta_applications WHERE username = ? AND status = 'pending'", username)) {
    return errResponse("该用户名已有待审核的申请，请耐心等待或更换用户名");
  }

  const now = Date.now();
  const ip = clientIp(req);
  const hits = recentSubmits(ip, now);
  if (hits.length >= RATE_LIMIT) return errResponse("提交过于频繁，请稍后再试", 429);

  run(
    "INSERT INTO beta_applications (nickname, username, contact, role, grade, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
    nickname,
    username,
    contact,
    role,
    grade,
    nowISO()
  );
  hits.push(now);
  recentByIp.set(ip, hits);
  return Response.json({ ok: true, message: okMessage });
}
