import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center">
      <h1 className="text-3xl font-semibold tracking-tight">
        <span className="text-accent">●</span> Butaca
      </h1>
      <p className="mt-2 text-muted">What we&apos;ve watched, what&apos;s next, and where it&apos;s on.</p>
      <LoginForm />
    </div>
  );
}
