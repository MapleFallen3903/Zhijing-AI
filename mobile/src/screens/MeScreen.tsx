import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  Copy,
  LogOut,
  Moon,
  Server,
  ShieldCheck,
  UserPen,
} from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassButton } from "@/components/liquid-glass";
import { GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass/glass-button-group";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import Switch from "@/components/liquid-glass/controls/Switch";
import { api, clearSessionCookies, getServerUrl, setServerUrl } from "@/lib/api";
import type { SessionUser } from "@/lib/types";
import { ConfirmDialog, PANEL, PlainPill, SectionHead, SUBTLE } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function MeScreen({
  user,
  onNavigate,
  onUserUpdated,
  onLogout,
}: {
  user: SessionUser;
  onNavigate: (route: string, params?: Record<string, unknown>) => void;
  onUserUpdated: (user: SessionUser) => void;
  onLogout: () => void;
}) {
  const theme = useTheme();
  const [nameOpen, setNameOpen] = useState(false);
  const [nameInput, setNameInput] = useState(user.displayName);
  const [nameError, setNameError] = useState<string | null>(null);

  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [serverError, setServerError] = useState<string | null>(null);

  const [logoutOpen, setLogoutOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ configured: boolean }>("/api/ai/status")
      .then((r) => {
        if (!cancelled) setAiStatus(r.configured);
      })
      .catch(() => {
        if (!cancelled) setAiStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveName() {
    const name = nameInput.trim();
    if (!name || name.length > 20) {
      setNameError("昵称需为 1–20 个字符");
      return;
    }
    try {
      await api("/api/auth/me", { method: "PATCH", body: { displayName: name } });
      onUserUpdated({ ...user, displayName: name });
      setNameOpen(false);
      toast.success("昵称已更新");
    } catch (e) {
      setNameError((e as Error).message);
    }
  }

  async function toggleDark(dark: boolean) {
    const next = dark ? "dark" : "light";
    localStorage.setItem("liquid-glass-theme", next);
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.dataset.theme = next;
    root.style.colorScheme = next;
    window.dispatchEvent(new CustomEvent("zhijing-theme", { detail: next }));
  }

  async function saveServer() {
    setServerError(null);
    if (!serverInput.trim()) {
      setServerError("请输入服务器地址");
      return;
    }
    try {
      await clearSessionCookies();
      setServerUrl(serverInput);
      setServerOpen(false);
      toast.success("服务器地址已更新，请重新登录");
      setTimeout(onLogout, 400);
    } catch (e) {
      setServerError((e as Error).message);
    }
  }

  async function doLogout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout request errors, clear local session anyway
    }
    await clearSessionCookies();
    setLogoutOpen(false);
    onLogout();
  }

  const hasShortcuts = user.role === "student" || user.isAdmin;

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <div className="pt-2">
        <h1 className="font-art text-[28px]">我的</h1>
      </div>

      <div className={`${PANEL} flex items-center gap-4 p-5`}>
        <div className="font-art grid size-14 shrink-0 place-items-center rounded-2xl bg-[#3291FF] text-2xl text-white">
          {user.displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-art truncate text-xl">{user.displayName}</span>
            {user.isAdmin && <PlainPill tone="blue">管理员</PlainPill>}
          </div>
          <div className={`mt-1 text-xs ${SUBTLE}`}>
            @{user.username} · {user.role === "student" ? `学生${user.grade ? ` · ${user.grade}` : ""}` : "家长 / 老师"}
          </div>
        </div>
      </div>

      {hasShortcuts && (
        <AmbientBackdrop variant="sky" className="rounded-3xl p-3.5">
          <div className="relative z-10 flex min-h-12 items-center justify-center py-0.5">
            <GlassButtonGroup aria-label="功能快捷入口" size="lg" surface="liquid">
              {user.role === "student" && (
                <>
                  <GlassButtonGroupItem reveal="学习计划" onClick={() => onNavigate("plan")}>
                    <CalendarRange />
                  </GlassButtonGroupItem>
                  <GlassButtonGroupItem reveal="测验测评" onClick={() => onNavigate("quizzes")}>
                    <ClipboardCheck />
                  </GlassButtonGroupItem>
                  <GlassButtonGroupItem reveal="学情报告" onClick={() => onNavigate("reports")}>
                    <BarChart3 />
                  </GlassButtonGroupItem>
                </>
              )}
              {user.isAdmin && (
                <GlassButtonGroupItem reveal="管理后台" onClick={() => onNavigate("admin")}>
                  <ShieldCheck />
                </GlassButtonGroupItem>
              )}
            </GlassButtonGroup>
          </div>
        </AmbientBackdrop>
      )}

      {user.role === "student" && (
        <div className={`${PANEL} p-4`}>
          <SectionHead title="我的邀请码" />
          <div className="flex h-12 items-center justify-between gap-3 rounded-2xl bg-black/[0.04] px-4 dark:bg-white/[0.06]">
            <span className="font-mono text-xl font-bold tracking-[0.16em] text-[#3291FF]">{user.inviteCode || "—"}</span>
            <GlassButton
              size="md"
              icon={<Copy />}
              iconPosition="start"
              disabled={!user.inviteCode}
              onClick={async () => {
                if (!user.inviteCode) return;
                const ok = await copyText(user.inviteCode);
                if (ok) toast.success("邀请码已复制");
                else toast("复制失败，请手动输入邀请码");
              }}
            >
              复制
            </GlassButton>
          </div>
        </div>
      )}

      <div className={`${PANEL} divide-y divide-black/[0.06] px-4 dark:divide-white/[0.08]`}>
        <div className="flex min-h-[56px] items-center justify-between py-3">
          <div className="flex items-center gap-3">
            <Moon className="size-4 text-[#66666e] dark:text-zinc-400" />
            <span className="text-sm font-medium">深色模式</span>
          </div>
          <Switch label="" checked={theme === "dark"} onChange={toggleDark} size="md" theme={theme} color="#3291FF" />
        </div>

        <button
          type="button"
          className="flex min-h-[56px] w-full items-center justify-between py-3 text-left"
          onClick={() => {
            setNameInput(user.displayName);
            setNameError(null);
            setNameOpen(true);
          }}
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <UserPen className="size-4 text-[#66666e] dark:text-zinc-400" />
            修改昵称
          </span>
          <span className={`flex items-center gap-1 text-xs ${SUBTLE}`}>{user.displayName} <ChevronRight className="size-4" /></span>
        </button>

        <button
          type="button"
          className="flex min-h-[56px] w-full items-center justify-between py-3 text-left"
          onClick={() => {
            setServerInput(getServerUrl());
            setServerError(null);
            setServerOpen(true);
          }}
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Server className="size-4 text-[#66666e] dark:text-zinc-400" />
            服务器地址
          </span>
          <span className={`max-w-[180px] truncate text-xs ${SUBTLE}`}>{getServerUrl() || "同源代理"}</span>
        </button>

        <div className="flex min-h-[56px] items-center justify-between py-3">
          <span className="text-sm font-medium">AI 服务状态</span>
          {aiStatus === null ? <PlainPill>检测中</PlainPill> : aiStatus ? <PlainPill tone="green">已就绪</PlainPill> : <PlainPill tone="amber">未配置</PlainPill>}
        </div>
      </div>

      <GlassButton
        size="lg"
        material="tinted"
        className="w-full bg-rose-500/12 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
        icon={<LogOut />}
        iconPosition="start"
        onClick={() => setLogoutOpen(true)}
      >
        退出当前账号
      </GlassButton>

      <GlassDialog open={nameOpen} onOpenChange={setNameOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>修改昵称</GlassDialogTitle>
          <div className="space-y-2">
            <GlassInput size="lg" className="w-full" value={nameInput} onValueChange={setNameInput} placeholder="输入 1–20 字昵称" clearLabel="清除" aria-label="新昵称" />
            {nameError && <p className="text-xs text-[#dc2626]">{nameError}</p>}
          </div>
          <GlassDialogFooter stack={false}>
            <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => setNameOpen(false)}>取消</GlassButton>
            <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" onClick={saveName}>保存</GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog open={serverOpen} onOpenChange={setServerOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>服务器地址</GlassDialogTitle>
          <GlassDialogDescription>保存后需重新登录</GlassDialogDescription>
          <div className="space-y-2">
            <GlassInput size="lg" className="w-full" value={serverInput} onValueChange={setServerInput} placeholder="http://8.140.252.186" clearLabel="清除" autoCapitalize="none" aria-label="服务器地址" />
            {serverError && <p className="text-xs text-[#dc2626]">{serverError}</p>}
          </div>
          <GlassDialogFooter stack={false}>
            <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => setServerOpen(false)}>取消</GlassButton>
            <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" onClick={saveServer}>保存并重登</GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="退出登录？"
        description="退出后需要重新输入账号密码登录。"
        confirmText="退出登录"
        danger
        onConfirm={doLogout}
      />
    </div>
  );
}
