import { useRef, useState } from "react";
import { ArrowRight, Server } from "lucide-react";
import { GlassActionButton, GlassBadge, GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import Switch from "@/components/liquid-glass/controls/Switch";
import { GRADES } from "@/lib/subjects";
import { api, clearSessionCookies, getDisplayServerUrl, getServerUrl, normalizeServerUrl, setServerUrl } from "@/lib/api";
import type { SessionUser } from "@/lib/types";
import { BrandMark, Field, GlassCheck, PANEL } from "@/components/ui";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

export function AuthScreen({
  theme,
  onToggleTheme,
  onAuthenticated,
  onServerChanged,
  initialNotice,
}: {
  theme: "light" | "dark";
  onToggleTheme: (dark: boolean) => void;
  onAuthenticated: (user: SessionUser) => void;
  onServerChanged: () => void;
  initialNotice?: string | null;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<"student" | "mentor">("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [grade, setGrade] = useState<string>("高一");
  const [agree, setAgree] = useState(true);
  const [error, setError] = useState<string | null>(initialNotice ?? null);
  const userRef = useRef<SessionUser | null>(null);

  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState(getDisplayServerUrl());
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverChecking, setServerChecking] = useState(false);

  async function submit() {
    setError(null);
    userRef.current = null;
    const fail = (msg: string): never => {
      setError(msg);
      throw new Error(msg);
    };
    const u = username.trim();
    if (!u || !password) fail("请输入用户名和密码");
    if (mode === "register") {
      if (!/^[a-zA-Z0-9_一-龥]{3,20}$/.test(u)) fail("用户名需为 3-20 位字母、数字、下划线或中文");
      if (password.length < 6) fail("密码至少需要 6 位");
      if (!agree) fail("请先勾选并同意学习使用规范");
    }
    try {
      if (mode === "login") {
        await api("/api/auth/login", { method: "POST", body: { username: u, password } });
      } else {
        await api("/api/auth/register", {
          method: "POST",
          body: { username: u, password, role, displayName: displayName.trim() || undefined, grade: role === "student" ? grade : undefined },
        });
      }
      const me = await api<{ user: SessionUser }>("/api/auth/me");
      userRef.current = me.user;
    } catch (e) {
      const msg = (e as Error)?.message || "操作失败，请稍后重试";
      setError(msg);
      throw e instanceof Error ? e : new Error(msg);
    }
  }

  async function saveServer() {
    setServerError(null);
    const raw = serverInput.trim();
    if (!raw && !window.location.protocol.startsWith("http")) {
      setServerError("请输入服务器地址");
      return;
    }
    setServerChecking(true);
    try {
      normalizeServerUrl(raw);
    } finally {
      setServerChecking(false);
    }

    const prev = getServerUrl();
    setServerUrl(serverInput);
    setServerOpen(false);
    if (prev !== getServerUrl()) {
      await clearSessionCookies();
      onServerChanged();
    }
  }

  const t = theme;

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#fbfbfc] text-[#0b0b0c] dark:bg-[#08090a] dark:text-white">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-72 bg-[linear-gradient(180deg,rgba(50,145,255,0.1),rgba(251,251,252,0))] dark:bg-[linear-gradient(180deg,rgba(50,145,255,0.16),rgba(8,9,10,0))]" />
        <div className="fine-grid absolute inset-0 opacity-60" />
      </div>

      <div className="relative z-10 mx-auto max-w-md px-5 pt-auth-safe pb-auth-safe">
        <div className="flex h-10 items-center justify-between">
          <BrandMark compact />
          <div className="flex items-center gap-2">
            <GlassButton
              size="md"
              icon={<Server />}
              className="w-10 !px-0"
              aria-label="服务器设置"
              onClick={() => {
                setServerInput(getServerUrl() || getDisplayServerUrl());
                setServerError(null);
                setServerOpen(true);
              }}
            />
            <Switch label="" checked={t === "dark"} onChange={onToggleTheme} size="md" theme={t} color="#3291FF" />
          </div>
        </div>

        <div className="mt-7">
          <div className="mb-3">
            <GlassBadge>Beta</GlassBadge>
          </div>
          <h1 className="font-art text-[36px] leading-[1.2] text-[#0b0b0c] dark:text-white">
            找到适合你的
            <br />
            学习路径<span className="text-[#3291FF]">。</span>
          </h1>
          <p className="mt-2 text-sm text-[#52525b] dark:text-zinc-300">个性化计划 · AI 辅导 · 错题复习</p>
        </div>

        <AmbientBackdrop variant="sky" className="mt-6 rounded-3xl p-3.5">
          <GlassTabs
            aria-label="登录或注册"
            options={[
              { value: "login", label: "登录" },
              { value: "register", label: "注册" },
            ]}
            value={mode}
            onValueChange={(v) => {
              setMode(v);
              setError(null);
            }}
            size="md"
            surface="liquid"
            className="relative z-10 w-full"
          />
        </AmbientBackdrop>

        <div className={`${PANEL} mt-4 space-y-4 rounded-3xl p-5`}>
          {mode === "register" && (
            <Field label="账号身份">
              <GlassTabs
                aria-label="选择账号身份"
                options={[
                  { value: "student", label: "学生" },
                  { value: "mentor", label: "家长 / 老师" },
                ]}
                value={role}
                onValueChange={(v) => setRole(v)}
                size="md"
                className="w-full"
              />
            </Field>
          )}

          <Field label="用户名">
            <GlassInput
              size="lg"
              className="w-full"
              placeholder="请输入用户名"
              value={username}
              onValueChange={(v) => setUsername(v)}
              clearLabel="清除"
              autoCapitalize="none"
              autoComplete="username"
            />
          </Field>

          <Field label="密码">
            <GlassInput
              size="lg"
              className="w-full"
              type="password"
              placeholder={mode === "register" ? "至少 6 位字符" : "请输入密码"}
              value={password}
              onValueChange={(v) => setPassword(v)}
              clearLabel="清除"
              onKeyDown={(e) => {
                if (e.key === "Enter") void submit().catch(() => {});
              }}
            />
          </Field>

          {mode === "register" && (
            <>
              <Field label="昵称">
                <GlassInput size="lg" className="w-full" placeholder="昵称（默认与用户名相同）" value={displayName} onValueChange={(v) => setDisplayName(v)} clearLabel="清除" />
              </Field>
              {role === "student" && (
                <Field label="年级">
                  <GlassTabs
                    aria-label="选择年级"
                    options={GRADES.map((g) => ({ value: g, label: g }))}
                    value={grade}
                    onValueChange={setGrade}
                    size="md"
                    className="w-full"
                  />
                </Field>
              )}
              <GlassCheck
                checked={agree}
                onChange={setAgree}
                label="我已阅读并同意知径学习使用规范"
                size="md"
              />
            </>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <GlassActionButton
              size="lg"
              material="tinted"
              className="bg-[#3291FF] text-white"
              icon={<ArrowRight />}
              pendingLabel={mode === "login" ? "正在登录…" : "正在注册…"}
              successLabel={mode === "login" ? "登录成功" : "创建成功"}
              errorLabel="失败，点击重试"
              onAction={submit}
              sweep={{
                from: "center",
                colors: ["#0b3fb8", "#0a6cff", "#5aa9ff", "#d6e9ff"],
                change: () => {
                  if (userRef.current) onAuthenticated(userRef.current);
                },
              }}
            >
              {mode === "login" ? "登录知径" : "创建账号"}
            </GlassActionButton>
          </div>
        </div>
      </div>

      <GlassDialog open={serverOpen} onOpenChange={setServerOpen}>
        <GlassDialogContent>
          <div className="space-y-4">
            <div>
              <GlassDialogTitle>服务器设置</GlassDialogTitle>
              <GlassDialogDescription>模拟器访问本机用 http://10.0.2.2:端口</GlassDialogDescription>
            </div>
            <GlassInput
              size="lg"
              className="w-full"
              value={serverInput}
              onValueChange={(v) => setServerInput(v)}
              placeholder="https://your-domain.com"
              clearLabel="清除"
              autoCapitalize="none"
              aria-label="服务器地址"
            />
            {serverError && <p className="text-xs text-[#dc2626]">{serverError}</p>}
          </div>
          <GlassDialogFooter stack={false}>
            <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => setServerOpen(false)}>
              取消
            </GlassButton>
            <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" disabled={serverChecking} onClick={saveServer}>
              保存地址
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
}
