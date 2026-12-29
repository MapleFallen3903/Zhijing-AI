"use client";

import { useState } from "react";
import { Mail } from "lucide-react";

// 邮箱拆成多段并仅在点击后于浏览器端拼接，避免完整地址出现在页面源码中被爬虫抓取
const USER = ["peterpotter", "3903"];
const DOMAIN = ["qq", "com"];

export default function EmailReveal({ label = "联系管理员" }: { label?: string }) {
  const [email, setEmail] = useState("");
  if (email) {
    return (
      <a href={`mailto:${email}`} className="inline-flex items-center gap-1 font-medium text-indigo-600 transition hover:text-indigo-700">
        <Mail size={13} />
        {email}
      </a>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEmail(`${USER.join("")}@${DOMAIN.join(".")}`)}
      className="inline-flex cursor-pointer items-center gap-1 transition hover:text-indigo-600"
    >
      <Mail size={13} />
      {label}（点击显示邮箱）
    </button>
  );
}
