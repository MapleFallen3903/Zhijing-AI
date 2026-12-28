import type { DayStat } from "@/lib/types";
import { subjectColor } from "@/lib/subjects";
import { SUBTLE } from "@/components/ui";

export function WeekBarChart({ data }: { data: DayStat[] }) {
  const max = Math.max(30, ...data.map((d) => d.minutes));
  const W = 340;
  const H = 150;
  const padB = 26;
  const padT = 20;
  const chartH = H - padB - padT;
  const slot = W / Math.max(1, data.length);
  const barW = Math.min(26, slot * 0.5);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="近 7 天学习时长柱状图">
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <line key={k} x1={4} x2={W - 4} y1={padT + chartH * (1 - k)} y2={padT + chartH * (1 - k)} stroke="currentColor" strokeOpacity={0.08} strokeDasharray="3 4" />
      ))}
      {data.map((d, i) => {
        const h = Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / max) * chartH);
        const x = slot * i + (slot - barW) / 2;
        const y = padT + chartH - h;
        const isMax = d.minutes === max && d.minutes > 0;
        return (
          <g key={d.date}>
            <rect x={x} y={y} width={barW} height={h} rx={7} fill={isMax || i === data.length - 1 ? "#3291FF" : "rgba(50,145,255,0.32)"} />
            {d.minutes > 0 && (
              <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize={10} fontWeight={600} fill="#3291FF">
                {d.minutes}
              </text>
            )}
            <text x={slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize={10} className="fill-[#66666e] dark:fill-[#9c9ca6]">
              {d.label || d.date.slice(5)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ScoreLineChart({ points }: { points: { label: string; score: number }[] }) {
  if (!points.length) return <p className={`py-6 text-center text-xs ${SUBTLE}`}>完成一次测验后展示成绩趋势</p>;
  const W = 340;
  const H = 140;
  const padX = 28;
  const padT = 18;
  const padB = 28;
  const chartH = H - padT - padB;
  const step = points.length > 1 ? (W - padX * 2) / (points.length - 1) : 0;
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? W / 2 : padX + i * step;
    const y = padT + chartH * (1 - Math.max(0, Math.min(100, p.score)) / 100);
    return { x, y, p };
  });
  const path = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`).join(" ");
  const area = `${path} L${coords[coords.length - 1].x},${padT + chartH} L${coords[0].x},${padT + chartH} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="近期测验成绩折线图">
      {[0, 50, 100].map((v) => {
        const y = padT + chartH * (1 - v / 100);
        return (
          <g key={v}>
            <line x1={padX - 8} x2={W - padX + 8} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.08} />
            <text x={4} y={y + 3} fontSize={9} className="fill-[#66666e] dark:fill-[#9c9ca6]">{v}</text>
          </g>
        );
      })}
      <path d={area} fill="url(#scoreAreaGrad)" />
      <defs>
        <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3291FF" stopOpacity={0.24} />
          <stop offset="100%" stopColor="#3291FF" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <path d={path} fill="none" stroke="#3291FF" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      {coords.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r={4} fill="#3291FF" stroke="white" strokeWidth={1.5} />
          <text x={c.x} y={c.y - 9} textAnchor="middle" fontSize={10} fontWeight={700} fill="#3291FF">
            {Math.round(c.p.score)}
          </text>
          <text x={c.x} y={H - 8} textAnchor="middle" fontSize={9} className="fill-[#66666e] dark:fill-[#9c9ca6]">
            {c.p.label.slice(0, 6)}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function SubjectMinutesBars({ items }: { items: { subject: string; minutes: number }[] }) {
  const total = items.reduce((s, it) => s + it.minutes, 0);
  if (!items.length || total <= 0) return <p className={`py-4 text-center text-xs ${SUBTLE}`}>暂无科目学习时长记录</p>;
  const sorted = [...items].sort((a, b) => b.minutes - a.minutes);
  const max = sorted[0]?.minutes || 1;
  return (
    <div className="space-y-2.5">
      {sorted.slice(0, 5).map((it) => (
        <div key={it.subject} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{it.subject}</span>
            <span className={SUBTLE}>{it.minutes} 分钟 · {Math.round((it.minutes / total) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${Math.max(4, (it.minutes / max) * 100)}%`, backgroundColor: subjectColor(it.subject) }} />
          </div>
        </div>
      ))}
    </div>
  );
}
