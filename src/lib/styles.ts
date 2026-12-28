export const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400";

export const labelCls = "mb-1.5 block text-sm font-medium text-slate-700";

const btnBase = "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50";
const solid = "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200 hover:from-indigo-500 hover:to-violet-500";
const outline = "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50";

export const btnPrimary = `${btnBase} ${solid} px-4 py-2.5 text-sm`;
export const btnPrimarySm = `${btnBase} ${solid} px-3 py-2 text-xs`;
export const btnPrimaryLg = `${btnBase} ${solid} px-6 py-3.5 text-base`;
export const btnPrimaryBlock = `${btnBase} ${solid} w-full py-3 text-base`;
export const btnPrimaryIcon = `${btnBase} ${solid} h-10 w-10 shrink-0 p-0`;

export const btnSecondary = `${btnBase} ${outline} px-4 py-2.5 text-sm`;
export const btnSecondarySm = `${btnBase} ${outline} px-3 py-2 text-xs`;
export const btnSecondaryLg = `${btnBase} ${outline} px-6 py-3.5 text-base`;

export const btnSoft = `${btnBase} border border-indigo-200 bg-white px-4 py-2.5 text-sm text-indigo-700 hover:bg-indigo-50`;

export const btnGhost =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50";

export const btnDanger =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50";

export const cardCls = "rounded-2xl border border-slate-200/70 bg-white shadow-sm shadow-slate-200/40";

export const chipCls =
  "inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 cursor-pointer select-none";

export const chipActiveCls =
  "inline-flex items-center gap-1 rounded-full border border-indigo-500 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 transition cursor-pointer select-none";

export const chipWeakCls =
  "inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 select-none";

export const sectionTitleCls = "text-base font-semibold text-slate-900";
