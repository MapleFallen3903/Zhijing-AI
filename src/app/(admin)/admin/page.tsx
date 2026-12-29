"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, CircleAlert, ClipboardList, RefreshCw, Save, Settings, ShieldCheck, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/client";
import { AI_PRESETS } from "@/lib/aiPresets";
import { GRADES } from "@/lib/subjects";
import type { AIConfigPublic } from "@/lib/types";
import { btnDanger, btnPrimary, btnSecondary, btnSecondarySm, cardCls, inputCls, labelCls } from "@/lib/styles";
import { ErrorBanner, LoadingBlock, PageHeader, Spinner, SuccessBanner } from "@/components/ui";

interface AdminUserRow {
  id: number;
  username: string;
  displayName: string;
  role: string;
  grade: string | null;
  isAdmin: boolean;
  createdAt: string;
  todayCalls: number;
  todayTokens: number;
  d30Calls: number;
  d30Tokens: number;
}

interface AdminOverview {
  today: string;
  settings: { registrationOpen: boolean; dailyTokenLimit: number };
  ai: AIConfigPublic;
  totals: { users: number; activeToday: number; todayCalls: number; todayTokens: number; d30Calls: number; d30Tokens: number };
  users: AdminUserRow[];
}

interface BetaApplicationRow {
  id: number;
  nickname: string;
  username: string;
  contact: string;
  role: string;
  grade: string | null;
  status: "pending" | "done";
  createdAt: string;
}

function fmt(n: number): string {
  return Number(n || 0).toLocaleString("en-US");
}

export default function AdminPage() {
  const [ov, setOv] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // AI 接口配置
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState("");
  const [testErr, setTestErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [saveErr, setSaveErr] = useState("");

  // 注册开关与每日额度
  const [regOpen, setRegOpen] = useState(true);
  const [limit, setLimit] = useState("50000");
  const [settingSaving, setSettingSaving] = useState(false);
  const [settingMsg, setSettingMsg] = useState("");
  const [settingErr, setSettingErr] = useState("");

  // 内测发号
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"student" | "mentor">("student");
  const [newGrade, setNewGrade] = useState("高一");
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState("");
  const [createErr, setCreateErr] = useState("");

  // 内测申请
  const [apps, setApps] = useState<BetaApplicationRow[]>([]);
  const [appBusy, setAppBusy] = useState<number | null>(null);
  const [appErr, setAppErr] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const applyOverview = useCallback((d: AdminOverview) => {
    setOv(d);
    setBaseUrl(d.ai.baseUrl || "");
    setModel(d.ai.model || "");
    setRegOpen(d.settings.registrationOpen);
    setLimit(String(d.settings.dailyTokenLimit));
  }, []);

  const refresh = useCallback(async () => {
    const [d, a] = await Promise.all([
      api<AdminOverview>("/api/admin/overview"),
      api<{ applications: BetaApplicationRow[] }>("/api/admin/applications"),
    ]);
    applyOverview(d);
    setApps(a.applications);
  }, [applyOverview]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [d, a] = await Promise.all([
          api<AdminOverview>("/api/admin/overview"),
          api<{ applications: BetaApplicationRow[] }>("/api/admin/applications"),
        ]);
        if (!cancelled) {
          applyOverview(d);
          setApps(a.applications);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyOverview]);

  async function onRefresh() {
    setRefreshing(true);
    setError("");
    try {
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  function applyPreset(p: (typeof AI_PRESETS)[number]) {
    setBaseUrl(p.baseUrl);
    setModel(p.model);
    setTestMsg("");
    setTestErr("");
    setSaveMsg("");
    setSaveErr("");
  }

  async function testConnection() {
    if (!baseUrl.trim() || !model.trim()) {
      setTestErr("请先填写接口地址和模型名称");
      return;
    }
    setTesting(true);
    setTestMsg("");
    setTestErr("");
    try {
      const res = await api<{ ok: boolean; reply: string; model: string }>("/api/settings/ai/test", {
        json: { baseUrl: baseUrl.trim(), apiKey: apiKey.trim() || undefined, model: model.trim() },
      });
      setTestMsg(`连接成功（模型：${res.model}）。AI 回复：${res.reply || "（空）"}`);
    } catch (e) {
      setTestErr((e as Error).message);
    } finally {
      setTesting(false);
    }
  }

  async function saveConfig() {
    if (!baseUrl.trim() || !model.trim()) {
      setSaveErr("请先填写接口地址和模型名称");
      return;
    }
    setSaving(true);
    setSaveMsg("");
    setSaveErr("");
    try {
      const res = await api<{ ok: boolean; config: AIConfigPublic }>("/api/settings/ai", {
        method: "PUT",
        json: { baseUrl: baseUrl.trim(), apiKey: apiKey.trim() || undefined, model: model.trim() },
      });
      setApiKey("");
      setSaveMsg("AI 接口配置已保存，所有用户现在都可以使用 AI 功能了。");
      setOv((prev) => (prev ? { ...prev, ai: res.config } : prev));
      setBaseUrl(res.config.baseUrl || baseUrl);
      setModel(res.config.model || model);
    } catch (e) {
      setSaveErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function savePlatform() {
    const n = Number(limit);
    if (limit.trim() === "" || !Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
      setSettingErr("每日 Token 额度需填写不小于 0 的整数（0 表示不限制）");
      return;
    }
    setSettingSaving(true);
    setSettingMsg("");
    setSettingErr("");
    try {
      const res = await api<{ ok: boolean; settings: { registrationOpen: boolean; dailyTokenLimit: number } }>("/api/admin/settings", {
        method: "PUT",
        json: { registrationOpen: regOpen, dailyTokenLimit: n },
      });
      setRegOpen(res.settings.registrationOpen);
      setLimit(String(res.settings.dailyTokenLimit));
      setSettingMsg("平台设置已保存");
      setOv((prev) => (prev ? { ...prev, settings: res.settings } : prev));
    } catch (e) {
      setSettingErr((e as Error).message);
    } finally {
      setSettingSaving(false);
    }
  }

  async function createAccount() {
    const username = newUsername.trim();
    if (!username || !newPassword) {
      setCreateErr("请填写用户名和密码");
      return;
    }
    setCreating(true);
    setCreateMsg("");
    setCreateErr("");
    try {
      const res = await api<{ ok: boolean; user: { username: string; role: string } }>("/api/admin/users", {
        method: "POST",
        json: {
          username,
          password: newPassword,
          role: newRole,
          displayName: newName.trim() || undefined,
          grade: newRole === "student" ? newGrade : undefined,
        },
      });
      setCreateMsg(
        `已创建${res.user.role === "student" ? "学生" : "家长 / 老师"}账号「${res.user.username}」，请把用户名和密码发给对方，对方在知径 Android 客户端登录即可使用。`
      );
      setNewUsername("");
      setNewPassword("");
      setNewName("");
      await refresh();
    } catch (e) {
      setCreateErr((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function setAppStatus(id: number, status: "pending" | "done") {
    setAppErr("");
    setAppBusy(id);
    try {
      const res = await api<{ ok: boolean; applications: BetaApplicationRow[] }>("/api/admin/applications", {
        method: "PATCH",
        json: { id, status },
      });
      setApps(res.applications);
    } catch (e) {
      setAppErr((e as Error).message);
    } finally {
      setAppBusy(null);
    }
  }

  async function deleteApp(id: number) {
    if (!window.confirm("确定删除这条内测申请吗？删除后不可恢复。")) return;
    setAppErr("");
    setAppBusy(id);
    try {
      await api(`/api/admin/applications?id=${id}`, { method: "DELETE" });
      setApps((prev) => prev.filter((a) => a.id !== id));
    } catch (e) {
      setAppErr((e as Error).message);
    } finally {
      setAppBusy(null);
    }
  }

  function fillIssueForm(app: BetaApplicationRow) {
    setNewUsername(app.username);
    setNewName(app.nickname.slice(0, 20));
    setNewRole(app.role === "mentor" ? "mentor" : "student");
    if (app.role !== "mentor" && app.grade && (GRADES as readonly string[]).includes(app.grade)) {
      setNewGrade(app.grade);
    }
    setCreateMsg("");
    setCreateErr("");
    document.getElementById("admin-issue")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => document.getElementById("ad-new-username")?.focus(), 350);
  }

  async function copyContact(app: BetaApplicationRow) {
    try {
      await navigator.clipboard.writeText(app.contact);
      setCopiedId(app.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === app.id ? null : cur)), 1500);
    } catch {
      setAppErr("复制失败，请手动选择联系方式复制");
    }
  }

  if (loading) return <LoadingBlock label="正在加载管理后台…" />;

  if (!ov) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={error || "加载失败"} />
      </div>
    );
  }

  const envLocked = ov.ai.source === "env";
  const limitNum = Number(limit);
  const limitValid = limit.trim() !== "" && Number.isFinite(limitNum) && limitNum >= 0 && Number.isInteger(limitNum);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="管理后台" desc="平台 AI 接口、注册开关与用户用量（仅平台管理员可见）" />

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* 平台 AI 接口 */}
          <div className={`${cardCls} p-5 sm:p-6 lg:col-span-3`}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Settings size={17} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">平台 AI 接口</h2>
                <p className="text-xs text-slate-400">
                  {envLocked
                    ? "由服务器环境变量统一配置"
                    : "学生、家长、老师共用这一个接口，注册即用；支持腾讯混元等 OpenAI 兼容接口"}
                </p>
              </div>
            </div>

            {envLocked ? (
              <>
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700">
                  <Check size={17} className="mt-0.5 shrink-0" />
                  <span>
                    已由平台统一配置：<span className="font-semibold">{ov.ai.model}</span>（密钥 {ov.ai.apiKeyMasked}），所有用户免费使用，无需个人配置。
                  </span>
                </div>
                <dl className="mt-5 space-y-3.5 rounded-2xl bg-slate-50 px-4 py-4 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="shrink-0 text-slate-400">接口地址</dt>
                    <dd className="min-w-0 truncate font-mono text-xs text-slate-700">{ov.ai.baseUrl}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="shrink-0 text-slate-400">模型</dt>
                    <dd className="min-w-0 truncate font-medium text-slate-800">{ov.ai.model}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="shrink-0 text-slate-400">密钥</dt>
                    <dd className="font-mono text-xs text-slate-700">{ov.ai.apiKeyMasked}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  当前通过服务器环境变量（AI_BASE_URL、AI_API_KEY、AI_MODEL）强制指定，管理后台也不可修改。移除这些环境变量并重启服务后，将改用本页保存的配置。
                </p>
              </>
            ) : (
              <>
                <div
                  className={`mt-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
                    ov.ai.configured ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {ov.ai.configured ? <Check size={17} className="mt-0.5 shrink-0" /> : <CircleAlert size={17} className="mt-0.5 shrink-0" />}
                  <span>
                    {ov.ai.configured ? (
                      <>
                        已配置 AI 接口：<span className="font-semibold">{ov.ai.model}</span>（密钥 {ov.ai.apiKeyMasked}），所有用户可直接使用。
                      </>
                    ) : (
                      <>尚未配置 AI 接口：学生和老师的 AI 功能暂时无法使用，请在下方填写并保存。</>
                    )}
                  </span>
                </div>

                <div className="mt-5">
                  <div className={labelCls}>快速填充常用服务商</div>
                  <div className="flex flex-wrap gap-2">
                    {AI_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs transition ${
                          baseUrl === p.baseUrl && model === p.model
                            ? "border-brand-500 bg-brand-50 font-medium text-brand-700"
                            : "border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-600"
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <label className={labelCls} htmlFor="ad-base">
                      接口地址（Base URL）
                    </label>
                    <input
                      id="ad-base"
                      className={inputCls}
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="例如 https://api.hunyuan.cloud.tencent.com/v1"
                      autoComplete="off"
                    />
                    <p className="mt-1 text-xs text-slate-400">填写到 /v1 即可，系统会自动拼接 /chat/completions</p>
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="ad-key">
                      API Key
                    </label>
                    <input
                      id="ad-key"
                      type="password"
                      className={inputCls}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={ov.ai.apiKeyMasked ? `当前已保存：${ov.ai.apiKeyMasked}（留空表示不修改）` : "输入你的 API Key（腾讯混元在腾讯云 TokenHub 控制台创建）"}
                      autoComplete="new-password"
                    />
                    <p className="mt-1 text-xs text-slate-400">密钥只保存在服务器端，不会下发给任何用户的浏览器</p>
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="ad-model">
                      模型名称
                    </label>
                    <input
                      id="ad-model"
                      className={inputCls}
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="例如 hy4-flash、hy4、hy3"
                      autoComplete="off"
                    />
                  </div>
                </div>

                {testMsg && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{testMsg}</div>
                )}
                {testErr && (
                  <div className="mt-4">
                    <ErrorBanner message={testErr} />
                  </div>
                )}
                {saveMsg && (
                  <div className="mt-4">
                    <SuccessBanner message={saveMsg} />
                  </div>
                )}
                {saveErr && (
                  <div className="mt-4">
                    <ErrorBanner message={saveErr} />
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={testConnection} disabled={testing || saving} className={btnSecondary}>
                    {testing ? <Spinner /> : <RefreshCw size={15} />}
                    {testing ? "测试中…" : "测试连接"}
                  </button>
                  <button type="button" onClick={saveConfig} disabled={saving || testing} className={btnPrimary}>
                    {saving ? <Spinner /> : <Check size={16} />}
                    {saving ? "保存中…" : "保存配置"}
                  </button>
                  <span className="text-xs text-slate-400">可以先「测试连接」确认无误后再保存</span>
                </div>
              </>
            )}
          </div>

          {/* 注册开关与每日额度 */}
          <div className={`${cardCls} p-5 sm:p-6 lg:col-span-2`}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <UserPlus size={17} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">注册与额度</h2>
                <p className="text-xs text-slate-400">控制新用户注册和每人每日 AI 用量</p>
              </div>
            </div>

            <label className="mt-5 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800">开放新用户注册</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
                  {regOpen ? "当前任何人都可以在 Android 客户端注册学生 / 家长 / 老师账号" : "当前已关闭注册，新用户无法注册，已有账号不受影响"}
                </span>
              </span>
              <input
                id="ad-reg-open"
                type="checkbox"
                className="h-5 w-5 shrink-0 cursor-pointer accent-brand-600"
                checked={regOpen}
                onChange={(e) => {
                  setRegOpen(e.target.checked);
                  setSettingMsg("");
                  setSettingErr("");
                }}
              />
            </label>

            <div className="mt-4">
              <label className={labelCls} htmlFor="ad-limit">
                每人每日 Token 额度
              </label>
              <input
                id="ad-limit"
                type="number"
                min={0}
                step={1000}
                className={inputCls}
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value);
                  setSettingMsg("");
                  setSettingErr("");
                }}
              />
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                每个用户每天可消耗的 Token 总量（默认 50,000），超出后该用户当天无法继续使用 AI 功能，次日 0 点自动恢复；填 0 表示不限制。用户端只会在达到上限时看到提示，不会显示具体额度。
              </p>
              {!limitValid && <p className="mt-1 text-xs font-medium text-rose-600">请填写不小于 0 的整数</p>}
            </div>

            {settingMsg && (
              <div className="mt-4">
                <SuccessBanner message={settingMsg} />
              </div>
            )}
            {settingErr && (
              <div className="mt-4">
                <ErrorBanner message={settingErr} />
              </div>
            )}

            <div className="mt-5">
              <button type="button" onClick={savePlatform} disabled={settingSaving || !limitValid} className={btnPrimary}>
                {settingSaving ? <Spinner /> : <Save size={16} />}
                {settingSaving ? "保存中…" : "保存设置"}
              </button>
            </div>
          </div>
        </div>

        {/* 内测申请 */}
        <div className={`${cardCls} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600">
                <ClipboardList size={17} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">内测申请</h2>
                <p className="text-xs text-slate-400">官网「申请内测资格」提交的申请会显示在这里：审核后按联系方式联系对方，再点「填入发号」创建账号</p>
              </div>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              待处理 {apps.filter((a) => a.status === "pending").length} 条 · 共 {apps.length} 条
            </span>
          </div>

          {appErr && (
            <div className="mt-4">
              <ErrorBanner message={appErr} />
            </div>
          )}

          {apps.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-400">
              还没有收到内测申请。官网首页点击「申请内测资格」提交后，会出现在这里。
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {apps.map((a) => (
                <div key={a.id} className="rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">{a.nickname}</span>
                        <span className="text-xs text-slate-400">希望用户名 @{a.username}</span>
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">
                          {a.role === "mentor" ? "家长 / 老师" : `学生${a.grade ? ` · ${a.grade}` : ""}`}
                        </span>
                        {a.status === "pending" ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">待处理</span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">已处理</span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
                        <span className="text-xs text-slate-400">联系方式</span>
                        <span className="break-all font-medium text-slate-800">{a.contact}</span>
                        <button type="button" onClick={() => copyContact(a)} className="cursor-pointer text-xs text-brand-600 transition hover:text-brand-700">
                          {copiedId === a.id ? "已复制" : "复制"}
                        </button>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        提交于 {new Date(a.createdAt).toLocaleString("zh-CN", { hour12: false })}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => fillIssueForm(a)} className={btnSecondarySm}>
                        填入发号
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppStatus(a.id, a.status === "pending" ? "done" : "pending")}
                        disabled={appBusy === a.id}
                        className={btnSecondarySm}
                      >
                        {a.status === "pending" ? "标记已处理" : "恢复待处理"}
                      </button>
                      <button type="button" onClick={() => deleteApp(a.id)} disabled={appBusy === a.id} className={btnDanger}>
                        删除
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            申请信息只对管理员可见；审核后通过联系方式联系对方，确认后点「填入发号」自动填好用户名、昵称、身份和年级，设置初始密码并创建账号即可。
          </p>
        </div>

        {/* 内测发号 */}
        <div id="admin-issue" className={`${cardCls} scroll-mt-24 p-5 sm:p-6`}>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <UserPlus size={17} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">内测发号</h2>
              <p className="text-xs text-slate-400">关闭公开注册后，由管理员在这里手动创建学生 / 家长老师账号，再把用户名和密码发给对方</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <label className={labelCls} htmlFor="ad-new-username">
                用户名
              </label>
              <input
                id="ad-new-username"
                className={inputCls}
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value);
                  setCreateMsg("");
                  setCreateErr("");
                }}
                placeholder="3-20 位字母、数字、下划线或中文"
                autoComplete="off"
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls} htmlFor="ad-new-password">
                初始密码
              </label>
              <input
                id="ad-new-password"
                className={inputCls}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setCreateMsg("");
                  setCreateErr("");
                }}
                placeholder="至少 6 位"
                autoComplete="off"
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls} htmlFor="ad-new-name">
                昵称 <span className="font-normal text-slate-400">（选填）</span>
              </label>
              <input
                id="ad-new-name"
                className={inputCls}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="默认与用户名相同"
                maxLength={20}
                autoComplete="off"
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls} htmlFor="ad-new-role">
                身份
              </label>
              <select
                id="ad-new-role"
                className={inputCls}
                value={newRole}
                onChange={(e) => {
                  setNewRole(e.target.value === "mentor" ? "mentor" : "student");
                  setCreateMsg("");
                  setCreateErr("");
                }}
              >
                <option value="student">学生</option>
                <option value="mentor">家长 / 老师</option>
              </select>
            </div>
            {newRole === "student" && (
              <div className="lg:col-span-2">
                <label className={labelCls} htmlFor="ad-new-grade">
                  年级
                </label>
                <select id="ad-new-grade" className={inputCls} value={newGrade} onChange={(e) => setNewGrade(e.target.value)}>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-end lg:col-span-2">
              <button type="button" onClick={createAccount} disabled={creating} className={`${btnPrimary} w-full sm:w-auto`}>
                {creating ? <Spinner /> : <UserPlus size={16} />}
                {creating ? "创建中…" : "创建账号"}
              </button>
            </div>
          </div>

          {createMsg && (
            <div className="mt-4">
              <SuccessBanner message={createMsg} />
            </div>
          )}
          {createErr && (
            <div className="mt-4">
              <ErrorBanner message={createErr} />
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            通过这里创建的账号均为普通用户（不会成为管理员），不受「开放新用户注册」开关影响；对方在知径 Android 客户端登录后即可直接使用。
          </p>
        </div>

        {/* 用户与 AI 用量 */}
        <div className={`${cardCls} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Users size={17} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">用户与 AI 用量</h2>
                <p className="text-xs text-slate-400">
                  今日（{ov.today}）与近 30 天，共 {fmt(ov.totals.users)} 位注册用户
                </p>
              </div>
            </div>
            <button type="button" onClick={onRefresh} disabled={refreshing} className={btnSecondary}>
              {refreshing ? <Spinner /> : <RefreshCw size={15} />}
              刷新
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: "今日活跃用户", value: fmt(ov.totals.activeToday) },
              { label: "今日调用次数", value: fmt(ov.totals.todayCalls) },
              { label: "今日消耗 tokens", value: fmt(ov.totals.todayTokens) },
              { label: "近 30 天调用次数", value: fmt(ov.totals.d30Calls) },
              { label: "近 30 天消耗 tokens", value: fmt(ov.totals.d30Tokens) },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-slate-50 px-3.5 py-3">
                <div className="text-xs text-slate-400">{s.label}</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-slate-800">{s.value}</div>
              </div>
            ))}
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">用户</th>
                  <th className="py-2.5 pr-3 font-medium">身份</th>
                  <th className="py-2.5 pr-3 text-right font-medium">今日调用</th>
                  <th className="py-2.5 pr-3 text-right font-medium">今日 tokens</th>
                  <th className="py-2.5 pr-3 text-right font-medium">近 30 天调用</th>
                  <th className="py-2.5 text-right font-medium">近 30 天 tokens</th>
                </tr>
              </thead>
              <tbody>
                {ov.users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">
                        {u.displayName}
                        {u.isAdmin && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-600">
                            <ShieldCheck size={11} />
                            管理员
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">@{u.username}</div>
                    </td>
                    <td className="py-3 pr-3 text-slate-600">{u.role === "student" ? `学生${u.grade ? ` · ${u.grade}` : ""}` : "家长 / 老师"}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-slate-700">{fmt(u.todayCalls)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-slate-700">{fmt(u.todayTokens)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-slate-500">{fmt(u.d30Calls)}</td>
                    <td className="py-3 text-right tabular-nums text-slate-500">{fmt(u.d30Tokens)}</td>
                  </tr>
                ))}
                {ov.users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-sm text-slate-400">
                      还没有注册用户
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-400">
            流式对话（AI 辅导）的 token 用量为估算值，其余 AI 功能按接口返回的实际用量统计。建议同时在腾讯混元控制台设置用量上限作为双重保障。
          </p>
        </div>
      </div>
    </div>
  );
}
