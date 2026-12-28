"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export default function Markdown({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div
      className={`md-body prose prose-slate max-w-none prose-sm prose-headings:font-semibold prose-headings:text-slate-900 prose-p:leading-relaxed prose-li:my-0.5 prose-strong:text-slate-900 prose-code:rounded prose-code:bg-slate-100 prose-code:px-1 prose-code:py-0.5 prose-code:text-[0.85em] prose-code:font-normal prose-code:text-indigo-600 prose-code:before:content-none prose-code:after:content-none prose-pre:bg-slate-900 prose-table:text-sm ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
