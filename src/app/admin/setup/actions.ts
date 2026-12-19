"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { logActivity, startSession } from "@/lib/admin/auth";
import { hashPassword, minPasswordLength } from "@/lib/admin/password";
import { consumeToken, findToken, revokeTokens } from "@/lib/admin/tokens";
import { db } from "@/lib/db";
import { sendMail, smtpConfigured } from "@/lib/email";
import { passwordChangedEmail } from "@/lib/email-templates";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSiteData } from "@/lib/site-data";

export type SetupState = { error?: string };

export async function setPassword(_: SetupState, form: FormData): Promise<SetupState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  const ip = clientIp(await headers());
  if (!(await allow(`setup-ip:${ip}`, 20, 900))) return { error: "Too many attempts. Wait 15 minutes." };
  if (password.length < minPasswordLength) return { error: `Use at least ${minPasswordLength} characters.` };
  if (password.length > 500) return { error: "That password is too long." };
  if (password !== again) return { error: "The two passwords don't match." };
  const t = await findToken(token);
  if (!t || !(await consumeToken(token))) return { error: "This link has expired or was already used. Ask for a new one." };
  const conn = await db();
  // The link came by email (or was passed on by someone), so emailed 2FA codes stop working until
  // the person passes 2FA with their app or a recovery code. Otherwise the mailbox alone gets in.
  await conn.query("update admin_users set password_hash = $2, email_mfa_blocked_at = now() where id = $1", [
    t.user_id,
    await hashPassword(password),
  ]);
  // A new password ends every session for that person, everywhere, and any other open link.
  await conn.query("delete from admin_sessions where user_id = $1", [t.user_id]);
  await revokeTokens(t.user_id);
  await logActivity(t.user_id, t.purpose === "setup" ? "password set (setup link)" : "password reset (link)", undefined, { ip });
  if (t.purpose === "reset") after(() => notifyPasswordChanged(t.email, t.name));
  // This session still has to pass 2FA: requireUser() sends it to the code screen first.
  await startSession(t.user_id);
  redirect("/admin");
}

/** Tells the account's owner, so a change they didn't make doesn't go unnoticed. */
async function notifyPasswordChanged(email: string, name: string) {
  try {
    if (!smtpConfigured() && process.env.NODE_ENV !== "production") return;
    const { business } = await getSiteData();
    const when = new Date().toLocaleString("en-CA", { timeZone: "America/Toronto", dateStyle: "long", timeStyle: "short" });
    await sendMail({ to: email, ...passwordChangedEmail({ name, when: `${when} (Ottawa time)`, siteUrl: business.url }) });
  } catch (e) {
    console.error("[reset] could not send the password-changed notice:", (e as Error).message);
  }
}
