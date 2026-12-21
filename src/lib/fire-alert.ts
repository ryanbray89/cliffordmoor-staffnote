import "server-only";

import { fireAlertMessage, type FireCheck } from "@/lib/fire-check";

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function alertNumbers(): string[] {
  return env("FIRE_ALERT_TO")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function twilioConfigured(): boolean {
  return Boolean(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && env("TWILIO_FROM_NUMBER") && alertNumbers().length > 0);
}

export async function sendFireAlertSms(check: FireCheck): Promise<boolean> {
  if (!twilioConfigured()) return false;

  const sid = env("TWILIO_ACCOUNT_SID");
  const token = env("TWILIO_AUTH_TOKEN");
  const from = env("TWILIO_FROM_NUMBER");
  const body = fireAlertMessage(check);
  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;

  let sent = 0;
  for (const to of alertNumbers()) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: to, From: from, Body: body }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        console.error("Fire check SMS failed", response.status, detail.slice(0, 300));
        continue;
      }
      sent += 1;
    } catch (error) {
      console.error("Fire check SMS failed", error);
    }
  }
  return sent > 0;
}

export async function postFireCheckWebhook(check: FireCheck): Promise<boolean> {
  const url = env("FIRE_CHECK_WEBHOOK_URL");
  if (!url) return false;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = env("FIRE_CHECK_WEBHOOK_SECRET");
  if (secret) headers["X-Webhook-Secret"] = secret;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: check.id,
        check_date: check.checkDate,
        checked_by: check.checkedBy,
        kennels_cattery_detectors: check.kennelsCatteryDetectors,
        grooming_detectors: check.groomingDetectors,
        fire_exits_clear: check.fireExitsClear,
        extinguishers_ok: check.extinguishersOk,
        heat_lamp_guards_intact: check.heatLampGuardsIntact,
        issues_and_actions: check.issuesAndActions,
        follow_up_status: check.followUpStatus,
        sheet_synced_at: check.sheetSyncedAt,
        alert_sent_at: check.alertSentAt,
        created_at: check.createdAt,
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Fire check webhook failed", response.status, detail.slice(0, 300));
      return false;
    }
    return true;
  } catch (error) {
    console.error("Fire check webhook failed", error);
    return false;
  }
}
