import { sendAccidentAlertSms } from "@/lib/accident-alert";
import { validateAccident } from "@/lib/accidents";
import { getCurrentStaff } from "@/lib/session";
import { getStore } from "@/lib/store";
import { londonToday } from "@/lib/time";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function locked(): Response {
  return Response.json({ error: "Accident records are kept in the office." }, { status: 405 });
}

export async function GET() {
  return locked();
}

export async function HEAD() {
  return new Response(null, { status: 405 });
}

export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  if (!staff) {
    return Response.json({ error: "Tap your name first, then you can log the incident." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Could not read that incident." }, { status: 400 });
  }

  const validated = validateAccident(
    {
      incidentDate: asString(body.incidentDate),
      incidentTime: asString(body.incidentTime),
      incidentType: asString(body.incidentType),
      injuredPerson: asString(body.injuredPerson),
      personRole: asString(body.personRole),
      location: asString(body.location),
      description: asString(body.description),
      injuryDetails: asString(body.injuryDetails),
      firstAid: asString(body.firstAid),
      hospitalGp: asString(body.hospitalGp),
      correctiveAction: asString(body.correctiveAction),
    },
    { today: londonToday() },
  );
  if (!validated.ok) {
    return Response.json({ error: validated.error }, { status: 400 });
  }

  const store = getStore();
  let record;
  try {
    record = await store.createAccident({
      ...validated.value,
      loggedBy: staff.name,
    });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("accident") || message.includes("Supabase") || message.includes("tables")) {
      return Response.json({ error: message }, { status: 503 });
    }
    return Response.json({ error: "Could not save that just now. Try again." }, { status: 500 });
  }

  try {
    const sent = await sendAccidentAlertSms(record);
    if (sent) record = await store.markAccidentAlertSent(record.id);
  } catch (error) {
    console.error("Accident SMS failed", error);
  }

  return Response.json({ ok: true, refNumber: record.refNumber });
}
