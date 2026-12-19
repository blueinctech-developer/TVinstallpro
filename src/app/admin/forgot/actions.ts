"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { logActivity } from "@/lib/admin/auth";
import { createToken } from "@/lib/admin/tokens";
import { db } from "@/lib/db";
import { sendMail, smtpConfigured } from "@/lib/email";
import { passwordResetEmail } from "@/lib/email-templates";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSiteData } from "@/lib/site-data";

export type ForgotState = { sent?: boolean; error?: string };

/** How long an emailed reset link works. Short, because it is a key to the account. */
const RESET_MINUTES = 30;

/*
 * "Forgot password": always the same answer, whether or not the account exists, so nobody can
 * use this page to find out who has an account. The lookup and the email happen after the
 * response is sent, so the answer also takes the same time either way.
 */
export async function requestReset(_: ForgotState, form: FormData): Promise<ForgotState> {
  const login = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!login) return { error: "Enter your email or username." };
  const ip = clientIp(await headers());
  if (!(await allow(`reset-ip:${ip}`, 5, 900))) return { error: "Too many requests. Wait 15 minutes and try again." };
  after(async () => {
    try {
      await sendResetLink(login, ip);
    } catch (e) {
      console.error("[reset] could not send a reset link:", (e as Error).message);
    }
  });
  return { sent: true };
}

async function sendResetLink(login: string, ip: string) {
  // Per address typed and per account, so nobody can flood someone's inbox.
  if (!(await allow(`reset-login:${login}`, 3, 3600))) return;
  const [u] = await (await db()).query<{ id: number; email: string; name: string }>(
    `select id, email, name from admin_users
      where (email = $1 or lower(username) = $1) and not disabled
      order by (email = $1) desc limit 1`,
    [login],
  );
  if (!u) {
    await logActivity(null, "password reset asked for an unknown account", login, { ip });
    return;
  }
  if (!(await allow(`reset-user:${u.id}`, 3, 3600))) return;

  const link = await createToken(u.id, "reset", null, { minutes: RESET_MINUTES, emailed: true });
  const { business } = await getSiteData();
  const mail = passwordResetEmail({ link, name: u.name, minutes: RESET_MINUTES, siteUrl: business.url });
  // Local development without SMTP: print the link to the server console instead. Never in production.
  const devOnly = !smtpConfigured() && process.env.NODE_ENV !== "production";
  if (devOnly) console.info(`[reset] link for ${u.email}: ${link}`);
  // Only ever to the address on the account, never to what was typed.
  const sent = devOnly ? { ok: true } : await sendMail({ to: u.email, ...mail });
  await logActivity(u.id, sent.ok ? "password reset link emailed" : "password reset email failed to send", undefined, { ip });
}
