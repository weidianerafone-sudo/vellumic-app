import { ResetPasswordForm } from "@/components/account/ResetPasswordForm";

export const metadata = { title: "Choose a new password" };

/** Opened from the "reset your password" email (the link signs the user in first). */
export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
