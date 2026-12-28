import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import AuthForm from "@/components/AuthForm";

export const metadata: Metadata = { title: "管理员登录" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user?.isAdmin) redirect("/admin");
  return <AuthForm />;
}
