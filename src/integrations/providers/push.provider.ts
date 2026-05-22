/**
 * Push notifications — console stub (no paid FCM key required).
 * Set PUSH_WEBHOOK_URL to POST JSON to a free hook (e.g. ntfy.sh public topic).
 */

export type PushSendResult = { ok: boolean; messageId?: string; error?: string };

export async function sendPush(
  to: string,
  title: string,
  body: string,
): Promise<PushSendResult> {
  const webhook = process.env.PUSH_WEBHOOK_URL?.trim();
  if (webhook) {
    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: to, title, message: body }),
      });
      if (res.ok) {
        return { ok: true, messageId: `webhook-${Date.now()}` };
      }
      return { ok: false, error: `Webhook HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  // eslint-disable-next-line no-console
  console.log(`[push:console] to=${to} title=${title} body=${body}`);
  return { ok: true, messageId: `console-push-${Date.now()}` };
}
