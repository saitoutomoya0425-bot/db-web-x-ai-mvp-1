import type { Metadata } from "next";
import { PasswordResetForm } from "@/components/admin/password-reset-form";

export const metadata: Metadata = {
  title: "パスワードの再設定",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return <PasswordResetForm />;
}
