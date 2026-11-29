import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  confirmZahlung,
  deleteZahlung,
  fetchEntries,
  fetchFamilies,
  fetchPeriods,
  fetchSiedlung,
  fetchZahlungen,
  saveSiedlung,
} from "../../lib/admin";
import { heuteIso, type Zahlung } from "../../lib/entries";
import { buildAbrechnung, buildJahresbericht, type Abrechnung } from "../../lib/reports";
import { downloadAbrechnungPdf, downloadJahresberichtPdf, downloadSammelPdf } from "../../lib/pdf";
import { friendlyErrorMessage } from "../../lib/errors";
import { formatChf, formatDate, formatHours, parseDecimal } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import {
  ErrorText,
  Field,
  Modal,
  inputClass,
  linkButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from "../../components/ui";

const VERSION = __APP_VERSION__;

export function AdminReportsPage() {
  const stammdaten = useLoad(async () => {
    const [periods, families, siedlung] = await Promise.all([fetchPeriods(), fetchFamilies(), fetchSiedlung()]);
    return { periods, families, siedlung };
  }, []);

  const [siedlung, setSiedlung] = useState("");
  const [siedlungSaved, setSiedlungSaved] = useState(false);
  const [periodId, setPeriodId] = useState("");
  const [jahr, setJahr] = useState<number>(new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!stammdaten.data) return;
    setSiedlung(stammdaten.data.siedlung);
    if (!periodId && stammdaten.data.periods.length) {
      // Vorschlag: die jüngste Periode, die schon vorbei ist.
      const heute = heuteIso();
      const vorbei = stammdaten.data.periods.find((p) => p.bis < heute);
      setPeriodId((vorbei ?? stammdaten.data.periods[0]).id);
    }
  }, [stammdaten.data, periodId]);

  const period = stammdaten.data?.periods.find((p) => p.id === periodId);
  const periodEntries = useLoad(
    () => (periodId ? fetchEntries({ periodId }) : Promise.resolve([])),
    [periodId],
  );
  const zahlungen = useLoad(
    () => (periodId ? fetchZahlungen(periodId) : Promise.resolve([] as Zahlung[])),
    [periodId],
  );
  const [paying, setPaying] = useState<{ familyId: string; abrechnung: Abrechnung } | null>(null);
  const yearEntries = useLoad(() => fetchEntries({ von: `${jahr}-01-01`, bis: `${jahr}-12-31` }), [jahr]);

  const rows = useMemo(() => {
    if (!period || !periodEntries.data || !stammdaten.data) return [];
    return stammdaten.data.families
      .map((f) => ({
        familyId: f.id,
        abrechnung: buildAbrechnung(
          f.name,
          period,
          periodEntries.data!.filter((e) => e.family_id === f.id),
        ),
        zahlung: zahlungen.data?.find((z) => z.family_id === f.id),
      }))
      .filter((row) => row.abrechnung.entries.length > 0);
  }, [period, periodEntries.data, stammdaten.data, zahlungen.data]);

  const abrechnungen: Abrechnung[] = rows.map((row) => ({
    ...row.abrechnung,
    ausbezahltAm: row.zahlung?.bezahlt_am,
  }));

  const bericht = useMemo(
    () => (yearEntries.data && stammdaten.data ? buildJahresbericht(jahr, yearEntries.data, stammdaten.data.families) : null),
    [jahr, yearEntries.data, stammdaten.data],
  );

  const jahre = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    stammdaten.data?.periods.forEach((p) => {
      set.add(Number(p.von.slice(0, 4)));
      set.add(Number(p.bis.slice(0, 4)));
    });
    return [...set].sort((a, b) => b - a);
  }, [stammdaten.data]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(friendlyErrorMessage(err as { message?: string }));
    } finally {
      setBusy(false);
    }
  }

  const siedlungName = stammdaten.data?.siedlung ?? "";

  return (
    <div className="space-y-8">
      <h1 className="text-lg font-semibold text-slate-900">Abrechnung</h1>

      <ErrorText
        message={stammdaten.error ?? periodEntries.error ?? zahlungen.error ?? yearEntries.error ?? error}
      />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">Name der Siedlung</h2>
        <p className="text-sm text-slate-500">Erscheint im Kopf der PDFs. Wird nur in der Datenbank gespeichert.</p>
        <div className="flex max-w-lg gap-3">
          <input
            value={siedlung}
            onChange={(e) => {
              setSiedlung(e.target.value);
              setSiedlungSaved(false);
            }}
            placeholder="z.B. Quartier …"
            className={inputClass}
          />
          <button
            type="button"
            disabled={busy || siedlung.trim() === siedlungName}
            onClick={() =>
              run(async () => {
                await saveSiedlung(siedlung.trim());
                await stammdaten.reload();
                setSiedlungSaved(true);
              })
            }
            className={secondaryButtonClass}
          >
            Speichern
          </button>
        </div>
        {siedlungSaved && <p className="text-sm text-teal-700">Gespeichert.</p>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">Abrechnung pro Periode</h2>
          <div className="flex items-end gap-3">
            <div className="w-56">
              <Field label="Periode">
                <select value={periodId} onChange={(e) => setPeriodId(e.target.value)} className={inputClass}>
                  {stammdaten.data?.periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button
              type="button"
              disabled={busy || abrechnungen.length === 0}
              onClick={() => run(() => downloadSammelPdf(abrechnungen, siedlungName, VERSION))}
              className={primaryButtonClass}
            >
              Sammel-PDF
            </button>
          </div>
        </div>
        {period && period.status !== "abgeschlossen" && (
          <p className="text-sm text-amber-700">
            Die Periode ist noch offen – die PDFs sind als „Provisorisch“ markiert.
          </p>
        )}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Familie</th>
                <th className="px-3 py-2 text-right font-medium">Stunden</th>
                <th className="px-3 py-2 text-right font-medium">Auslagen</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 font-medium">Ausbezahlt</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ familyId, abrechnung: a, zahlung }, index) => (
                <tr key={familyId}>
                  <td className="px-3 py-2">{a.familie}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatHours(a.stunden)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatChf(a.auslagenRappen)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatChf(a.totalRappen)}</td>
                  <td className="px-3 py-2">
                    {zahlung ? (
                      <span className="text-teal-700">
                        {formatDate(zahlung.bezahlt_am)}
                        {zahlung.betrag_rappen !== a.totalRappen && (
                          <span className="block text-xs text-amber-700">{formatChf(zahlung.betrag_rappen)}</span>
                        )}
                      </span>
                    ) : period?.status === "abgeschlossen" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setPaying({ familyId, abrechnung: a })}
                        className={linkButtonClass}
                      >
                        Zahlung bestätigen
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">nach Abschluss</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <span className="flex justify-end gap-3">
                      {zahlung && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (!confirm(`Zahlung an ${a.familie} zurücknehmen?`)) return;
                            run(async () => {
                              await deleteZahlung(zahlung.id);
                              await zahlungen.reload();
                            });
                          }}
                          className="text-sm font-medium text-red-600"
                        >
                          Zurücknehmen
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => downloadAbrechnungPdf(abrechnungen[index], siedlungName, VERSION))}
                        className={linkButtonClass}
                      >
                        PDF
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              {periodEntries.data && abrechnungen.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                    Keine Einträge in dieser Periode.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Jahresbericht für die GV</h2>
            <p className="text-sm text-slate-500">
              Alle Einträge eines Kalenderjahres, unabhängig davon, ob monatlich, vierteljährlich oder
              jährlich abgerechnet wurde.
            </p>
          </div>
          <div className="flex items-end gap-3">
            <div className="w-32">
              <Field label="Jahr">
                <select value={jahr} onChange={(e) => setJahr(Number(e.target.value))} className={inputClass}>
                  {jahre.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button
              type="button"
              disabled={busy || !bericht || bericht.rows.length === 0}
              onClick={() => bericht && run(() => downloadJahresberichtPdf(bericht, siedlungName, VERSION))}
              className={primaryButtonClass}
            >
              PDF Jahresbericht
            </button>
          </div>
        </div>
        {bericht?.provisorisch && (
          <p className="text-sm text-amber-700">
            Noch nicht alle Perioden dieses Jahres sind abgeschlossen – der Bericht ist provisorisch.
          </p>
        )}
        {bericht && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Familie</th>
                  <th className="px-3 py-2 text-right font-medium">Stunden</th>
                  <th className="px-3 py-2 text-right font-medium">Stunden CHF</th>
                  <th className="px-3 py-2 text-right font-medium">Auslagen</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bericht.rows.map(({ familie, summary }) => (
                  <tr key={familie}>
                    <td className="px-3 py-2">{familie}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatHours(summary.stunden)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatChf(summary.stundenRappen)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatChf(summary.auslagenRappen)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatChf(summary.totalRappen)}</td>
                  </tr>
                ))}
                {bericht.rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                      Keine Einträge im Jahr {jahr}.
                    </td>
                  </tr>
                )}
              </tbody>
              {bericht.rows.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <tr>
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatHours(bericht.total.stunden)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatChf(bericht.total.stundenRappen)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatChf(bericht.total.auslagenRappen)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatChf(bericht.total.totalRappen)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </section>

      {paying && period && (
        <ZahlungDialog
          familie={paying.abrechnung.familie}
          periodName={period.name}
          totalRappen={paying.abrechnung.totalRappen}
          onClose={() => setPaying(null)}
          onConfirm={async (bezahltAm, betragRappen, bemerkung) => {
            await confirmZahlung({
              period_id: period.id,
              family_id: paying.familyId,
              bezahlt_am: bezahltAm,
              betrag_rappen: betragRappen,
              bemerkung,
            });
            setPaying(null);
            await zahlungen.reload();
          }}
        />
      )}
    </div>
  );
}

function ZahlungDialog({
  familie,
  periodName,
  totalRappen,
  onClose,
  onConfirm,
}: {
  familie: string;
  periodName: string;
  totalRappen: number;
  onClose: () => void;
  onConfirm: (bezahltAm: string, betragRappen: number, bemerkung: string | null) => Promise<void>;
}) {
  const [bezahltAm, setBezahltAm] = useState(heuteIso());
  const [betrag, setBetrag] = useState((totalRappen / 100).toFixed(2));
  const [bemerkung, setBemerkung] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const betragChf = parseDecimal(betrag);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (betragChf === null || betragChf < 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(bezahltAm, Math.round(betragChf * 100), bemerkung.trim() || null);
    } catch (err) {
      setError(friendlyErrorMessage(err as { message?: string }));
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Zahlung ${periodName} – ${familie}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">Guthaben gemäss Abrechnung: {formatChf(totalRappen)}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bezahlt am">
            <input
              type="date"
              max={heuteIso()}
              value={bezahltAm}
              onChange={(e) => setBezahltAm(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Betrag CHF">
            <input inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Field label="Bemerkung (optional, z.B. Überweisung, bar)">
          <textarea value={bemerkung} onChange={(e) => setBemerkung(e.target.value)} rows={2} className={textareaClass} />
        </Field>
        <ErrorText message={error} />
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Abbrechen
          </button>
          <button
            type="submit"
            disabled={submitting || betragChf === null || betragChf < 0}
            className={primaryButtonClass}
          >
            Zahlung bestätigen
          </button>
        </div>
      </form>
    </Modal>
  );
}
