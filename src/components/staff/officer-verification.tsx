"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { approveOfficerAction, loadOfficerDocumentAction, loadPendingOfficersAction, type ProfileActionState } from "@/app/[locale]/workspace-actions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PendingOfficer } from "@/server/officer-verification";

const initialActionState: ProfileActionState = { ok: false, message: "" };

/** Krishi Doctors waiting for verification: each a card with their document and Verify. */
export function OfficerVerificationPanel() {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const [officers, setOfficers] = useState<PendingOfficer[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [result, setResult] = useState<ProfileActionState>(initialActionState);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [, startApproval] = useTransition();

  const fetchOfficers = useCallback(() => loadPendingOfficersAction(), []);

  useEffect(() => {
    let active = true;
    fetchOfficers()
      .then((list) => { if (active) setOfficers(list); })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [fetchOfficers]);

  function load() {
    setLoadFailed(false);
    fetchOfficers()
      .then(setOfficers)
      .catch(() => setLoadFailed(true));
  }

  function viewDocument(officerId: string) {
    setResult(initialActionState);
    startApproval(async () => {
      const document = await loadOfficerDocumentAction(officerId);
      if (!document) {
        setResult({ ok: false, message: t("documentUnavailable") });
        return;
      }
      const bytes = Uint8Array.from(atob(document.base64), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: document.mimeType }));
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  function approve(officerId: string) {
    setApprovingId(officerId);
    setResult(initialActionState);
    startApproval(async () => {
      const outcome = await approveOfficerAction(officerId, locale);
      setResult(outcome);
      setApprovingId(null);
      if (outcome.ok) setOfficers((current) => current?.filter((officer) => officer.id !== officerId) ?? null);
    });
  }

  if (loadFailed) return <p role="alert" className="rounded-2xl bg-destructive-soft px-4 py-3 text-sm text-destructive">{t("verificationLoadFailed")}</p>;
  if (officers === null) return <Skeleton aria-hidden="true" className="h-32 w-full rounded-3xl" />;

  return (
    <section aria-labelledby="pending-officers" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pending-officers" className="text-lg font-bold">{t("pendingOfficers")}</h2>
        <Button type="button" variant="ghost" size="sm" onClick={load} disabled={approvingId !== null}><RefreshCw aria-hidden="true" />{t("refresh")}</Button>
      </div>
      {result.message && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{result.message}</p>}
      {officers.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{t("noPendingOfficers")}</p>
      ) : (
        <ul className="space-y-3">
          {officers.map((officer) => (
            <li key={officer.id} className="rounded-3xl bg-warning-soft p-5">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">{officer.fullName}</p>
                <p className="text-sm text-muted-foreground">{officer.phoneNumber} · {new Date(officer.createdAt).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB")}</p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" disabled={approvingId !== null} onClick={() => viewDocument(officer.id)}>{t("viewDocument")}</Button>
                <Button type="button" disabled={approvingId !== null} onClick={() => approve(officer.id)}>{t("approve")}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
