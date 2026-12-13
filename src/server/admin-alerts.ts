import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";

export type AlertStatus = "PENDING" | "ACTIVE" | "COMPLETED";
export type AlertScope = "ONGOING" | "PAST";
export type AlertSeverity = "MEDIUM" | "FATAL";

export type AlertRow = {
  id: string;
  title: string;
  body: string;
  status: AlertStatus;
  severity: AlertSeverity;
  districtName: string | null;
  upazilaName: string | null;
  submittedByName: string;
  confirmedByName: string | null;
  endsAt: string | null;
  createdAt: string;
};

export type AlertListPage = { rows: AlertRow[]; total: number; pageSize: number };

export type AlertInput = {
  title: string;
  body: string;
  districtId: number;
  upazilaId: number | null;
  endsAt: string | null;
  severity: AlertSeverity;
};

const ALERT_PAGE_SIZE = 20;

// Every database function re-checks the caller's role: officer submission needs a verified active
// officer, and every other call needs an active Admin. A false or null result means nothing changed.
export async function listAlerts(
  adminId: string,
  filter: { scope: AlertScope; districtId: number | null; upazilaId: number | null; page: number },
): Promise<AlertListPage> {
  const offset = Math.max(0, filter.page) * ALERT_PAGE_SIZE;
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    {
      id: string;
      title: string;
      body: string;
      status: AlertStatus;
  severity: AlertSeverity;
      districtName: string | null;
      upazilaName: string | null;
      submittedByName: string;
      confirmedByName: string | null;
      endsAt: Date | null;
      createdAt: Date;
      total_count: bigint;
    }[]
  >`SELECT * FROM admin_list_alerts(
      ${filter.scope}::text,
      ${filter.districtId}::int,
      ${filter.upazilaId}::int,
      ${ALERT_PAGE_SIZE}::int,
      ${offset}::int
    )`);
  return {
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
    pageSize: ALERT_PAGE_SIZE,
    rows: rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      status: row.status,
      severity: row.severity,
      districtName: row.districtName,
      upazilaName: row.upazilaName,
      submittedByName: row.submittedByName,
      confirmedByName: row.confirmedByName,
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function pendingAlertCount(adminId: string): Promise<number> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ count: number }[]>`
    SELECT admin_alert_pending_count() AS count
  `);
  return Number(rows[0]?.count ?? 0);
}

export async function issueAlert(adminId: string, input: AlertInput): Promise<string | null> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ id: string | null }[]>`
    SELECT admin_issue_alert(
      ${input.title}::text, ${input.body}::text, ${input.districtId}::int, ${input.upazilaId}::int,
      ${input.endsAt}::timestamptz, ${input.severity}::text
    )::text AS id
  `);
  return rows[0]?.id ?? null;
}

export async function confirmAlert(adminId: string, alertId: string): Promise<boolean> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ ok: boolean }[]>`
    SELECT admin_confirm_alert(${alertId}::uuid) AS ok
  `);
  return rows[0]?.ok === true;
}

export async function completeAlert(adminId: string, alertId: string): Promise<boolean> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ ok: boolean }[]>`
    SELECT admin_complete_alert(${alertId}::uuid) AS ok
  `);
  return rows[0]?.ok === true;
}

export async function submitOfficerAlert(officerId: string, input: AlertInput): Promise<string | null> {
  const rows = await withAuthRlsContext({ userId: officerId }, (tx) => tx.$queryRaw<{ id: string | null }[]>`
    SELECT officer_submit_alert(
      ${input.title}::text, ${input.body}::text, ${input.districtId}::int, ${input.upazilaId}::int,
      ${input.endsAt}::timestamptz, ${input.severity}::text
    )::text AS id
  `);
  return rows[0]?.id ?? null;
}
