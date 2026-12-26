"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LocationPicker, type LocationSelection } from "@/components/location-picker";
import { inputClass } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteAccountAction, loadLocationOptionsAction, updateProfileLocationAction, updateProfileNameAction } from "@/app/[locale]/workspace-actions";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Trash2 } from "lucide-react";
import type { LocationData } from "@/server/location/types";
import type { AccountProfile } from "@/server/profile";
import { MicField } from "@/components/voice/voice";

const sameSelection = (a: LocationSelection, b: LocationSelection) =>
  a.divisionId === b.divisionId && a.districtId === b.districtId && a.upazilaId === b.upazilaId && a.areaId === b.areaId;

/**
 * Me → Account info: Name (first and last side by side), Phone number (read-only, it is the sign-in id) and
 * Location (dropdowns). Any change brings up a bar at the bottom to save or discard it. The shell remounts this
 * window (by key) when the saved profile changes, so the fields start from the saved values again.
 */
export function AccountInfoWindow({ profile }: { profile: AccountProfile }) {
  const t = useTranslations("profileMobile");
  const w = useTranslations("workspace");
  const locale = useLocale();
  const router = useRouter();
  const savedName = initialNameParts(profile.fullName);
  const savedLocation = selectionFromProfile(profile);
  const [firstName, setFirstName] = useState(savedName.firstName);
  const [lastName, setLastName] = useState(savedName.lastName);
  const [selection, setSelection] = useState(savedLocation);
  const [locations, setLocations] = useState<LocationData | null>(null);
  const [locationsFailed, setLocationsFailed] = useState(false);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    let active = true;
    loadLocationOptionsAction()
      .then((data) => { if (active) setLocations(data); })
      .catch(() => { if (active) setLocationsFailed(true); });
    return () => { active = false; };
  }, []);

  const nameChanged = firstName.trim() !== savedName.firstName || lastName.trim() !== savedName.lastName;
  const locationChanged = !sameSelection(selection, savedLocation);
  const hasAreas = locations?.areas.some((area) => String(area.upazilaId) === selection.upazilaId) ?? false;
  const locationReady = Boolean(selection.divisionId && selection.districtId && selection.upazilaId && (!hasAreas || selection.areaId));
  const dirty = nameChanged || locationChanged;

  function discard() {
    setFirstName(savedName.firstName);
    setLastName(savedName.lastName);
    setSelection(savedLocation);
    setError("");
  }

  function save() {
    setError("");
    startSaving(async () => {
      if (nameChanged) {
        const data = new FormData();
        data.set("firstName", firstName);
        data.set("lastName", lastName);
        data.set("locale", locale);
        const result = await updateProfileNameAction({ ok: false, message: "" }, data);
        if (!result.ok) { setError(result.message); return; }
      }
      if (locationChanged) {
        if (!locationReady) { setError(t("locationIncomplete")); return; }
        const result = await updateProfileLocationAction({
          divisionId: Number(selection.divisionId),
          districtId: Number(selection.districtId),
          upazilaId: Number(selection.upazilaId),
          areaId: selection.areaId ? Number(selection.areaId) : null,
        }, locale);
        if (!result.ok) { setError(result.message); return; }
      }
      router.refresh();
    });
  }

  return (
    <div className={`space-y-4 ${dirty ? "pb-36" : ""}`}>
      <Section title={t("nameSection")}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("firstName")}>
            <MicField><input value={firstName} onChange={(event) => setFirstName(event.target.value)} minLength={3} maxLength={15} required autoComplete="given-name" className={inputClass} /></MicField>
          </Field>
          <Field label={t("lastName")}>
            <MicField><input value={lastName} onChange={(event) => setLastName(event.target.value)} minLength={3} maxLength={15} required autoComplete="family-name" className={inputClass} /></MicField>
          </Field>
        </div>
      </Section>

      <Section title={w("phoneNumber")}>
        <Field label={t("phoneHelp")}>
          <input value={profile.phoneNumber} readOnly aria-readonly="true" className={`${inputClass} text-muted-foreground`} />
        </Field>
      </Section>

      <Section title={w("location")}>
        {locationsFailed ? (
          <p role="alert" className="text-sm text-destructive">{t("locationsFailed")}</p>
        ) : locations ? (
          <LocationPicker {...locations} selection={selection} onChange={(next) => { setSelection(next); setError(""); }} />
        ) : (
          <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        )}
      </Section>

      {profile.role === "FARMER" && <DeleteAccount />}

      {dirty && (
        <div role="region" aria-label={t("saveChanges")} className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 px-4 lg:px-8 motion-safe:animate-in motion-safe:slide-in-from-bottom-4 motion-safe:fade-in lg:bottom-6 lg:left-[18rem]">
          <div className="mx-auto flex max-w-lg flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-[0_12px_32px_-8px_oklch(0.3_0.04_140/0.4)] lg:max-w-2xl">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t("saveChanges")}</p>
              {error && <p role="alert" className="mt-0.5 text-sm text-destructive">{error}</p>}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={discard}>{t("discard")}</Button>
              <Button type="button" disabled={saving} onClick={save}>{saving ? "…" : t("saveShort")}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-card p-5 shadow-[0_6px_20px_-12px_oklch(0.3_0.04_140/0.35)]">
      <h2 className="mb-3 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1.5 text-sm font-medium">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function initialNameParts(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

export function selectionFromProfile(profile: AccountProfile): LocationSelection {
  const location = profile.location;
  return location
    ? {
        divisionId: String(location.divisionId),
        districtId: String(location.districtId),
        upazilaId: String(location.upazilaId),
        areaId: location.areaId === null ? "" : String(location.areaId),
      }
    : { divisionId: "", districtId: "", upazilaId: "", areaId: "" };
}

/** Delete account, at the bottom of Account info, after a confirmation (farmers only). */
function DeleteAccount() {
  const t = useTranslations("profileMobile");
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const remove = () => startTransition(async () => {
    const res = await deleteAccountAction(locale);
    if (res && !res.ok) setFailed(true);
  });
  return (
    <section className="rounded-3xl border border-destructive/30 bg-destructive-soft/40 p-5">
      <h2 className="text-base font-bold text-destructive">{t("deleteAccount")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("deleteBody")}</p>
      <Button type="button" variant="destructive" className="mt-4" onClick={() => { setFailed(false); setConfirming(true); }}>
        <Trash2 aria-hidden="true" />{t("deleteAccount")}
      </Button>
      <DialogPrimitive.Root open={confirming} onOpenChange={(open) => { if (!pending) setConfirming(open); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(90vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-card p-6 shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:zoom-in-95">
            <DialogPrimitive.Title className="text-lg font-bold">{t("deleteTitle")}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("deleteBody")}</DialogPrimitive.Description>
            {failed && <p role="alert" className="mt-3 text-sm text-destructive">{t("deleteFailed")}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <DialogPrimitive.Close asChild><Button type="button" variant="outline" disabled={pending}>{t("cancel")}</Button></DialogPrimitive.Close>
              <Button type="button" variant="destructive" disabled={pending} onClick={remove}>{t("deleteConfirm")}</Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </section>
  );
}
