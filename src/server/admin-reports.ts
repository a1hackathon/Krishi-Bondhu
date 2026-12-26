import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";

export type ReportRow = {
  postId: string;
  authorName: string;
  reportCount: number;
  firstReportedAt: string;
  districtName: string | null;
  upazilaName: string | null;
};

export type ReportListPage = { rows: ReportRow[]; total: number; pageSize: number };

export type ReportPreview = {
  postId: string;
  body: string;
  authorName: string;
  hasImage: boolean;
  createdAt: string;
  reportCount: number;
};

export type ReportComment = { id: string; authorName: string; body: string; createdAt: string };

export type ReportFilter = { districtId: number | null; upazilaId: number | null; page: number };

const REPORT_PAGE_SIZE = 20;

// Every database function re-checks the caller is an active Admin. A null, zero, or empty result means
// nothing changed or the caller had no access; the server action decides the message.
export async function listReports(adminId: string, filter: ReportFilter): Promise<ReportListPage> {
  const offset = Math.max(0, filter.page) * REPORT_PAGE_SIZE;
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    {
      postId: string;
      authorName: string;
      reportCount: bigint;
      firstReportedAt: Date;
      districtName: string | null;
      upazilaName: string | null;
      total_count: bigint;
    }[]
  >`SELECT * FROM admin_list_reports(
      ${filter.districtId}::int,
      ${filter.upazilaId}::int,
      ${REPORT_PAGE_SIZE}::int,
      ${offset}::int
    )`);
  return {
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
    pageSize: REPORT_PAGE_SIZE,
    rows: rows.map((row) => ({
      postId: row.postId,
      authorName: row.authorName,
      reportCount: Number(row.reportCount),
      firstReportedAt: row.firstReportedAt.toISOString(),
      districtName: row.districtName,
      upazilaName: row.upazilaName,
    })),
  };
}

export async function loadReportPreview(adminId: string, postId: string): Promise<ReportPreview | null> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    {
      postId: string;
      body: string;
      authorName: string;
      hasImage: boolean;
      createdAt: Date;
      reportCount: bigint;
    }[]
  >`SELECT * FROM admin_report_preview(${postId}::uuid)`);
  const row = rows[0];
  if (!row) return null;
  return {
    postId: row.postId,
    body: row.body,
    authorName: row.authorName,
    hasImage: row.hasImage,
    createdAt: row.createdAt.toISOString(),
    reportCount: Number(row.reportCount),
  };
}

export async function loadReportComments(adminId: string, postId: string): Promise<ReportComment[]> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<
    { id: string; authorName: string; body: string; createdAt: Date }[]
  >`SELECT * FROM admin_report_comments(${postId}::uuid)`);
  return rows.map((row) => ({
    id: row.id,
    authorName: row.authorName,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function resolveReport(adminId: string, postId: string): Promise<number> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ count: number }[]>`
    SELECT admin_resolve_report(${postId}::uuid) AS count
  `);
  return Number(rows[0]?.count ?? 0);
}

/** Deletes a reported post with its likes, comments and reports; the moderation log keeps a DELETE row. */
export async function deleteReportedPost(adminId: string, postId: string): Promise<boolean> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ ok: boolean }[]>`
    SELECT admin_delete_post(${postId}::uuid) AS ok
  `);
  return rows[0]?.ok === true;
}

export async function openReportCount(adminId: string): Promise<number> {
  const rows = await withAuthRlsContext({ userId: adminId }, (tx) => tx.$queryRaw<{ count: number }[]>`
    SELECT admin_open_report_count() AS count
  `);
  return Number(rows[0]?.count ?? 0);
}
