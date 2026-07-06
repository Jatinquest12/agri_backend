"use strict";
/**
 * SMS OTP / alerts — Twilio (free trial) or console fallback.
 * Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER to enable.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSms = sendSms;
exports.sendOtpSms = sendOtpSms;
const twilioEnabled = () => Boolean(process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim() &&
    process.env.TWILIO_FROM_NUMBER?.trim());
async function sendSms(to, body) {
    if (!twilioEnabled()) {
        // eslint-disable-next-line no-console
        console.log(`[sms:console] to=${to} body=${body}`);
        return { ok: true, messageId: `console-${Date.now()}` };
    }
    const sid = process.env.TWILIO_ACCOUNT_SID.trim();
    const token = process.env.TWILIO_AUTH_TOKEN.trim();
    const from = process.env.TWILIO_FROM_NUMBER.trim();
    const auth = Buffer.from(`${sid}:${token}`).toString("base64");
    const params = new URLSearchParams({
        To: to.startsWith("+") ? to : `+${to}`,
        From: from,
        Body: body,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });
    const data = (await res.json());
    if (!res.ok) {
        return { ok: false, error: data.message ?? `Twilio HTTP ${res.status}` };
    }
    return { ok: true, messageId: data.sid };
}
async function sendOtpSms(phone, code) {
    return sendSms(phone, `Your Agritrust OTP is ${code}. Valid for 5 minutes.`);
}
