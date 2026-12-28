import { requireAdmin, readBody, errResponse } from "@/lib/auth";
import { getDailyTokenLimit, isRegistrationOpen, setDailyTokenLimit, setRegistrationOpen } from "@/lib/platform";

export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = await readBody<{ registrationOpen?: unknown; dailyTokenLimit?: unknown }>(req);

  if (body.registrationOpen !== undefined) {
    if (typeof body.registrationOpen !== "boolean") return errResponse("注册开关参数无效");
    setRegistrationOpen(body.registrationOpen);
  }
  if (body.dailyTokenLimit !== undefined) {
    const n = body.dailyTokenLimit;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100000000) {
      return errResponse("每日 Token 额度需为 0 ~ 100000000 之间的整数（0 表示不限制）");
    }
    setDailyTokenLimit(n);
  }
  return Response.json({
    ok: true,
    settings: { registrationOpen: isRegistrationOpen(), dailyTokenLimit: getDailyTokenLimit() },
  });
}
