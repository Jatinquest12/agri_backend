"use strict";
/**
 * Email — Resend (free tier) or SMTP via nodemailer, else console.
 * Resend: RESEND_API_KEY, EMAIL_FROM
 * SMTP: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendEmail = sendEmail;
async function sendViaResend(to, subject, html) {
    const key = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim() ?? "onboarding@resend.dev";
    if (!key)
        return { ok: false, error: "RESEND_API_KEY not set" };
    const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
    });
    const data = (await res.json());
    if (!res.ok) {
        return { ok: false, error: data.message ?? `Resend HTTP ${res.status}` };
    }
    return { ok: true, messageId: data.id };
}
async function sendViaSmtp(to, subject, html) {
    const host = process.env.SMTP_HOST?.trim();
    if (!host)
        return { ok: false, error: "SMTP_HOST not set" };
    try {
        const nodemailer = await import("nodemailer");
        const transporter = nodemailer.createTransport({
            host,
            port: Number(process.env.SMTP_PORT ?? 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: process.env.SMTP_USER
                ? {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS ?? "",
                }
                : undefined,
        });
        const info = await transporter.sendMail({
            from: process.env.EMAIL_FROM ?? process.env.SMTP_USER,
            to,
            subject,
            html,
        });
        return { ok: true, messageId: String(info.messageId) };
    }
    catch (e) {
        return { ok: false, error: e.message };
    }
}
async function sendEmail(to, subject, body) {
    const html = `<p>${body.replace(/</g, "&lt;")}</p>`;
    if (process.env.RESEND_API_KEY?.trim()) {
        const r = await sendViaResend(to, subject, html);
        if (r.ok)
            return r;
        // eslint-disable-next-line no-console
        console.warn("[email] Resend failed, trying SMTP/console:", r.error);
    }
    if (process.env.SMTP_HOST?.trim()) {
        const r = await sendViaSmtp(to, subject, html);
        if (r.ok)
            return r;
        // eslint-disable-next-line no-console
        console.warn("[email] SMTP failed:", r.error);
    }
    // eslint-disable-next-line no-console
    console.log(`[email:console] to=${to} subject=${subject} body=${body}`);
    return { ok: true, messageId: `console-email-${Date.now()}` };
}
