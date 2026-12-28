import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";

type Particle = { id: number; left: number; top: number; char: string; color: string; dx: string };

const PAT_LINES = [
  "嘿嘿，被摸头杀啦～",
  "今天也要元气满满！",
  "你专注的样子真好看！",
  "喝口水休息一下吧～",
  "难题都会迎刃而解的！",
  "陪你一起慢慢变厉害！",
];
const SHY_LINES = ["被摸头杀啦，好害羞呀～", "再摸就要长蘑菇啦！"];
const MOOD_LINES: Record<number, string> = {
  5: "哇！状态发光的小太阳！",
  4: "状态不错哦，保持节奏！",
  3: "平平稳稳，也是在前进～",
  2: "辛苦啦，先深呼吸一下吧",
  1: "抱抱你，今天轻轻慢慢来",
};
const IDLE_LINES = ["点我一下，给你加魔法！", "今天想一起攻克哪一科？"];

function Star({ x, y, r, fill, opacity = 1, className = "" }: { x: number; y: number; r: number; fill: string; opacity?: number; className?: string }) {
  const d = `M ${x} ${y - r} L ${x + r * 0.3} ${y - r * 0.3} L ${x + r} ${y} L ${x + r * 0.3} ${y + r * 0.3} L ${x} ${y + r} L ${x - r * 0.3} ${y + r * 0.3} L ${x - r} ${y} L ${x - r * 0.3} ${y - r * 0.3} Z`;
  return <path d={d} fill={fill} opacity={opacity} className={className} />;
}

export function CheckinPet({
  mood,
  checkedIn,
  streak,
  celebrateToken,
  patToken = 0,
  onMoodRequest,
}: {
  mood: number;
  checkedIn: boolean;
  streak: number;
  celebrateToken: number;
  patToken?: number;
  onMoodRequest?: () => void;
}) {
  const uid = useId().replace(/:/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [eyeMode, setEyeMode] = useState<"open" | "happy" | "wink" | "shy">("open");
  const [bounceKey, setBounceKey] = useState(0);
  const [bouncing, setBouncing] = useState(false);
  const [cheering, setCheering] = useState(false);
  const [bubble, setBubble] = useState(() => (checkedIn ? `已经连续 ${streak} 天啦，好棒！` : IDLE_LINES[0]));
  const [bubbleKey, setBubbleKey] = useState(0);
  const [particles, setParticles] = useState<Particle[]>([]);
  const patCountRef = useRef(0);
  const patWindowRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const lastTokenRef = useRef(celebrateToken);
  const lastPatTokenRef = useRef(patToken);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const say = useCallback((text: string) => {
    setBubble(text);
    setBubbleKey((k) => k + 1);
  }, []);

  const spawnParticles = useCallback((count: number, chars: string[], colors: string[]) => {
    const batch: Particle[] = Array.from({ length: count }, (_, i) => ({
      id: Date.now() + Math.random() + i,
      left: 22 + Math.random() * 56,
      top: 28 + Math.random() * 22,
      char: chars[i % chars.length],
      color: colors[i % colors.length],
      dx: `${Math.round((Math.random() - 0.5) * 110)}px`,
    }));
    const ids = new Set(batch.map((p) => p.id));
    setParticles((prev) => [...prev.slice(-20), ...batch]);
    later(() => setParticles((prev) => prev.filter((p) => !ids.has(p.id))), 1200);
  }, [later]);

  useEffect(() => {
    let active = true;
    let timer = 0;
    const loop = () => {
      timer = window.setTimeout(() => {
        if (!active) return;
        setBlink(true);
        window.setTimeout(() => {
          if (active) setBlink(false);
          loop();
        }, 135);
      }, 2500 + Math.random() * 2600);
    };
    loop();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = wrapRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.45;
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 180));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 180));
        setGaze((prev) => (Math.abs(prev.x - nx * 4.5) > 0.25 || Math.abs(prev.y - ny * 3.5) > 0.25 ? { x: nx * 4.5, y: ny * 3.5 } : prev));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const triggerCheer = useCallback((text: string) => {
    setCheering(true);
    setEyeMode("happy");
    setBouncing(true);
    setBounceKey((k) => k + 1);
    say(text);
    spawnParticles(14, ["✦", "★", "♥", "✧"], ["#f59e0b", "#3291FF", "#ec4899", "#8b5cf6", "#10b981"]);
    later(() => {
      setCheering(false);
      setEyeMode("open");
    }, 2800);
    later(() => setBouncing(false), 900);
  }, [later, say, spawnParticles]);

  useEffect(() => {
    if (patToken !== lastPatTokenRef.current) {
      lastPatTokenRef.current = patToken;
      if (patToken > 0) {
        setEyeMode("wink");
        setBouncing(true);
        setBounceKey((k) => k + 1);
        say(PAT_LINES[(patToken - 1) % PAT_LINES.length]);
        spawnParticles(8, ["♥", "✦", "✧"], ["#fb7185", "#f59e0b", "#3291FF"]);
        later(() => { setEyeMode("open"); setBouncing(false); }, 1100);
      }
    }
  }, [patToken, later, say, spawnParticles]);

  useEffect(() => {
    if (celebrateToken !== lastTokenRef.current) {
      lastTokenRef.current = celebrateToken;
      if (celebrateToken > 0) {
        triggerCheer(`打卡成功！已连续 ${Math.max(1, streak)} 天，太棒啦！`);
      }
    }
  }, [celebrateToken, streak, triggerCheer]);

  function onPetTap(e: ReactPointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    const now = Date.now();
    if (now - patWindowRef.current < 2600) patCountRef.current += 1;
    else patCountRef.current = 1;
    patWindowRef.current = now;

    const shy = patCountRef.current >= 5;
    setCheering(false);
    setBouncing(true);
    setBounceKey((k) => k + 1);
    setEyeMode(shy ? "shy" : patCountRef.current % 3 === 0 ? "wink" : "happy");

    if (shy) {
      say(SHY_LINES[patCountRef.current % SHY_LINES.length]);
      patCountRef.current = 0;
    } else if (checkedIn && mood >= 4 && Math.random() < 0.35) {
      say(`已经连续 ${streak} 天啦，继续冲鸭！`);
    } else {
      say(PAT_LINES[Math.floor(Math.random() * PAT_LINES.length)]);
    }
    spawnParticles(7, ["♥", "✦", "♥", "✧"], ["#fb7185", "#f59e0b", "#a78bfa", "#38bdf8"]);
    later(() => {
      setEyeMode("open");
      setBouncing(false);
    }, 1100);
  }

  useEffect(() => {
    if (eyeMode !== "open") return;
    const moodLine = checkedIn ? `今日已打卡，${MOOD_LINES[mood] ?? IDLE_LINES[0]}` : MOOD_LINES[mood];
    if (moodLine) say(moodLine);
    // Only react to mood / checkedIn changes from outside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, checkedIn]);

  const showClosed = blink || eyeMode === "shy";
  const eyeColor = "#2a2356";
  const irisCy = 121 + gaze.y * 0.7;
  const pupilDx = gaze.x;
  const pupilDy = gaze.y * 0.7;

  const openEye = (cx: number, mirror: boolean) => (
    <g>
      <ellipse cx={cx} cy={122} rx={14.5} ry={17} fill="#ffffff" />
      <ellipse cx={cx + pupilDx} cy={irisCy} rx={11.8} ry={14.5} fill={`url(#${uid}-iris)`} />
      <ellipse cx={cx + pupilDx * 1.2} cy={irisCy + pupilDy * 0.5} rx={6.2} ry={8.4} fill={eyeColor} />
      <circle cx={cx - 4.2 + pupilDx} cy={113.5 + pupilDy} r={4.3} fill="#ffffff" />
      <circle cx={cx + 4.6 + pupilDx} cy={127 + pupilDy} r={2.1} fill="#ffffff" opacity={0.92} />
      <Star x={cx + 4.2 + pupilDx} y={113.8 + pupilDy} r={2.5} fill="#fef08a" />
      <path
        d={mirror ? `M ${cx - 15} 115 C ${cx - 10} 100 ${cx + 11} 100 ${cx + 15} 114` : `M ${cx - 15} 114 C ${cx - 11} 100 ${cx + 10} 100 ${cx + 15} 115`}
        fill="none"
        stroke={eyeColor}
        strokeWidth={4.6}
        strokeLinecap="round"
      />
      <path
        d={mirror ? `M ${cx + 14} 115 l 4 -2` : `M ${cx - 14} 115 l -4 -2`}
        stroke={eyeColor}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <path d={`M ${cx - 9} 134 Q ${cx} 137 ${cx + 9} 134`} fill="none" stroke={eyeColor} strokeWidth={1.8} strokeLinecap="round" opacity={0.5} />
    </g>
  );

  const closedEye = (cx: number) => <path d={`M ${cx - 12} 122 Q ${cx} 129 ${cx + 12} 122`} fill="none" stroke={eyeColor} strokeWidth={3.6} strokeLinecap="round" />;
  const happyEye = (cx: number) => <path d={`M ${cx - 12} 125 Q ${cx} 108 ${cx + 12} 125`} fill="none" stroke={eyeColor} strokeWidth={4.2} strokeLinecap="round" />;
  const winkEye = (cx: number) => (
    <>
      <path d={`M ${cx - 12} 123 Q ${cx} 130 ${cx + 12} 120`} fill="none" stroke={eyeColor} strokeWidth={3.8} strokeLinecap="round" />
      <path d={`M ${cx - 11} 118 l -3 -3`} stroke={eyeColor} strokeWidth={2.5} strokeLinecap="round" />
    </>
  );

  const browTilt = mood >= 4 ? -4 : mood === 3 ? 0 : 4;
  const blushOpacity = eyeMode === "shy" || eyeMode === "happy" ? 0.62 : mood === 1 ? 0.3 : 0.42;

  const mouth = () => {
    if (cheering || eyeMode === "happy" || mood === 5 || checkedIn) {
      return (
        <g>
          <path d="M 119 141 Q 130 161 141 141 Z" fill="#9f1239" stroke="#7c2d4e" strokeWidth={2} strokeLinejoin="round" />
          <path d="M 123 149 Q 130 157 137 149 Z" fill="#fb7185" />
        </g>
      );
    }
    if (eyeMode === "wink" || eyeMode === "shy" || mood === 4) {
      return <path d="M 119 143 Q 125 149 130 144 Q 135 149 141 143" fill="none" stroke="#7c2d4e" strokeWidth={2.6} strokeLinecap="round" />;
    }
    if (mood === 3) return <path d="M 123 144 Q 130 150 137 144" fill="none" stroke="#7c2d4e" strokeWidth={2.5} strokeLinecap="round" />;
    if (mood === 2) return <path d="M 123 146 Q 127 144 130 146 Q 133 148 137 145" fill="none" stroke="#7c2d4e" strokeWidth={2.4} strokeLinecap="round" />;
    return <ellipse cx={130} cy={146} rx={3.6} ry={4.5} fill="#fda4af" stroke="#7c2d4e" strokeWidth={2} />;
  };

  return (
    <div className="relative flex w-full flex-col items-center select-none">
      {/* Speech bubble in display art font */}
      <div
        key={bubbleKey}
        aria-live="polite"
        className="pet-bubble-in pointer-events-none relative z-20 mb-1.5 max-w-full rounded-[20px] rounded-bl-md border border-white/80 bg-white/95 px-3.5 py-2 text-center shadow-[0_8px_24px_rgba(50,145,255,0.16)] dark:border-white/15 dark:bg-[#1b2238]/95"
      >
        <span className="font-art text-[15px] text-[#4c3aa8] dark:text-[#c4b5fd]">{bubble}</span>
      </div>

      <div
        ref={wrapRef}
        role="button"
        tabIndex={0}
        aria-label={`精灵小径，点我互动。当前连续打卡 ${streak} 天`}
        onPointerDown={onPetTap}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPetTap(e as unknown as ReactPointerEvent<HTMLDivElement>);
          }
        }}
        onDoubleClick={onMoodRequest}
        className="pet-float relative -mt-1 h-[196px] w-[196px] cursor-pointer touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-4 rounded-full"
      >
        <div key={bounceKey} className={bouncing ? "pet-bob h-full w-full" : "h-full w-full"}>
          <svg viewBox="0 0 260 280" className="size-full overflow-visible drop-shadow-[0_14px_22px_rgba(80,70,180,0.16)]" aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-hair`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a5b4fc" />
                <stop offset="52%" stopColor="#93c5fd" />
                <stop offset="100%" stopColor="#7dd3fc" />
              </linearGradient>
              <linearGradient id={`${uid}-hairBack`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
              <radialGradient id={`${uid}-skin`} cx="50%" cy="42%" r="62%">
                <stop offset="0%" stopColor="#fffaf5" />
                <stop offset="78%" stopColor="#ffefe6" />
                <stop offset="100%" stopColor="#ffe2d6" />
              </radialGradient>
              <linearGradient id={`${uid}-iris`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#312e81" />
                <stop offset="48%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
              <linearGradient id={`${uid}-cape`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#60a5fa" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
              <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={mood >= 4 ? "#fde68a" : mood === 3 ? "#bae6fd" : "#c7d2fe"} stopOpacity={0.65} />
                <stop offset="100%" stopColor={mood >= 4 ? "#fde68a" : "#bae6fd"} stopOpacity={0} />
              </radialGradient>
              <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>

            {/* Soft magic aura */}
            <circle cx={130} cy={132} r={118} fill={`url(#${uid}-aura)`} />
            {/* Orbiting stars */}
            <g transform={`translate(130 138)`}>
              <g className="pet-orb-spin" style={{ transformOrigin: "0px 0px" } as CSSProperties}>
                <Star x={-92} y={0} r={7} fill="#fbbf24" opacity={0.9} />
                <Star x={92} y={0} r={5.5} fill="#38bdf8" opacity={0.85} />
                <circle cx={0} cy={-100} r={3.5} fill="#f472b6" className="twinkle" />
              </g>
            </g>

            {/* Ground shadow */}
            <ellipse cx={130} cy={261} rx={48} ry={10} fill="#6366f1" opacity={0.16} />

            {/* Back hair */}
            <path
              d="M 66 110 C 58 56 92 34 130 34 C 168 34 202 56 194 110 L 206 184 C 188 198 164 202 130 202 C 96 202 72 198 54 184 Z"
              fill={`url(#${uid}-hairBack)`}
            />

            {/* Body group with breathing */}
            <g className="pet-breathe">
              {/* Elf ears */}
              <path d="M 74 108 C 50 94 32 84 29 94 C 27 105 48 127 76 132 Z" fill="#ffe8dc" stroke="#f3c9ba" strokeWidth={2} />
              <path d="M 69 111 C 54 102 42 96 40 101 C 40 107 54 120 70 123 Z" fill="#fda4af" opacity={0.65} />
              <path d="M 186 108 C 210 94 228 84 231 94 C 233 105 212 127 184 132 Z" fill="#ffe8dc" stroke="#f3c9ba" strokeWidth={2} />
              <path d="M 191 111 C 206 102 218 96 220 101 C 220 107 206 120 190 123 Z" fill="#fda4af" opacity={0.65} />

              {/* Ear star earring */}
              <g transform="translate(48 122)">
                <line x1={0} y1={0} x2={0} y2={8} stroke="#f59e0b" strokeWidth={2} />
                <path d="M 0 5 L 2.4 9.5 L 7 10.4 L 3.8 13.8 L 4.6 18.5 L 0 16.2 L -4.6 18.5 L -3.8 13.8 L -7 10.4 L -2.4 9.5 Z" fill={`url(#${uid}-gold)`} />
              </g>

              {/* Little feet */}
              <ellipse cx={108} cy={245} rx={14} ry={9} fill="#4338ca" />
              <ellipse cx={152} cy={245} rx={14} ry={9} fill="#4338ca" />

              {/* Cape / tunic */}
              <path d="M 86 178 C 98 166 162 166 174 178 L 189 236 C 168 249 92 249 71 236 Z" fill={`url(#${uid}-cape)`} />
              <path d="M 74 232 C 98 242 162 242 186 232" fill="none" stroke="#e0f2fe" strokeWidth={4} strokeLinecap="round" opacity={0.85} />
              <circle cx={130} cy={212} r={4} fill="#fef3c7" opacity={0.9} />

              {/* Scarf */}
              <path d="M 150 184 L 174 210 C 178 215 170 222 165 218 L 140 192 Z" fill="#fff7ed" stroke="#f5d9b8" strokeWidth={1.5} />
              <path d="M 84 176 C 100 164 160 164 176 176 C 181 187 166 195 130 195 C 94 195 79 187 84 176 Z" fill="#fffaf0" stroke="#f5d9b8" strokeWidth={2} />
              <circle cx={155} cy={182} r={7.5} fill={`url(#${uid}-gold)`} />

              {/* Face */}
              <ellipse cx={130} cy={114} rx={60} ry={53} fill={`url(#${uid}-skin)`} />

              {/* Side locks */}
              <path d="M 72 94 C 60 118 62 148 75 162 C 81 148 81 120 78 100 Z" fill={`url(#${uid}-hair)`} />
              <path d="M 188 94 C 200 118 198 148 185 162 C 179 148 179 120 182 100 Z" fill={`url(#${uid}-hair)`} />

              {/* Eyes */}
              {eyeMode === "happy"
                ? (<>{happyEye(106)}{happyEye(154)}</>)
                : showClosed
                  ? (<>{closedEye(106)}{closedEye(154)}</>)
                  : eyeMode === "wink"
                    ? (<>{winkEye(106)}{openEye(154, false)}</>)
                    : (<>{openEye(106, false)}{openEye(154, true)}</>)}

              {/* Eyebrows */}
              <path
                d={`M 93 ${101 + browTilt * 0.5} Q 105 ${97 - browTilt} 117 ${101 - browTilt * 0.4}`}
                fill="none"
                stroke="#6366f1"
                strokeWidth={2.6}
                strokeLinecap="round"
                opacity={0.7}
              />
              <path
                d={`M 143 ${101 - browTilt * 0.4} Q 155 ${97 - browTilt} 167 ${101 + browTilt * 0.5}`}
                fill="none"
                stroke="#6366f1"
                strokeWidth={2.6}
                strokeLinecap="round"
                opacity={0.7}
              />

              {/* Blush */}
              <ellipse cx={88} cy={139} rx={9.5} ry={5.5} fill="#fb7185" opacity={blushOpacity} />
              <ellipse cx={172} cy={139} rx={9.5} ry={5.5} fill="#fb7185" opacity={blushOpacity} />
              <path d="M 85 137 l 2 4 M 90 136 l 2 4" stroke="#f43f5e" strokeWidth={1.4} strokeLinecap="round" opacity={blushOpacity + 0.15} />
              <path d="M 169 137 l 2 4 M 174 136 l 2 4" stroke="#f43f5e" strokeWidth={1.4} strokeLinecap="round" opacity={blushOpacity + 0.15} />

              {mouth()}

              {/* Bangs over forehead */}
              <path
                d="M 69 102 C 64 52 98 42 130 42 C 162 42 196 52 191 102 C 183 92 176 84 169 88 C 163 96 156 92 150 82 C 143 94 133 94 126 83 C 118 94 107 94 101 85 C 93 95 80 97 69 102 Z"
                fill={`url(#${uid}-hair)`}
              />
              <path d="M 92 62 C 108 52 138 50 162 58" fill="none" stroke="#e0f2fe" strokeWidth={4} strokeLinecap="round" opacity={0.55} />

              {/* Ahoge curl */}
              <path d="M 128 44 C 120 26 136 16 150 24 C 140 25 135 32 137 44 Z" fill={`url(#${uid}-hair)`} />

              {/* Star hairpin */}
              <g transform="translate(168 72)">
                <path d="M 0 -10 L 2.8 -3.6 L 10 -3 L 4.4 2 L 6.2 9.2 L 0 5.2 L -6.2 9.2 L -4.4 2 L -10 -3 L -2.8 -3.6 Z" fill={`url(#${uid}-gold)`} stroke="#fffbeb" strokeWidth={1.6} />
              </g>
              <Star x={150} y={66} r={4} fill="#f472b6" />
            </g>

            {/* Left arm + star wand */}
            <g className={cheering || eyeMode === "happy" ? "pet-sway" : ""}>
              <path d="M 164 194 C 178 190 188 182 194 172" fill="none" stroke={`url(#${uid}-cape)`} strokeWidth={16} strokeLinecap="round" />
              <circle cx={194} cy={171} r={9} fill="#fff3e8" stroke="#f3c9ba" strokeWidth={1.5} />
              <line x1={196} y1={176} x2={220} y2={132} stroke="#d97706" strokeWidth={4.5} strokeLinecap="round" />
              <circle cx={223} cy={124} r={17} fill="#fde047" opacity={0.28} />
              <path d="M 223 108 L 227.5 119.5 L 240 121 L 230.5 129.5 L 233.5 141.5 L 223 135.5 L 212.5 141.5 L 215.5 129.5 L 206 121 L 218.5 119.5 Z" fill={`url(#${uid}-gold)`} stroke="#fffbeb" strokeWidth={2} />
              <Star x={238} y={104} r={5} fill="#fbbf24" className="twinkle" />
              <Star x={203} y={108} r={4} fill="#38bdf8" className="twinkle" />
            </g>

            {/* Right hand */}
            <path d="M 96 192 C 86 196 82 204 86 210" fill="none" stroke={`url(#${uid}-cape)`} strokeWidth={15} strokeLinecap="round" />
            <circle cx={86} cy={209} r={7.5} fill="#fff3e8" stroke="#f3c9ba" strokeWidth={1.5} />

            {/* Floating halo */}
            <g className="pet-float" style={{ animationDelay: "-1.2s" }}>
              <ellipse cx={130} cy={12} rx={33} ry={7.5} fill="none" stroke={`url(#${uid}-gold)`} strokeWidth={4.5} />
            </g>
          </svg>
        </div>

        {/* Check-in ribbon badge */}
        {checkedIn && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#3291FF] to-[#8b5cf6] px-3 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow-md">
            今日已打卡 · {streak} 天
          </div>
        )}

        {/* Particles */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
          {particles.map((p) => (
            <span
              key={p.id}
              className="pet-particle absolute text-lg"
              style={{ left: `${p.left}%`, top: `${p.top}%`, color: p.color, "--dx": p.dx, "--dx-mid": `calc(${p.dx} * 0.45)` } as CSSProperties}
            >
              {p.char}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
