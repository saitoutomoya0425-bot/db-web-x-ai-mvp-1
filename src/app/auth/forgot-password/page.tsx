import type { Metadata } from "next";
import { PasswordRecoveryRequest } from "@/components/admin/password-recovery-request";

export const metadata: Metadata = {
  title: "パスワードをお忘れの方",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ForgotPasswordPage() {
  return <PasswordRecoveryRequest />;
}
