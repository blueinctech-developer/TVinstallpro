import type { Metadata } from "next";
import { Logo } from "@/components/logo/Logo";
import styles from "../admin.module.css";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <main className={styles.login}>
      <div className={styles.loginCard}>
        <Logo />
        <div>
          <h1 className={styles.title}>
            Reset <span className="ghost">password</span>
          </h1>
          <p className={styles.sub}>
            Enter the email or username you sign in with. We&apos;ll email a link to the address on the account.
          </p>
        </div>
        <ForgotForm />
      </div>
    </main>
  );
}
