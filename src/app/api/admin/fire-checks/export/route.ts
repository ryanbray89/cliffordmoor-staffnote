import { toFireCheckCsv } from "@/lib/fire-check";
import { isAdmin } from "@/lib/session";
import { getStore } from "@/lib/store";
import { londonToday } from "@/lib/time";

export async function GET() {
  if (!(await isAdmin())) {
    return new Response("The office is locked.", { status: 401 });
  }
  const checks = await getStore().listFireChecks();
  const csv = toFireCheckCsv(checks);
  const filename = `cliffordmoor-fire-check-log-${londonToday()}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
