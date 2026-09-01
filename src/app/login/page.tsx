import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  // Already signed in — no reason to show the form again.
  if (await getSessionUser()) redirect("/");

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-xs">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            ALI SAPNA
          </h1>
          <p className="text-[11px] uppercase tracking-widest text-accent">
            Fabrics
          </p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-xs text-ink-faint">
          Ledger &amp; billing system
        </p>
      </div>
    </div>
  );
}
