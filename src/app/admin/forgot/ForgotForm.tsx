"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Icon } from "@/components/Icon";
import { requestReset, type ForgotState } from "./actions";
import styles from "../admin.module.css";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(requestReset, {});
  if (state.sent) {
    return (
      <div className={styles.loginForm}>
        <p className={styles.msg} data-kind="ok" role="status">
          <Icon name="check" size={16} /> Check your inbox.
        </p>
        <p className={styles.sub} style={{ marginTop: 0 }}>
          If that matches an active account, we&apos;ve emailed a link to choose a new password. It works once and expires in 30
          minutes. Check your spam folder if it hasn&apos;t arrived in a few minutes.
        </p>
        <Link href="/admin/login" className="btn btn--ghost">
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className={styles.loginForm} noValidate>
      <label className={styles.control}>
        Email or username
        <input
          className={styles.input}
          name="email"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "forgot-error" : undefined}
        />
      </label>
      {state.error && (
        <p id="forgot-error" className={styles.msg} data-kind="error" role="alert">
          <Icon name="alert" size={16} /> {state.error}
        </p>
      )}
      <button type="submit" className="btn" disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <Link href="/admin/login" className="btn btn--ghost">
        Back to sign in
      </Link>
    </form>
  );
}
