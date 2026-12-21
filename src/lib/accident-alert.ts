import "server-only";

import { accidentAlertMessage, type Accident } from "@/lib/accidents";

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function alertNumbers(): string[] {
  const raw = env("ACCIDENT_ALERT_TO") || env("FIRE_ALERT_TO");
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function accidentTwilioConfigured(): boolean {
  return Boolean(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && env("TWILIO_FROM_NUMBER") && alertNumbers().length > 0);
}

export async function sendAccidentAlertSms(record: Accident): Promise<boolean> {
  if (!accidentTwilioConfigured()) return false;

  const sid = env("TWILIO_ACCOUNT_SID");
  const token = env("TWILIO_AUTH_TOKEN");
  const from = env("TWILIO_FROM_NUMBER");
  const body = accidentAlertMessage(record);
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
        console.error("Accident SMS failed", response.status, detail.slice(0, 300));
        continue;
      }
      sent += 1;
    } catch (error) {
      console.error("Accident SMS failed", error);
    }
  }
  return sent > 0;
}
