import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PlugZap, Save, UserPlus } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassButton, GlassCounter, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import Switch from "@/components/liquid-glass/controls/Switch";
import { api } from "@/lib/api";
import { AI_PRESETS } from "@/lib/aiPresets";
import { GRADES } from "@/lib/subjects";
import type { AIConfigPublic } from "@/lib/types";
import { Field, LoadingBlock, PageHeader, PANEL, PlainPill, SectionHead, SUBTLE } from "@/components/ui";
import { useTheme } from "@/lib/theme";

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

interface Overview {
  today: string;
  settings: { registrationOpen: boolean; dailyTokenLimit: number };
  ai: AIConfigPublic;
  totals: { users: number; activeToday: number; todayCalls: number; todayTokens: number; d30Calls: number; d30Tokens: number };
  users: AdminUserRow[];
}

export function AdminScreen({ onBack }: { onBack: () => void }) {
  const theme = useTheme();
  const [tab, setTab] = useState<"ai" | "platform" | "users">("ai");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [config, setConfig] = useState<AIConfigPublic | null>(null);
  const [loading, setLoading] = useState(true);

  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testReply, setTestReply] = useState<string | null>(null);

  const [limitInput, setLimitInput] = useState("0");
  const [limitError, setLimitError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  const [uName, setUName] = useState("");
  const [uPass, setUPass] = useState("");
  const [uDisplay, setUDisplay] = useState("");
  const [uRole, setURole] = useState<"student" | "mentor">("student");
  const [uGrade, setUGrade] = useState<string>("高一");
  const [uError, setUError] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [ov, cfg] = await Promise.all([
        api<Overview>("/api/admin/overview"),
        api<{ config: AIConfigPublic }>("/api/settings/ai"),
      ]);
      setOverview(ov);
      setConfig(cfg.config);
      setBaseUrl(cfg.config.baseUrl || "");
      setModel(cfg.config.model || "");
      setLimitInput(String(ov.settings.dailyTokenLimit));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const envLocked = config?.source === "env";
  const presetName = AI_PRESETS.find((p) => p.baseUrl === baseUrl)?.name ?? "";

  async function toggleRegistration(next: boolean) {
    setRegBusy(true);
    try {
      const res = await api<{ settings: { registrationOpen: boolean; dailyTokenLimit: number } }>("/api/admin/settings", {
        method: "PUT",
        body: { registrationOpen: next },
      });
      setOverview((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      toast.success(next ? "已开放新用户注册" : "已关闭新用户注册");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setRegBusy(false);
    }
  }

  async function saveLimit() {
    setLimitError(null);
    const n = Number(limitInput);
    if (!Number.isInteger(n) || n < 0 || n > 100000000) {
      setLimitError("请输入 0 ~ 100000000 的整数（0 表示不限制）");
      return;
    }
    try {
      const res = await api<{ settings: { registrationOpen: boolean; dailyTokenLimit: number } }>("/api/admin/settings", {
        method: "PUT",
        body: { dailyTokenLimit: n },
      });
      setOverview((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      toast.success("每日 Token 额度已更新");
    } catch (e) {
      setLimitError((e as Error).message);
    }
  }

  async function testConnection() {
    setAiError(null);
    setTestReply(null);
    setTesting(true);
    try {
      const res = await api<{ ok: boolean; reply: string; model: string }>("/api/settings/ai/test", {
        method: "POST",
        body: { baseUrl: baseUrl.trim() || undefined, apiKey: apiKey.trim() || undefined, model: model.trim() || undefined },
      });
      setTestReply(`${res.model}：${res.reply}`);
    } catch (e) {
      setAiError((e as Error).message);
    } finally {
      setTesting(false);
    }
  }

  async function saveAi() {
    setAiError(null);
    const fail = (msg: string): never => {
      setAiError(msg);
      throw new Error(msg);
    };
    if (!baseUrl.trim() || !model.trim()) fail("接口地址与模型名称不能为空");
    if (!apiKey.trim() && !config?.configured) fail("首次配置请填写 API Key");
    try {
      await api("/api/settings/ai", {
        method: "PUT",
        body: { baseUrl: baseUrl.trim(), apiKey: apiKey.trim(), model: model.trim() },
      });
      setApiKey("");
      await load();
      toast.success("AI 接口配置已保存");
    } catch (e) {
      setAiError((e as Error).message);
      throw e;
    }
  }

  async function createUser() {
    setUError(null);
    setCreatedInfo(null);
    if (!uName.trim() || uPass.length < 6) {
      const msg = "请填写合法用户名及至少 6 位密码";
      setUError(msg);
      throw new Error(msg);
    }
    try {
      const res = await api<{ ok: boolean; user: { username: string; displayName: string; role: string } }>("/api/admin/users", {
        method: "POST",
        body: {
          username: uName.trim(),
          password: uPass,
          role: uRole,
          displayName: uDisplay.trim() || undefined,
          grade: uRole === "student" ? uGrade : undefined,
        },
      });
      setCreatedInfo(`已创建：${res.user.username}（${res.user.displayName}）`);
      setUName("");
      setUPass("");
      setUDisplay("");
      void load();
      toast.success("内测账号已创建");
    } catch (e) {
      setUError((e as Error).message);
      throw e;
    }
  }

  return (
    <div className="min-h-dvh">
      <PageHeader title="平台管理后台" onBack={onBack} />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-tabbar-safe">
        <GlassTabs
          aria-label="管理模块"
          options={[
            { value: "ai", label: "模型接口" },
            { value: "platform", label: "平台设置" },
            { value: "users", label: "内测账号" },
          ]}
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          size="md"
          className="w-full"
        />

        {loading ? (
          <LoadingBlock />
        ) : tab === "ai" ? (
          <div className={`${PANEL} space-y-4 p-4`}>
            <div className="flex items-center justify-between">
              <span className="font-art text-base">AI 接口状态</span>
              {config?.configured ? <PlainPill tone="green">已就绪</PlainPill> : <PlainPill tone="amber">未配置</PlainPill>}
            </div>
            {config?.apiKeyMasked && <div className={`text-xs ${SUBTLE}`}>当前密钥 {config.apiKeyMasked}</div>}

            {envLocked && (
              <div className="rounded-xl bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                接口由服务器环境变量统一配置，只读不可修改。
              </div>
            )}

            <GlassSelect
              label="服务商预设"
              placeholder="选择服务商预设"
              options={AI_PRESETS.map((p) => ({ value: p.name, label: p.name }))}
              value={presetName || null}
              disabled={envLocked}
              onValueChange={(name) => {
                const p = AI_PRESETS.find((x) => x.name === name);
                if (p) {
                  setBaseUrl(p.baseUrl);
                  setModel(p.model);
                }
              }}
              className="w-full"
            />

            <Field label="Base URL">
              <GlassInput size="lg" className="w-full" value={baseUrl} onValueChange={setBaseUrl} placeholder="https://api.example.com/v1" clearLabel="清除" autoCapitalize="none" />
            </Field>

            <Field label="API Key">
              <GlassInput size="lg" className="w-full" type="password" value={apiKey} onValueChange={setApiKey} placeholder={config?.configured ? "••••••••（留空不修改）" : "sk-..."} clearLabel="清除" autoCapitalize="none" />
            </Field>

            <Field label="模型名称">
              <GlassInput size="lg" className="w-full" value={model} onValueChange={setModel} placeholder="例如 deepseek-chat" clearLabel="清除" autoCapitalize="none" />
            </Field>

            {aiError && <p className="text-xs text-[#dc2626] dark:text-rose-400">{aiError}</p>}
            {testReply && (
              <div className="rounded-xl bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-700 dark:text-emerald-300">
                {testReply}
              </div>
            )}

            <div className="flex h-12 items-center justify-center gap-4">
              <GlassButton size="lg" icon={<PlugZap />} disabled={testing} onClick={() => void testConnection()}>
                {testing ? "测试中…" : "测试连接"}
              </GlassButton>
              <GlassActionButton
                size="lg"
                material="tinted"
                className="bg-[#3291FF] text-white"
                icon={<Save />}
                disabled={envLocked}
                pendingLabel="保存中…"
                successLabel="已保存"
                errorLabel="保存失败，重试"
                resetAfter={2200}
                onAction={saveAi}
              >
                保存配置
              </GlassActionButton>
            </div>
          </div>
        ) : tab === "platform" ? (
          <>
            <div className={`${PANEL} divide-y divide-black/[0.06] px-4 dark:divide-white/[0.08]`}>
              <div className="flex min-h-[60px] items-center justify-between py-3">
                <div className="text-sm font-semibold">开放新用户注册</div>
                <Switch
                  label=""
                  checked={overview?.settings.registrationOpen ?? true}
                  onChange={toggleRegistration}
                  disabled={regBusy}
                  size="md"
                  theme={theme}
                  color="#3291FF"
                />
              </div>
              <div className="space-y-3 py-4">
                <Field label="每日 Token 额度（0 为不限）" error={limitError}>
                  <GlassInput size="lg" className="w-full" type="number" inputMode="numeric" value={limitInput} onValueChange={setLimitInput} clearLabel="清除" />
                </Field>
                <GlassButton size="lg" material="tinted" className="w-full bg-[#3291FF] text-white" onClick={() => void saveLimit()}>
                  保存额度设置
                </GlassButton>
              </div>
            </div>

            {overview && (
              <div className={`${PANEL} p-4`}>
                <SectionHead title="平台用量概览" right={<PlainPill>{overview.today.slice(5)}</PlainPill>} />
                <div className="grid grid-cols-2 gap-3">
                  <StatBox label="注册用户" value={overview.totals.users} />
                  <StatBox label="今日活跃" value={overview.totals.activeToday} />
                  <StatBox label="今日 AI 调用" value={overview.totals.todayCalls} />
                  <StatBox label="今日 Token" value={overview.totals.todayTokens} />
                  <StatBox label="30 天调用" value={overview.totals.d30Calls} />
                  <StatBox label="30 天 Token" value={overview.totals.d30Tokens} />
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className={`${PANEL} space-y-4 p-4`}>
              <div className="font-art flex items-center gap-2 text-base">
                <UserPlus className="size-4 text-[#3291FF]" />
                创建内测账号
              </div>
              <Field label="用户名">
                <GlassInput size="lg" className="w-full" value={uName} onValueChange={setUName} placeholder="3–20 位字母、数字或中文" clearLabel="清除" autoCapitalize="none" />
              </Field>
              <Field label="登录密码">
                <GlassInput size="lg" className="w-full" type="password" value={uPass} onValueChange={setUPass} placeholder="至少 6 位" clearLabel="清除" />
              </Field>
              <Field label="昵称">
                <GlassInput size="lg" className="w-full" value={uDisplay} onValueChange={setUDisplay} placeholder="默认与用户名一致" clearLabel="清除" />
              </Field>
              <Field label="账号身份">
                <GlassTabs
                  aria-label="账号角色"
                  options={[
                    { value: "student", label: "学生" },
                    { value: "mentor", label: "家长 / 老师" },
                  ]}
                  value={uRole}
                  onValueChange={(v) => setURole(v as typeof uRole)}
                  size="md"
                  className="w-full"
                />
              </Field>
              {uRole === "student" && (
                <Field label="年级">
                  <GlassTabs
                    aria-label="选择年级"
                    options={GRADES.map((g) => ({ value: g, label: g }))}
                    value={uGrade}
                    onValueChange={setUGrade}
                    size="md"
                    className="w-full"
                  />
                </Field>
              )}
              {uError && <p className="text-xs text-[#dc2626]">{uError}</p>}
              {createdInfo && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>{createdInfo}</span>
                </div>
              )}
              <div className="flex justify-center">
                <GlassActionButton
                  size="lg"
                  material="tinted"
                  className="bg-[#3291FF] text-white"
                  pendingLabel="正在创建…"
                  successLabel="创建成功"
                  errorLabel="创建失败，重试"
                  resetAfter={2200}
                  onAction={createUser}
                >
                  创建账号
                </GlassActionButton>
              </div>
            </div>

            <div>
              <SectionHead title="用户与用量" right={<PlainPill>{overview?.users.length ?? 0} 人</PlainPill>} />
              <div className="space-y-2.5">
                {overview?.users.map((u) => (
                  <div key={u.id} className={`${PANEL} p-4`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{u.displayName}</span>
                        <span className={`text-xs ${SUBTLE}`}>@{u.username}</span>
                        {u.isAdmin && <PlainPill tone="blue">管理员</PlainPill>}
                      </div>
                      <PlainPill>{u.role === "student" ? `${u.grade || "学生"}` : "导师"}</PlainPill>
                    </div>
                    <div className={`mt-2 text-xs ${SUBTLE}`}>今日调用 {u.todayCalls} 次</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-black/[0.03] p-3 dark:bg-white/[0.05]">
      <div className={`text-xs ${SUBTLE}`}>{label}</div>
      <div className="font-art mt-1 text-2xl"><GlassCounter value={value} /></div>
    </div>
  );
}
