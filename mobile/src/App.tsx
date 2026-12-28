import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import {
  LayoutDashboard,
  CalendarRange,
  MessageSquareText,
  NotebookPen,
  Settings,
  Users,
} from "lucide-react";
import { GlassStyles } from "@/components/liquid-glass";
import GlassTabBar from "@/components/liquid-glass/glass-tab-bar";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { api, setUnauthorizedHandler } from "@/lib/api";
import { ThemeContext, type ThemeMode } from "@/lib/theme";
import type { Mistake, SessionUser } from "@/lib/types";
import { BrandMark, CANVAS } from "@/components/ui";
import { AuthScreen } from "@/screens/AuthScreen";
import { DashboardScreen } from "@/screens/DashboardScreen";
import { PlanScreen } from "@/screens/PlanScreen";
import { TutorChatScreen, TutorScreen } from "@/screens/TutorScreen";
import { MistakeDetailScreen, MistakeNewScreen, MistakesScreen } from "@/screens/MistakesScreen";
import { QuizDetailScreen, QuizzesScreen } from "@/screens/QuizzesScreen";
import { ReportsScreen } from "@/screens/ReportsScreen";
import { MeScreen } from "@/screens/MeScreen";
import { AdminScreen } from "@/screens/AdminScreen";
import { MentorStudentScreen, MentorStudentsScreen } from "@/screens/MentorScreens";

type RouteEntry = { name: string; params?: Record<string, unknown> };

const STUDENT_TABS = new Set(["home", "plan", "tutor", "mistakes", "me"]);
const MENTOR_TABS = new Set(["students", "me"]);

const STUDENT_TAB_ITEMS = [
  { value: "home", label: "概览", icon: <LayoutDashboard /> },
  { value: "plan", label: "计划", icon: <CalendarRange /> },
  { value: "tutor", label: "辅导", icon: <MessageSquareText /> },
  { value: "mistakes", label: "错题", icon: <NotebookPen /> },
  { value: "me", label: "我的", icon: <Settings /> },
];

const MENTOR_TAB_ITEMS = [
  { value: "students", label: "学生", icon: <Users /> },
  { value: "me", label: "我的", icon: <Settings /> },
];

function applyThemeDom(next: ThemeMode) {
  localStorage.setItem("liquid-glass-theme", next);
  const root = document.documentElement;
  root.classList.toggle("dark", next === "dark");
  root.dataset.theme = next;
  root.style.colorScheme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "dark" ? "#08090a" : "#fbfbfc");
}

interface SystemInsets {
  top: number;
  bottom: number;
}

const ChromePlugin = registerPlugin<{
  setStyle(options: { dark: boolean }): Promise<SystemInsets>;
  getInsets(): Promise<SystemInsets>;
  addListener(eventName: "systemInsets", listenerFunc: (insets: SystemInsets) => void): Promise<{ remove: () => void }>;
}>("ZhijingChrome");

function applyInsetsCss(insets: SystemInsets | undefined) {
  if (!insets) return;
  const root = document.documentElement;
  root.style.setProperty("--sat", `${insets.top}px`);
  root.style.setProperty("--sab", `${insets.bottom}px`);
  window.dispatchEvent(new CustomEvent("zhijing-insets", { detail: insets }));
}

async function syncStatusBar(theme: ThemeMode): Promise<SystemInsets | undefined> {
  if (!Capacitor.isNativePlatform()) return undefined;
  try {
    const insets = await ChromePlugin.setStyle({ dark: theme === "dark" });
    applyInsetsCss(insets);
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.setStyle({ style: theme === "dark" ? Style.Dark : Style.Light });
    return insets;
  } catch {
    return undefined;
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [serverEpoch, setServerEpoch] = useState(0);
  const [tab, setTab] = useState<string>("home");
  const [topInset, setTopInset] = useState<number>(() => {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sat"));
    return Number.isFinite(v) ? v : 0;
  });
  const [stack, setStack] = useState<RouteEntry[]>([]);
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const userRef = useRef(user);
  userRef.current = user;

  const changeTheme = useCallback((next: ThemeMode) => {
    applyThemeDom(next);
    setTheme(next);
    void syncStatusBar(next);
  }, []);

  useEffect(() => {
    const onCustomTheme = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      const next: ThemeMode = detail === "dark" ? "dark" : detail === "light" ? "light" : document.documentElement.classList.contains("dark") ? "dark" : "light";
      applyThemeDom(next);
      setTheme(next);
      void syncStatusBar(next);
    };
    window.addEventListener("zhijing-theme", onCustomTheme);
    return () => window.removeEventListener("zhijing-theme", onCustomTheme);
  }, []);

  useEffect(() => {
    void syncStatusBar(theme).then((insets) => {
      if (insets) setTopInset(insets.top);
    });
  }, [theme]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => void } | null = null;
    void ChromePlugin.addListener("systemInsets", (insets) => {
      applyInsetsCss(insets);
      setTopInset(insets.top);
    }).then((h) => {
      handle = h;
    });
    const refresh = () => {
      void ChromePlugin.getInsets().then((insets) => {
        applyInsetsCss(insets);
        setTopInset(insets.top);
      });
    };
    window.addEventListener("resize", refresh);
    const timer = window.setTimeout(refresh, 1500);
    return () => {
      handle?.remove();
      window.removeEventListener("resize", refresh);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (userRef.current) {
        setAuthNotice("登录状态已失效，请重新登录");
        setUser(null);
        setStack([]);
      }
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<{ user: SessionUser | null }>("/api/auth/me")
      .then((res) => {
        if (cancelled) return;
        if (res.user) {
          setUser(res.user);
          setTab(res.user.role === "mentor" ? "students" : "home");
        }
      })
      .catch(() => {
        // Unauthenticated or unreachable server: show login screen
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pop = useCallback(() => {
    setStack((prev) => prev.slice(0, -1));
    window.scrollTo({ top: 0 });
  }, []);

  const navigate = useCallback((route: string, params?: Record<string, unknown>) => {
    const u = userRef.current;
    if (!u) return;
    const rootSet = u.role === "mentor" ? MENTOR_TABS : STUDENT_TABS;
    window.scrollTo({ top: 0 });
    if (rootSet.has(route)) {
      setStack([]);
      setTab(route);
    } else {
      setStack((prev) => [...prev, { name: route, params }]);
    }
  }, []);

  const goBackOrHome = useCallback(() => {
    if (stackRef.current.length > 0) {
      pop();
      return;
    }
    const defaultTab = userRef.current?.role === "mentor" ? "students" : "home";
    if (tabRef.current !== defaultTab) {
      setTab(defaultTab);
      window.scrollTo({ top: 0 });
      return;
    }
    void CapApp.minimizeApp();
  }, [pop]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = CapApp.addListener("backButton", goBackOrHome);
    return () => {
      void sub.then((h) => h.remove()).catch(() => {});
    };
  }, [goBackOrHome]);

  const handleLogout = useCallback(() => {
    setUser(null);
    setStack([]);
    setTab("home");
    setAuthNotice(null);
  }, []);

  const content = () => {
    if (!authChecked) {
      return (
        <div className={`flex min-h-dvh flex-col items-center justify-center gap-5 ${CANVAS}`}>
          <BrandMark />
          <p className="text-xs text-[#66666e] dark:text-zinc-400">正在进入知径…</p>
        </div>
      );
    }

    if (!user) {
      return (
        <AuthScreen
          key={serverEpoch}
          theme={theme}
          onToggleTheme={(dark) => changeTheme(dark ? "dark" : "light")}
          onAuthenticated={(u) => {
            setUser(u);
            setAuthNotice(null);
            setStack([]);
            setTab(u.role === "mentor" ? "students" : "home");
            window.scrollTo({ top: 0 });
          }}
          onServerChanged={() => setServerEpoch((n) => n + 1)}
          initialNotice={authNotice}
        />
      );
    }

    const top = stack[stack.length - 1];
    if (top) {
      switch (top.name) {
        case "tutorChat":
          return <TutorChatScreen id={Number(top.params?.id)} onBack={pop} />;
        case "mistakeNew":
          return <MistakeNewScreen onBack={pop} />;
        case "mistakeDetail":
          return (
            <MistakeDetailScreen
              id={Number(top.params?.id)}
              initial={top.params?.initial as Mistake | undefined}
              onBack={pop}
            />
          );
        case "quizzes":
          return <QuizzesScreen onOpenQuiz={(id) => navigate("quizDetail", { id })} onBack={pop} />;
        case "quizDetail":
          return <QuizDetailScreen id={Number(top.params?.id)} onBack={pop} />;
        case "reports":
          return <ReportsScreen onBack={pop} />;
        case "admin":
          return user.isAdmin ? <AdminScreen onBack={pop} /> : null;
        case "mentorStudent":
          return <MentorStudentScreen id={Number(top.params?.id)} onBack={pop} />;
        default:
          break;
      }
    }

    const isMentor = user.role === "mentor";
    return (
      <>
        <div className={`min-h-dvh ${CANVAS} ${top ? "" : "pt-sat pb-tabbar-safe"}`}>
          {isMentor ? (
            tab === "me" ? (
              <MeScreen
                user={user}
                onNavigate={navigate}
                onUserUpdated={setUser}
                onLogout={handleLogout}
              />
            ) : (
              <MentorStudentsScreen onOpenStudent={(id) => navigate("mentorStudent", { id })} />
            )
          ) : tab === "plan" ? (
            <PlanScreen onNavigate={navigate} />
          ) : tab === "tutor" ? (
            <TutorScreen onNavigate={navigate} />
          ) : tab === "mistakes" ? (
            <MistakesScreen onNavigate={navigate} />
          ) : tab === "me" ? (
            <MeScreen
              user={user}
              onNavigate={navigate}
              onUserUpdated={setUser}
              onLogout={handleLogout}
            />
          ) : (
            <DashboardScreen user={user} onNavigate={navigate} />
          )}
        </div>

        <GlassTabBar
          items={isMentor ? MENTOR_TAB_ITEMS : STUDENT_TAB_ITEMS}
          value={tab}
          onValueChange={(v) => {
            setTab(v);
            setStack([]);
            window.scrollTo({ top: 0 });
          }}
          aria-label="主导航"
          className="fixed left-4 right-4 bottom-tabbar-safe z-30 mx-auto"
          style={{ width: "auto" }}
        />
      </>
    );
  };

  return (
    <ThemeContext.Provider value={theme}>
      <GlassStyles />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-sat bg-[#fbfbfc] dark:bg-[#08090a]" />
      <GlassToaster title="知径" offset={16 + topInset} labels={{ less: "收起", clear: "清空" }} side="top" align="center" />
      <GlassSurfaceProvider surface="hybrid">
        {content()}
      </GlassSurfaceProvider>
    </ThemeContext.Provider>
  );
}
