import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { dhakaDateKey, dhakaTodayStart, generateSlotStarts, HORIZON_DAYS, isCompleted, SLOT_MS, type WeeklyWindow } from "@/server/consult/schedule";

type Tx = Parameters<Parameters<typeof withAuthRlsContext>[1]>[0];
const DAY_MS = 86_400_000;
const CONTACT_LIMIT = 100;

export const SPECIALTIES = ["CROP_DOCTOR", "SOIL_FERTILIZER", "LIVESTOCK", "MARKET_ADVICE"] as const;
export type Specialty = (typeof SPECIALTIES)[number];
export type CallType = "CALL" | "VISIT";
export type ConsultationStatus = "BOOKED" | "CANCELLED" | "COMPLETED";

export type Contact = { id: string; fullName: string; phoneNumber: string; role: string };

export type ExpertCard = {
  id: string;
  fullName: string;
  title: string;
  specialties: Specialty[];
  feeTaka: number;
  /** A free slot starts within the next 24 hours. */
  availableNow: boolean;
  /** Bookable slot starts (ISO), up to HORIZON_DAYS ahead. */
  slots: string[];
  /** CALL (online) and/or VISIT (physical). VISIT is offered only when the doctor has an office. */
  modes: CallType[];
  /** Where a visit takes place: the doctor's office, or null. */
  office: string | null;
  /** Weekly hours (Dhaka), weekday 0 = Sunday, for "available Sun–Thu, 9:00–1:00". */
  hours: WeeklyWindow[];
  /** In the calling farmer's favourites. */
  favorite: boolean;
};

export type ConsultationItem = {
  id: string;
  status: ConsultationStatus;
  startsAt: string;
  endsAt: string;
  callType: CallType;
  location: string | null;
  reason: string;
  counterpart: Contact | null;
};

export type ThreadSummary = { id: string; counterpart: Contact | null; lastMessage: string | null; lastMessageAt: string };
export type MessageItem = { id: string; body: string; createdAt: string; isOwn: boolean; imageUrl: string | null };
export type ThreadDetail = { id: string; counterpart: Contact | null; messages: MessageItem[] };

export type OfficerSchedule = {
  todayCount: number;
  weekCount: number;
  consultedFarmers: number;
  /** Today (Dhaka) first, then the following six days; empty days are included. */
  days: { date: string; items: ConsultationItem[] }[];
  /** The doctor's own weekly hours, when farmers can book. */
  hours: WeeklyWindow[];
};

export type BookingOutcome = "booked" | "expert-unavailable" | "slot-unavailable" | "slot-taken";
/** A visit's location is always the doctor's office, set by the server. */
export type BookingInput = { officerId: string; startsAt: Date; callType: CallType; reason: string };

type ExpertRow = { id: string; fullName: string; title: string; specialties: string[]; feeTaka: number; modes: string[]; office: string | null };
type WindowRow = { userId: string; weekday: number; startMinute: number; endMinute: number };
type BookedRow = { officerId: string; startsAt: Date };
type ContactRow = { id: string; role: string; fullName: string; phoneNumber: string };
type ConsultationRow = {
  id: string;
  officerId: string;
  farmerId: string;
  startsAt: Date;
  endsAt: Date;
  callType: string;
  location: string | null;
  reason: string;
  status: string;
};
type ThreadRow = { id: string; farmerId: string; officerId: string; lastBody: string | null; lastAt: Date | null; createdAt: Date };
type MessageRow = { id: string; senderId: string; body: string; createdAt: Date; hasImage: boolean };

/** Lets a unique-slot violation escape the transaction so the caller can report it cleanly. */
class SlotTakenError extends Error {}

function isUniqueViolation(error: unknown): boolean {
  const text = `${error instanceof Error ? error.message : ""} ${JSON.stringify(error) ?? ""}`;
  return text.includes("23505") || text.includes("consultations_officer_slot_booked_key");
}

async function loadContacts(tx: Tx, ids: string[]): Promise<Map<string, Contact>> {
  const map = new Map<string, Contact>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return map;
  const rows = await tx.$queryRaw<ContactRow[]>`SELECT * FROM consult_contacts(${unique}::uuid[])`;
  for (const row of rows) map.set(row.id, { id: row.id, fullName: row.fullName, phoneNumber: row.phoneNumber, role: row.role });
  return map;
}

/** Expert directory with each expert's bookable slots. `onlyOfficerId` limits the work to one expert. */
async function loadExperts(tx: Tx, nowMs: number, onlyOfficerId?: string): Promise<ExpertCard[]> {
  const experts = (await tx.$queryRaw<ExpertRow[]>`SELECT * FROM consult_list_experts()`)
    .filter((expert) => !onlyOfficerId || expert.id === onlyOfficerId);
  const ids = experts.map((expert) => expert.id);
  if (ids.length === 0) return [];

  const favorites = new Set((await tx.expertFavorite.findMany({ where: { expertId: { in: ids } }, select: { expertId: true } })).map((f) => f.expertId));
  const windowRows = await tx.$queryRaw<WindowRow[]>`
    SELECT "userId", weekday, "startMinute", "endMinute" FROM expert_weekly_hours WHERE "userId" = ANY(${ids}::uuid[])`;
  const bookedRows = await tx.$queryRaw<BookedRow[]>`
    SELECT * FROM consult_booked_slots(${ids}::uuid[], ${new Date(nowMs)}, ${new Date(nowMs + HORIZON_DAYS * DAY_MS)})`;

  const windowsBy = new Map<string, WeeklyWindow[]>();
  for (const row of windowRows) {
    const list = windowsBy.get(row.userId) ?? [];
    list.push({ weekday: row.weekday, startMinute: row.startMinute, endMinute: row.endMinute });
    windowsBy.set(row.userId, list);
  }
  const bookedBy = new Map<string, Set<number>>();
  for (const row of bookedRows) {
    const set = bookedBy.get(row.officerId) ?? new Set<number>();
    set.add(new Date(row.startsAt).getTime());
    bookedBy.set(row.officerId, set);
  }

  return experts.map((expert): ExpertCard => {
    const starts = generateSlotStarts(windowsBy.get(expert.id) ?? [], nowMs, bookedBy.get(expert.id) ?? new Set());
    return {
      id: expert.id,
      fullName: expert.fullName,
      title: expert.title,
      specialties: expert.specialties as Specialty[],
      feeTaka: expert.feeTaka,
      availableNow: starts.some((start) => start < nowMs + DAY_MS),
      slots: starts.map((start) => new Date(start).toISOString()),
      modes: (expert.modes as CallType[]).filter((mode) => mode === "CALL" || expert.office),
      office: expert.office,
      hours: (windowsBy.get(expert.id) ?? []).sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute),
      favorite: favorites.has(expert.id),
    };
  });
}

/** Adds or removes an expert from the farmer's favourites (RLS keeps it to the caller's own rows). */
export async function setExpertFavorite(farmerId: string, expertId: string, favorite: boolean): Promise<void> {
  await withAuthRlsContext({ userId: farmerId }, async (tx) => {
    if (favorite) await tx.expertFavorite.createMany({ data: [{ farmerId, expertId }], skipDuplicates: true });
    else await tx.expertFavorite.deleteMany({ where: { farmerId, expertId } });
  });
}

export async function listExperts(farmerId: string): Promise<ExpertCard[]> {
  return withAuthRlsContext({ userId: farmerId }, (tx) => loadExperts(tx, Date.now()));
}

/** Books one slot. The slot must be a currently generated, unbooked slot; the database index is the final guard. */
export async function bookConsultation(farmerId: string, input: BookingInput): Promise<BookingOutcome> {
  try {
    return await withAuthRlsContext({ userId: farmerId }, async (tx) => {
      const [expert] = await loadExperts(tx, Date.now(), input.officerId);
      if (!expert || !expert.modes.includes(input.callType)) return "expert-unavailable";
      if (!expert.slots.includes(input.startsAt.toISOString())) return "slot-unavailable";
      try {
        await tx.$executeRaw`
          INSERT INTO consultations ("farmerId", "officerId", "startsAt", "endsAt", "callType", "location", "reason", "status")
          VALUES (${farmerId}::uuid, ${input.officerId}::uuid, ${input.startsAt}, ${new Date(input.startsAt.getTime() + SLOT_MS)},
                  ${input.callType}, ${input.callType === "VISIT" ? expert.office : null}, ${input.reason}, 'BOOKED')`;
      } catch (error) {
        if (isUniqueViolation(error)) throw new SlotTakenError();
        throw error;
      }
      return "booked";
    });
  } catch (error) {
    if (error instanceof SlotTakenError) return "slot-taken";
    throw error;
  }
}

/** Frees a booked slot. Only the farmer who booked it, and only before it starts. */
export async function cancelConsultation(farmerId: string, consultationId: string): Promise<boolean> {
  return withAuthRlsContext({ userId: farmerId }, async (tx) => {
    const changed = await tx.$executeRaw`
      UPDATE consultations SET status = 'CANCELLED', "cancelledAt" = now()
      WHERE id = ${consultationId}::uuid AND "farmerId" = ${farmerId}::uuid AND status = 'BOOKED' AND "startsAt" > now()`;
    return changed > 0;
  });
}

function toItem(row: ConsultationRow, nowMs: number, contacts: Map<string, Contact>, counterpartId: string): ConsultationItem {
  const ends = new Date(row.endsAt).getTime();
  const status: ConsultationStatus = row.status === "CANCELLED" ? "CANCELLED" : isCompleted(ends, nowMs) ? "COMPLETED" : "BOOKED";
  return {
    id: row.id,
    status,
    startsAt: new Date(row.startsAt).toISOString(),
    endsAt: new Date(row.endsAt).toISOString(),
    callType: row.callType as CallType,
    location: row.location,
    reason: row.reason,
    counterpart: contacts.get(counterpartId) ?? null,
  };
}

/** The farmer's bookings, newest first. Phone numbers come only from the shared-booking contact function. */
export async function listFarmerConsultations(farmerId: string): Promise<ConsultationItem[]> {
  return withAuthRlsContext({ userId: farmerId }, async (tx) => {
    const rows = await tx.$queryRaw<ConsultationRow[]>`
      SELECT id, "farmerId", "officerId", "startsAt", "endsAt", "callType", location, reason, status
      FROM consultations WHERE "farmerId" = ${farmerId}::uuid
      ORDER BY "startsAt" DESC LIMIT ${CONTACT_LIMIT}`;
    const contacts = await loadContacts(tx, rows.map((row) => row.officerId));
    const nowMs = Date.now();
    return rows.map((row) => toItem(row, nowMs, contacts, row.officerId));
  });
}

/** The officer's bookings from today (Dhaka) through the next six days. */
export async function loadOfficerSchedule(officerId: string): Promise<OfficerSchedule> {
  return withAuthRlsContext({ userId: officerId }, async (tx) => {
    const nowMs = Date.now();
    const from = dhakaTodayStart(nowMs);
    const to = from + HORIZON_DAYS * DAY_MS;
    const rows = await tx.$queryRaw<ConsultationRow[]>`
      SELECT id, "farmerId", "officerId", "startsAt", "endsAt", "callType", location, reason, status
      FROM consultations
      WHERE "officerId" = ${officerId}::uuid AND status = 'BOOKED'
        AND "startsAt" >= ${new Date(from)} AND "startsAt" < ${new Date(to)}
      ORDER BY "startsAt" ASC`;
    const [distinct] = await tx.$queryRaw<{ n: number }[]>`
      SELECT COUNT(DISTINCT "farmerId")::int AS n FROM consultations
      WHERE "officerId" = ${officerId}::uuid AND status = 'BOOKED' AND "endsAt" <= now()`;
    const contacts = await loadContacts(tx, rows.map((row) => row.farmerId));

    const days = Array.from({ length: HORIZON_DAYS }, (_, offset) => ({
      date: dhakaDateKey(from + offset * DAY_MS + 1),
      items: [] as ConsultationItem[],
    }));
    for (const row of rows) {
      const index = Math.floor((new Date(row.startsAt).getTime() - from) / DAY_MS);
      const day = days[index];
      if (day) day.items.push(toItem(row, nowMs, contacts, row.farmerId));
    }
    const todayKey = dhakaDateKey(nowMs);
    const todayCount = days.find((day) => day.date === todayKey)?.items.length ?? 0;
    return {
      todayCount,
      weekCount: rows.length,
      consultedFarmers: distinct?.n ?? 0,
      days,
      hours: await tx.expertWeeklyHour.findMany({
        where: { userId: officerId },
        orderBy: [{ weekday: "asc" }, { startMinute: "asc" }],
        select: { weekday: true, startMinute: true, endMinute: true },
      }),
    };
  });
}

/** Replaces the doctor's weekly hours. Booked appointments stay as they are. */
export async function setOfficerHours(officerId: string, hours: WeeklyWindow[]): Promise<void> {
  await withAuthRlsContext({ userId: officerId }, async (tx) => {
    await tx.expertWeeklyHour.deleteMany({ where: { userId: officerId } });
    await tx.expertWeeklyHour.createMany({ data: hours.map((h) => ({ userId: officerId, ...h })) });
  });
}

/** Returns the one thread for a farmer and a verified expert, creating it on first contact. */
export async function openThread(farmerId: string, officerId: string): Promise<string | null> {
  return withAuthRlsContext({ userId: farmerId }, async (tx) => {
    const [expert] = await loadExperts(tx, Date.now(), officerId);
    if (!expert) return null;
    await tx.$executeRaw`
      INSERT INTO expert_threads ("farmerId", "officerId") VALUES (${farmerId}::uuid, ${officerId}::uuid)
      ON CONFLICT ("farmerId", "officerId") DO NOTHING`;
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM expert_threads WHERE "farmerId" = ${farmerId}::uuid AND "officerId" = ${officerId}::uuid`;
    return row?.id ?? null;
  });
}

/** Chats the officer can see (only their own), newest activity first, with the latest message preview. */
export async function listOfficerThreads(officerId: string): Promise<ThreadSummary[]> {
  return withAuthRlsContext({ userId: officerId }, async (tx) => {
    const rows = await tx.$queryRaw<ThreadRow[]>`
      SELECT t.id, t."farmerId", t."officerId", lm.body AS "lastBody", lm."createdAt" AS "lastAt", t."createdAt"
      FROM expert_threads t
      LEFT JOIN LATERAL (
        SELECT m.body, m."createdAt" FROM expert_messages m WHERE m."threadId" = t.id ORDER BY m."createdAt" DESC LIMIT 1
      ) lm ON true
      WHERE t."officerId" = ${officerId}::uuid
      ORDER BY COALESCE(lm."createdAt", t."createdAt") DESC
      LIMIT ${CONTACT_LIMIT}`;
    const contacts = await loadContacts(tx, rows.map((row) => row.farmerId));
    return rows.map((row) => ({
      id: row.id,
      counterpart: contacts.get(row.farmerId) ?? null,
      lastMessage: row.lastBody,
      lastMessageAt: new Date(row.lastAt ?? row.createdAt).toISOString(),
    }));
  });
}

/** One chat, visible only to its farmer and expert. Returns null when the caller is not a party. */
export async function loadThread(userId: string, threadId: string): Promise<ThreadDetail | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const [thread] = await tx.$queryRaw<{ id: string; farmerId: string; officerId: string }[]>`
      SELECT id, "farmerId", "officerId" FROM expert_threads WHERE id = ${threadId}::uuid`;
    if (!thread) return null;
    const counterpartId = thread.farmerId === userId ? thread.officerId : thread.farmerId;
    const contacts = await loadContacts(tx, [counterpartId]);
    const messages = await tx.$queryRaw<MessageRow[]>`
      SELECT id, "senderId", body, "createdAt", "imageData" IS NOT NULL AS "hasImage" FROM expert_messages
      WHERE "threadId" = ${threadId}::uuid ORDER BY "createdAt" ASC LIMIT 200`;
    return {
      id: thread.id,
      counterpart: contacts.get(counterpartId) ?? null,
      messages: messages.map((message) => ({
        id: message.id,
        body: message.body,
        createdAt: new Date(message.createdAt).toISOString(),
        isOwn: message.senderId === userId,
        imageUrl: message.hasImage ? `/api/v1/consult/messages/${message.id}/image` : null,
      })),
    };
  });
}

/** Adds a message from the signed-in party. The insert policy rejects anyone outside the thread. */
/** Sends text, a photo (already type checked), or both. RLS allows only the thread's farmer and Krishi Doctor. */
export async function sendThreadMessage(userId: string, threadId: string, body: string, image: { mime: string; data: Buffer } | null = null): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const inserted = await tx.$executeRaw`
      INSERT INTO expert_messages ("threadId", "senderId", body, "imageMime", "imageData")
      VALUES (${threadId}::uuid, ${userId}::uuid, ${body}, ${image?.mime ?? null}, ${image?.data ?? null})`;
    return inserted > 0;
  });
}

/** A chat photo, for either person in the thread (RLS on expert_messages decides). */
export async function loadThreadMessageImage(userId: string, messageId: string): Promise<{ mime: string; data: Buffer } | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const [row] = await tx.$queryRaw<{ imageMime: string | null; imageData: Buffer | null }[]>`
      SELECT "imageMime", "imageData" FROM expert_messages WHERE id = ${messageId}::uuid`;
    return row?.imageMime && row.imageData ? { mime: row.imageMime, data: Buffer.from(row.imageData) } : null;
  });
}
