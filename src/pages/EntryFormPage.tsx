import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import {
  createEntries,
  fetchActivitiesForFamily,
  heuteIso,
  type Activity,
} from "../lib/entries";
import { friendlyErrorMessage } from "../lib/errors";
import { HoursStepper } from "../components/HoursStepper";
import { AmountInput } from "../components/AmountInput";

interface Selection {
  activityId: string;
  dauerH: number | null;
  betragChf: number | null;
  bemerkung: string;
}

function isComplete(activity: Activity, s: Selection): boolean {
  const wert = activity.einheit === "stunden" ? s.dauerH !== null : s.betragChf !== null && s.betragChf > 0;
  const bemerkung = !activity.bemerkung_pflicht || s.bemerkung.trim() !== "";
  return wert && bemerkung;
}

export function EntryFormPage() {
  const { profile } = useAuth();
  const familyId = profile!.family_id!;

  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [datum, setDatum] = useState(heuteIso());
  // Reihenfolge = Reihenfolge der Auswahl, damit neue Karten unten anhängen.
  const [selections, setSelections] = useState<Selection[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchActivitiesForFamily(familyId)
      .then((data) => {
        if (active) setActivities(data);
      })
      .catch((error) => {
        if (active) setLoadError(friendlyErrorMessage(error));
      });
    return () => {
      active = false;
    };
  }, [familyId]);

  const activityById = new Map(activities?.map((a) => [a.id, a]));

  function toggle(activity: Activity) {
    setSubmitError(null);
    setConfirmed(null);
    setSelections((current) =>
      current.some((s) => s.activityId === activity.id)
        ? current.filter((s) => s.activityId !== activity.id)
        : [...current, { activityId: activity.id, dauerH: null, betragChf: null, bemerkung: "" }],
    );
  }

  function update(activityId: string, changes: Partial<Selection>) {
    setSelections((current) => current.map((s) => (s.activityId === activityId ? { ...s, ...changes } : s)));
  }

  const allComplete =
    selections.length > 0 && selections.every((s) => isComplete(activityById.get(s.activityId)!, s));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!allComplete) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await createEntries(
        selections.map((s) => {
          const activity = activityById.get(s.activityId)!;
          return {
            family_id: familyId,
            erfasst_von: profile!.id,
            datum,
            activity_id: s.activityId,
            dauer_h: activity.einheit === "stunden" ? s.dauerH : null,
            betrag_chf: activity.einheit === "franken" ? s.betragChf : null,
            bemerkung: s.bemerkung.trim() === "" ? null : s.bemerkung.trim(),
          };
        }),
      );
      setConfirmed(selections.length);
      setSelections([]);
      setDatum(heuteIso());
      setTimeout(() => setConfirmed(null), 4000);
    } catch (error) {
      setSubmitError(friendlyErrorMessage(error as { message?: string }));
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return <p className="p-4 text-sm text-red-600">{loadError}</p>;
  }

  if (!activities) {
    return <p className="p-4 text-sm text-slate-400">Lädt…</p>;
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-6 pb-24">
      <h1 className="text-lg font-semibold text-slate-900">Erfassen</h1>

      {confirmed !== null && (
        <p role="status" className="mt-3 rounded-lg bg-teal-50 px-3 py-2 text-sm font-medium text-teal-800">
          {confirmed === 1 ? "Gespeichert." : `${confirmed} Einträge gespeichert.`}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-5">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Datum</span>
          <input
            type="date"
            required
            max={heuteIso()}
            value={datum}
            onChange={(event) => setDatum(event.target.value)}
            className="h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </label>

        <div>
          <span className="mb-2 block text-sm font-medium text-slate-700">
            Tätigkeit <span className="font-normal text-slate-500">(auch mehrere möglich)</span>
          </span>
          <div className="grid grid-cols-2 gap-2">
            {activities.map((a) => {
              const selected = selections.some((s) => s.activityId === a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggle(a)}
                  className={`flex min-h-16 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition ${
                    selected
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{a.name}</span>
                  {selected && <span aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </div>
        </div>

        {selections.map((s) => {
          const activity = activityById.get(s.activityId)!;
          return (
            <section
              key={s.activityId}
              aria-label={activity.name}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">{activity.name}</h2>
                <button
                  type="button"
                  onClick={() => toggle(activity)}
                  aria-label={`${activity.name} entfernen`}
                  className="h-10 w-10 text-slate-400"
                >
                  ✕
                </button>
              </div>

              {activity.einheit === "stunden" ? (
                <HoursStepper value={s.dauerH} onChange={(v) => update(s.activityId, { dauerH: v })} />
              ) : (
                <AmountInput value={s.betragChf} onChange={(v) => update(s.activityId, { betragChf: v })} />
              )}

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  Bemerkung{activity.bemerkung_pflicht ? " (Pflicht)" : " (optional)"}
                </span>
                <textarea
                  value={s.bemerkung}
                  onChange={(event) => update(s.activityId, { bemerkung: event.target.value })}
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </label>
            </section>
          );
        })}

        {submitError && (
          <p role="alert" className="text-sm text-red-600">
            {submitError}
          </p>
        )}

        {selections.length > 0 && !allComplete && (
          <p className="text-sm text-slate-500">
            Bitte bei jeder gewählten Tätigkeit die Dauer bzw. den Betrag angeben
            {selections.some((s) => activityById.get(s.activityId)!.bemerkung_pflicht) && " und Pflicht-Bemerkungen ausfüllen"}.
          </p>
        )}

        <button
          type="submit"
          disabled={!allComplete || submitting}
          className="h-12 w-full rounded-lg bg-teal-700 text-base font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting
            ? "Speichert…"
            : selections.length > 1
              ? `${selections.length} Einträge speichern`
              : "Speichern"}
        </button>
      </form>
    </div>
  );
}
