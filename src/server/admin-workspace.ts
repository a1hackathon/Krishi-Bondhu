import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";

export type AdminHomeMetrics = {
  farmerCount: number;
  verifiedOfficerCount: number;
  pendingOfficerCount: number;
  openReportCount: number;
};

export type AdminActivityItem = {
  kind: "ACCOUNT_CREATED" | "REPORT_OPENED";
  subjectName: string;
  occurredAt: string;
};

export type AccountListRole = "FARMER" | "OFFICER";

export type AccountListRow = {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: AccountListRole;
  status: string;
  verified: boolean;
  banned: boolean;
  warningCount: number;
  upazilaName: string | null;
  districtName: string | null;
  createdAt: string;
};

export type AccountListPage = { rows: AccountListRow[]; total: number; pageSize: number };

const ACCOUNT_PAGE_SIZE = 20;

// Each database function re-checks that the caller is an active Admin, so these wrappers only
// forward the caller's session identity and shape the results.
export async function loadAdminHomeMetrics(adminId: string): Promise<AdminHomeMetrics> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    { farmerCount: bigint; verifiedOfficerCount: bigint; pendingOfficerCount: bigint; openReportCount: bigint }[]
  >`SELECT * FROM admin_home_metrics()`);
  const row = rows[0];
  return {
    farmerCount: Number(row?.farmerCount ?? 0),
    verifiedOfficerCount: Number(row?.verifiedOfficerCount ?? 0),
    pendingOfficerCount: Number(row?.pendingOfficerCount ?? 0),
    openReportCount: Number(row?.openReportCount ?? 0),
  };
}

export async function loadAdminRecentActivity(adminId: string, limit = 10): Promise<AdminActivityItem[]> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    { kind: AdminActivityItem["kind"]; subjectName: string; occurredAt: Date }[]
  >`SELECT * FROM admin_recent_activity(${limit}::int)`);
  return rows.map((row) => ({
    kind: row.kind,
    subjectName: row.subjectName,
    occurredAt: row.occurredAt.toISOString(),
  }));
}

export async function listAccounts(
  adminId: string,
  filter: { role: AccountListRole; districtId: number | null; upazilaId: number | null; page: number; phone?: string | null },
): Promise<AccountListPage> {
  const offset = Math.max(0, filter.page) * ACCOUNT_PAGE_SIZE;
  type Row = {
      id: string;
      fullName: string;
      phoneNumber: string;
      role: AccountListRole;
      status: string;
      verified: boolean;
      banned: boolean;
      warningCount: bigint;
      upazilaName: string | null;
      districtName: string | null;
      createdAt: Date;
      total_count: bigint;
    };
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => (filter.phone
    // Phone search covers Farmers and Krishi Doctors, any district (at most 50).
    ? tx.$queryRaw<Row[]>`SELECT * FROM admin_search_users(${filter.phone}::text)`
    : tx.$queryRaw<Row[]>`SELECT * FROM admin_list_users(
      ${filter.role}::text,
      ${filter.districtId}::int,
      ${filter.upazilaId}::int,
      ${ACCOUNT_PAGE_SIZE}::int,
      ${offset}::int
    )`));
  return {
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
    pageSize: ACCOUNT_PAGE_SIZE,
    rows: rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      phoneNumber: row.phoneNumber,
      role: row.role,
      status: row.status,
      verified: row.verified,
      banned: row.banned,
      warningCount: Number(row.warningCount),
      upazilaName: row.upazilaName,
      districtName: row.districtName,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

// Each database function re-checks the caller is an active Admin and refuses Admin targets.
// A false result means nothing changed (wrong target, blank note, or already in that state).
export async function warnAccount(adminId: string, targetId: string, note: string): Promise<boolean> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ ok: boolean }[]>`
    SELECT admin_warn_account(${targetId}::uuid, ${note}::text) AS ok
  `);
  return rows[0]?.ok === true;
}

export async function setAccountBanned(
  adminId: string,
  targetId: string,
  banned: boolean,
  note: string,
): Promise<boolean> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ ok: boolean }[]>`
    SELECT admin_set_account_banned(${targetId}::uuid, ${banned}::boolean, ${note}::text) AS ok
  `);
  return rows[0]?.ok === true;
}
