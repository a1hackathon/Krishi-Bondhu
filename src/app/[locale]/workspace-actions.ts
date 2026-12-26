"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isSameOriginAction } from "@/server/auth/csrf";
import { getLocationData } from "@/server/location/queries";
import { getCurrentUser, signOut } from "@/server/auth/service";
import { deleteOwnFarmerAccount, setOwnAvatar, updateAccountLocation, updateAccountName } from "@/server/profile";
import { detectMediaMime } from "@/server/community/community";
import { redirect } from "next/navigation";
import { getOfficerDocument, listPendingOfficers, verifyOfficer, type PendingOfficer } from "@/server/officer-verification";
import {
  listReports,
  loadReportComments,
  loadReportPreview,
  openReportCount,
  deleteReportedPost, resolveReport,
  type ReportComment,
  type ReportListPage,
  type ReportPreview,
} from "@/server/admin-reports";
import {
  listAccounts,
  loadAdminHomeMetrics,
  loadAdminRecentActivity,
  setAccountBanned,
  warnAccount,
  type AccountListPage,
} from "@/server/admin-workspace";
import {
  completeAlert,
  confirmAlert,
  issueAlert,
  listAlerts,
  pendingAlertCount,
  submitOfficerAlert,
  type AlertInput,
  type AlertListPage,
} from "@/server/admin-alerts";
import { logger } from "@/server/logger";

export type ProfileActionState = { ok: boolean; message: string };

const messages = {
  en: {
    origin: "This request could not be verified. Refresh and try again.",
    session: "Your session has ended. Sign in again.",
    nameInvalid: "Enter a first and last name using 3 to 15 characters each.",
    nameSaved: "Name updated.", locationSaved: "Location updated.",
    profileFailed: "Profile could not be updated.",
    locationInvalid: "Choose a valid location before saving.",
    locationIncomplete: "Choose each location level in order. An area is required when one is available.",
    unavailable: "The service is temporarily unavailable. Please try again shortly.",
    officerApproved: "Officer verified. They can now sign in.",
    officerNotFound: "This officer is no longer waiting for verification.",
    adminOnly: "Only Admin accounts can review officer verification.",
    moderationNoteInvalid: "Enter a note of 1 to 300 characters.",
    moderationTargetInvalid: "This account cannot be changed here.",
    warned: "Warning recorded.", banned: "Account banned. Its sessions have ended.", restored: "Account restored.",
    moderationNoChange: "No change was made. The account may already be in this state.",
    alertInvalid: "Check the title, message, area, and end time, then try again.",
    alertSubmitted: "Alert sent for admin confirmation.", alertIssued: "Alert issued.",
    alertConfirmed: "Alert confirmed.", alertCompleted: "Alert marked done.",
    alertNoChange: "No change was made. The alert may have already been confirmed, completed, or has ended.",
    reportResolved: "Report marked done.", reportPostDeleted: "The post has been deleted.", reportNoChange: "No change was made. This post has no open reports.",
  },
  bn: {
    origin: "অনুরোধটি যাচাই করা যায়নি। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।",
    session: "আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।",
    nameInvalid: "প্রথম ও শেষ নাম ৩ থেকে ১৫ অক্ষরের মধ্যে লিখুন।",
    nameSaved: "নাম আপডেট হয়েছে।", locationSaved: "ঠিকানা আপডেট হয়েছে।",
    profileFailed: "প্রোফাইল আপডেট করা যায়নি।",
    locationInvalid: "সংরক্ষণের আগে একটি সঠিক ঠিকানা বেছে নিন।",
    locationIncomplete: "ধাপে ধাপে ঠিকানা বেছে নিন। এলাকা থাকলে সেটিও নির্বাচন করতে হবে।",
    unavailable: "সেবাটি সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    officerApproved: "কর্মকর্তা যাচাই করা হয়েছে। এখন তিনি সাইন ইন করতে পারবেন।",
    officerNotFound: "এই কর্মকর্তা আর যাচাইয়ের অপেক্ষায় নেই।",
    adminOnly: "শুধুমাত্র অ্যাডমিন অ্যাকাউন্ট কর্মকর্তা যাচাই দেখতে পারবে।",
    moderationNoteInvalid: "১ থেকে ৩০০ অক্ষরের একটি নোট লিখুন।",
    moderationTargetInvalid: "এই অ্যাকাউন্টটি এখানে পরিবর্তন করা যাবে না।",
    warned: "সতর্কবার্তা রেকর্ড করা হয়েছে।", banned: "অ্যাকাউন্ট নিষিদ্ধ করা হয়েছে। এর সেশনগুলো শেষ হয়েছে।", restored: "অ্যাকাউন্ট পুনরুদ্ধার করা হয়েছে।",
    moderationNoChange: "কোনো পরিবর্তন হয়নি। অ্যাকাউন্টটি হয়তো ইতিমধ্যে এই অবস্থায় আছে।",
    alertInvalid: "শিরোনাম, বার্তা, এলাকা ও শেষ সময় পরীক্ষা করে আবার চেষ্টা করুন।",
    alertSubmitted: "সতর্কতা অ্যাডমিন নিশ্চিতকরণের জন্য পাঠানো হয়েছে।", alertIssued: "সতর্কতা জারি করা হয়েছে।",
    alertConfirmed: "সতর্কতা নিশ্চিত করা হয়েছে।", alertCompleted: "সতর্কতা সম্পন্ন হিসেবে চিহ্নিত হয়েছে।",
    alertNoChange: "কোনো পরিবর্তন হয়নি। সতর্কতাটি হয়তো ইতিমধ্যে নিশ্চিত, সম্পন্ন বা শেষ হয়ে গেছে।",
    reportResolved: "প্রতিবেদনটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।", reportPostDeleted: "পোস্টটি মুছে ফেলা হয়েছে।", reportNoChange: "কোনো পরিবর্তন হয়নি। এই পোস্টে খোলা কোনো প্রতিবেদন নেই।",
  },
} as const;

function copyFor(locale: string) {
  return locale === "bn" ? messages.bn : messages.en;
}

const nameSchema = z.object({
  firstName: z.string().trim().min(3).max(15),
  lastName: z.string().trim().min(3).max(15),
});

const locationSchema = z.object({
  divisionId: z.number().int().positive(),
  districtId: z.number().int().positive(),
  upazilaId: z.number().int().positive(),
  areaId: z.number().int().positive().nullable(),
});

async function canMutate(): Promise<boolean> {
  return isSameOriginAction(await headers());
}

export async function loadLocationOptionsAction() {
  return getLocationData();
}

export async function updateProfileNameAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const t = copyFor(String(formData.get("locale") ?? "en"));
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = nameSchema.safeParse({ firstName: formData.get("firstName"), lastName: formData.get("lastName") });
  if (!parsed.success) return { ok: false, message: t.nameInvalid };

  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    const updated = await updateAccountName(user.id, parsed.data.firstName, parsed.data.lastName);
    return updated ? { ok: true, message: t.nameSaved } : { ok: false, message: t.profileFailed };
  } catch (error) {
    logger.error("Profile name update failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

export async function loadPendingOfficersAction(): Promise<PendingOfficer[]> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return [];
  return listPendingOfficers(user.id);
}

export type OfficerDocumentPayload = { fileName: string; mimeType: string; base64: string } | null;

// Returns an Officer's signup document to an active Admin only. Returns null when not allowed or absent.
export async function loadOfficerDocumentAction(officerId: unknown): Promise<OfficerDocumentPayload> {
  if (!isSameOriginAction(await headers())) return null;
  const parsed = officerIdSchema.safeParse(officerId);
  if (!parsed.success) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  const document = await getOfficerDocument(user.id, parsed.data);
  if (!document) return null;
  return {
    fileName: document.fileName,
    mimeType: document.mimeType,
    base64: Buffer.from(document.data).toString("base64"),
  };
}

export async function loadAdminHomeAction() {
  if (!isSameOriginAction(await headers())) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  const [metrics, activity] = await Promise.all([
    loadAdminHomeMetrics(user.id),
    loadAdminRecentActivity(user.id),
  ]);
  return { metrics, activity };
}

const accountFilterSchema = z.object({
  role: z.enum(["FARMER", "OFFICER"]),
  districtId: z.number().int().positive().nullable(),
  upazilaId: z.number().int().positive().nullable(),
  page: z.number().int().min(0).max(10000),
  phone: z.string().trim().regex(/^\+?[0-9 -]{3,16}$/).nullable().optional(),
});

export async function loadAccountListAction(input: unknown): Promise<AccountListPage | null> {
  if (!isSameOriginAction(await headers())) return null;
  const parsed = accountFilterSchema.safeParse(input);
  if (!parsed.success) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return listAccounts(user.id, parsed.data);
}

const officerIdSchema = z.string().uuid();

export async function approveOfficerAction(
  officerId: unknown,
  locale: string,
): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = officerIdSchema.safeParse(officerId);
  if (!parsed.success) return { ok: false, message: t.officerNotFound };

  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    if (user.role !== "ADMIN") return { ok: false, message: t.adminOnly };
    const approved = await verifyOfficer(user.id, parsed.data);
    return approved
      ? { ok: true, message: t.officerApproved }
      : { ok: false, message: t.officerNotFound };
  } catch (error) {
    logger.error("Officer verification failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

const moderationSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(["WARN", "BAN", "UNBAN"]),
  note: z.string().trim().min(1).max(300),
});

export async function moderateAccountAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = moderationSchema.safeParse(input);
  if (!parsed.success) {
    const noteProblem = parsed.error.issues.some((issue) => issue.path[0] === "note");
    return { ok: false, message: noteProblem ? t.moderationNoteInvalid : t.moderationTargetInvalid };
  }

  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    if (user.role !== "ADMIN") return { ok: false, message: t.adminOnly };
    const { userId, action, note } = parsed.data;
    const changed = action === "WARN"
      ? await warnAccount(user.id, userId, note)
      : await setAccountBanned(user.id, userId, action === "BAN", note);
    if (!changed) return { ok: false, message: t.moderationNoChange };
    const success = action === "WARN" ? t.warned : action === "BAN" ? t.banned : t.restored;
    return { ok: true, message: success };
  } catch (error) {
    logger.error("Account moderation failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

const alertFilterSchema = z.object({
  scope: z.enum(["ONGOING", "PAST"]),
  districtId: z.number().int().positive().nullable(),
  upazilaId: z.number().int().positive().nullable(),
  page: z.number().int().min(0).max(10000),
});

export async function loadAlertListAction(input: unknown): Promise<AlertListPage | null> {
  if (!isSameOriginAction(await headers())) return null;
  const parsed = alertFilterSchema.safeParse(input);
  if (!parsed.success) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return listAlerts(user.id, parsed.data);
}

export async function loadPendingAlertCountAction(): Promise<number | null> {
  if (!isSameOriginAction(await headers())) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return pendingAlertCount(user.id);
}

const alertInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(1000),
  districtId: z.number().int().positive(),
  upazilaId: z.number().int().positive().nullable(),
  endsAt: z.string().datetime().nullable(),
  severity: z.enum(["MEDIUM", "FATAL"]),
});

const alertIdSchema = z.object({ alertId: z.string().uuid() });

// Shared failure handling for alert actions. Messages are keyed as in moderation.
async function runAlertAction(
  locale: string,
  role: "ADMIN" | "OFFICER",
  run: (userId: string) => Promise<boolean>,
  successKey: "alertSubmitted" | "alertIssued" | "alertConfirmed" | "alertCompleted",
): Promise<ProfileActionState> {
  const t = copyFor(locale);
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    if (user.role !== role) return { ok: false, message: t.adminOnly };
    const done = await run(user.id);
    return done ? { ok: true, message: t[successKey] } : { ok: false, message: t.alertNoChange };
  } catch (error) {
    logger.error("Alert action failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

export async function submitOfficerAlertAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = alertInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.alertInvalid };
  const data: AlertInput = parsed.data;
  return runAlertAction(locale, "OFFICER", async (userId) => (await submitOfficerAlert(userId, data)) !== null, "alertSubmitted");
}

export async function issueAlertAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = alertInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.alertInvalid };
  const data: AlertInput = parsed.data;
  return runAlertAction(locale, "ADMIN", async (userId) => (await issueAlert(userId, data)) !== null, "alertIssued");
}

export async function confirmAlertAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = alertIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.alertNoChange };
  const alertId = parsed.data.alertId;
  return runAlertAction(locale, "ADMIN", (userId) => confirmAlert(userId, alertId), "alertConfirmed");
}

export async function completeAlertAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = alertIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.alertNoChange };
  const alertId = parsed.data.alertId;
  return runAlertAction(locale, "ADMIN", (userId) => completeAlert(userId, alertId), "alertCompleted");
}

const reportFilterSchema = z.object({
  districtId: z.number().int().positive().nullable(),
  upazilaId: z.number().int().positive().nullable(),
  page: z.number().int().min(0).max(10000),
});

const postIdSchema = z.object({ postId: z.string().uuid() });

export async function loadReportListAction(input: unknown): Promise<ReportListPage | null> {
  if (!isSameOriginAction(await headers())) return null;
  const parsed = reportFilterSchema.safeParse(input);
  if (!parsed.success) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return listReports(user.id, parsed.data);
}

export async function loadOpenReportCountAction(): Promise<number | null> {
  if (!isSameOriginAction(await headers())) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return openReportCount(user.id);
}

export type ReportPreviewPayload = { preview: ReportPreview; comments: ReportComment[] } | null;

// Opens the Check dialog. Read-only; writes nothing.
export async function loadReportPreviewAction(input: unknown): Promise<ReportPreviewPayload> {
  if (!isSameOriginAction(await headers())) return null;
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return null;
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  const preview = await loadReportPreview(user.id, parsed.data.postId);
  if (!preview) return null;
  return { preview, comments: await loadReportComments(user.id, parsed.data.postId) };
}

// Marks a reported post Done, which removes it from the open list.
export async function resolveReportAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.reportNoChange };
  const postId = parsed.data.postId;
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    if (user.role !== "ADMIN") return { ok: false, message: t.adminOnly };
    const resolved = await resolveReport(user.id, postId);
    return resolved > 0 ? { ok: true, message: t.reportResolved } : { ok: false, message: t.reportNoChange };
  } catch (error) {
    logger.error("Report action failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

export async function updateProfileLocationAction(
  input: unknown,
  locale: string,
): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.locationInvalid };

  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    const updated = await updateAccountLocation(user.id, parsed.data);
    return updated
      ? { ok: true, message: t.locationSaved }
      : { ok: false, message: t.locationIncomplete };
  } catch (error) {
    logger.error("Profile location update failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}

const MAX_AVATAR_BYTES = 1024 * 1024;

/** Saves the signed-in farmer's profile picture (the client sends the centre square, at most 1 MB). */
export async function uploadAvatarAction(formData: FormData): Promise<{ ok: true; url: string } | { ok: false; reason: "size" | "type" | "failed" }> {
  if (!(await isSameOriginAction(await headers()))) return { ok: false, reason: "failed" };
  const user = await getCurrentUser();
  if (!user || user.role !== "FARMER") return { ok: false, reason: "failed" };
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { ok: false, reason: "type" };
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, reason: "size" };
  const data = Buffer.from(await file.arrayBuffer());
  const mime = detectMediaMime(data);
  if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") return { ok: false, reason: "type" };
  try {
    await setOwnAvatar(user.id, mime, data);
  } catch (error) {
    logger.error("Failed to save profile picture.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, reason: "failed" };
  }
  return { ok: true, url: `/api/v1/users/${user.id}/avatar?v=${Date.now()}` };
}

/** Deletes (anonymises) the signed-in farmer's account, then returns to sign-in. */
export async function deleteAccountAction(locale: string): Promise<{ ok: false }> {
  if (!(await isSameOriginAction(await headers()))) return { ok: false };
  const user = await getCurrentUser();
  if (!user || user.role !== "FARMER") return { ok: false };
  try {
    await deleteOwnFarmerAccount(user.id);
  } catch (error) {
    logger.error("Failed to delete account.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
  await signOut();
  redirect(locale === "bn" ? "/bn" : "/en");
}

/** Deletes a reported post (Admins only). */
export async function deleteReportedPostAction(input: unknown, locale: string): Promise<ProfileActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = postIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.reportNoChange };
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: t.session };
    if (user.role !== "ADMIN") return { ok: false, message: t.adminOnly };
    return (await deleteReportedPost(user.id, parsed.data.postId)) ? { ok: true, message: t.reportPostDeleted } : { ok: false, message: t.reportNoChange };
  } catch (error) {
    logger.error("Delete reported post failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.unavailable };
  }
}
