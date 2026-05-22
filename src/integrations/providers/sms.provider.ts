/**
 * SMS OTP / alerts — Twilio (free trial) or console fallback.
 * Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER to enable.
 */

export type SmsSendResult = { ok: boolean; messageId?: string; error?: string };

const twilioEnabled = (): boolean =>
  Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim(),
  );

export async function sendSms(to: string, body: string): Promise<SmsSendResult> {
  if (!twilioEnabled()) {
    // eslint-disable-next-line no-console
    console.log(`[sms:console] to=${to} body=${body}`);
    return { ok: true, messageId: `console-${Date.now()}` };
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  const from = process.env.TWILIO_FROM_NUMBER!.trim();
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const params = new URLSearchParams({
    To: to.startsWith("+") ? to : `+${to}`,
    From: from,
    Body: body,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    },
  );

  const data = (await res.json()) as { sid?: string; message?: string };
  if (!res.ok) {
    return { ok: false, error: data.message ?? `Twilio HTTP ${res.status}` };
  }
  return { ok: true, messageId: data.sid };
}

export async function sendOtpSms(phone: string, code: string): Promise<SmsSendResult> {
  return sendSms(phone, `Your Agritrust OTP is ${code}. Valid for 5 minutes.`);
}
