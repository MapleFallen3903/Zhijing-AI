import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "知径 · 高中 AI 学习规划与辅导平台",
    template: "%s · 知径",
  },
  description:
    "为高中生提供 AI 全程学习计划生成、每日学习辅导、错题本与测验测评、学情追踪报告，让家长和老师也能科学陪伴。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
