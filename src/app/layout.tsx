import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "知径 · 高中 AI 学习规划与辅导平台",
    template: "%s · 知径",
  },
  description:
    "知径是一款面向高中生的 AI 学习规划与辅导 Android 应用：AI 全程学习计划、每日辅导、错题本与测验、学情报告，让家长和老师也能科学陪伴。",
};

export const viewport: Viewport = {
  themeColor: "#3291FF",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
