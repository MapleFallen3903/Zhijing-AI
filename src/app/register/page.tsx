import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isRegistrationOpen } from "@/lib/platform";
import AuthForm from "@/components/AuthForm";

export const metadata: Metadata = { title: "注册" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "student" ? "/dashboard" : "/mentor");
  const sp = await searchParams;
  const initialRole = sp.role === "mentor" ? "mentor" : "student";
  return <AuthForm mode="register" initialRole={initialRole} registrationOpen={isRegistrationOpen()} />;
}
