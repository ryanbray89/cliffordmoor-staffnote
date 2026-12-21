import { postFireCheckWebhook, sendFireAlertSms } from "@/lib/fire-alert";
import {
  fireCheckNeedsFollowUp,
  validateFireCheck,
  type FireCheckItemKey,
} from "@/lib/fire-check";
import { getCurrentStaff } from "@/lib/session";
import { getStore } from "@/lib/store";
import { londonToday } from "@/lib/time";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  if (!staff) {
    return Response.json({ error: "Tap your name first, then you can log the fire check." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Could not read that fire check." }, { status: 400 });
  }

  const validated = validateFireCheck(
    {
      checkDate: asString(body.checkDate),
      kennelsCatteryDetectors: asString(body.kennelsCatteryDetectors),
      groomingDetectors: asString(body.groomingDetectors),
      fireExitsClear: asString(body.fireExitsClear),
      extinguishersOk: asString(body.extinguishersOk),
      heatLampGuardsIntact: asString(body.heatLampGuardsIntact),
      issuesAndActions: asString(body.issuesAndActions),
    } satisfies { checkDate: string; issuesAndActions: string } & Record<FireCheckItemKey, string>,
    { today: londonToday() },
  );
  if (!validated.ok) {
    return Response.json({ error: validated.error }, { status: 400 });
  }

  const store = getStore();
  let check;
  try {
    check = await store.createFireCheck({
      ...validated.value,
      checkedBy: staff.name,
    });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("fire check") || message.includes("Supabase") || message.includes("tables")) {
      return Response.json({ error: message }, { status: 503 });
    }
    return Response.json({ error: "Could not save that just now. Try again." }, { status: 500 });
  }

  if (fireCheckNeedsFollowUp(check, check.issuesAndActions)) {
    try {
      const sent = await sendFireAlertSms(check);
      if (sent) check = await store.markFireCheckAlertSent(check.id);
    } catch (error) {
      console.error("Fire check SMS failed", error);
    }
  }

  try {
    const synced = await postFireCheckWebhook(check);
    if (synced) check = await store.markFireCheckSheetSynced(check.id);
  } catch (error) {
    console.error("Fire check webhook failed", error);
  }

  return Response.json({ ok: true, check });
}
