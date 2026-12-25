"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LocationPicker, type LocationSelection } from "@/components/location-picker";
import { inputClass } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { loadLocationOptionsAction, updateProfileLocationAction, updateProfileNameAction } from "@/app/[locale]/workspace-actions";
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
