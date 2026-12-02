import { useEffect, useState } from "react";
import { X, Plus, Trash2, CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import {
  type Technician,
  type TechnicianException,
  type ExceptionBreak,
  type ExceptionKind,
  toDateKey,
  timeToMinutes,
  saveException,
  saveExceptionRange,
  datesInRange,
  deleteException,
  fetchExceptionBreaks,
} from "@/lib/technicians";

import { tx } from "@/lib/i18n";
interface Props {
  technicians: Technician[];
  initialTechId?: string;
  initialDate?: Date;
  existing?: TechnicianException | null;
  existingBreaks?: ExceptionBreak[];
  onClose: () => void;
}

const KIND_OPTIONS: { value: ExceptionKind; label: string; desc: string }[] = [
  { value: "add_work_day", label: tx("Extra work day"), desc: "Make them work on a normally off day." },
  { value: "absence", label: tx("Absence"), desc: "Vacation, sick day, training…" },
  { value: "override_hours", label: tx("Custom hours"), desc: "Different shift times for this date." },
  { value: "override_breaks", label: tx("Custom breaks"), desc: "Same shift, different breaks." },
];

export function ExceptionModal({
  technicians,
  initialTechId,
  initialDate,
  existing,
  existingBreaks = [],
  onClose,
}: Props) {
  const [techId, setTechId] = useState(existing?.technician_id ?? initialTechId ?? technicians[0]?.id ?? "");
  const [date, setDate] = useState<Date>(
    existing ? new Date(existing.date + "T00:00:00") : (initialDate ?? new Date()),
  );
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [skipOff, setSkipOff] = useState(true);
  const [absencePartial, setAbsencePartial] = useState(
    existing?.kind === "absence" && !!existing.shift_start && !!existing.shift_end,
  );
  const [kind, setKind] = useState<ExceptionKind>(existing?.kind ?? "absence");
  const [shiftStart, setShiftStart] = useState((existing?.shift_start ?? "08:00").slice(0, 5));
  const [shiftEnd, setShiftEnd] = useState((existing?.shift_end ?? "16:00").slice(0, 5));
  const [reason, setReason] = useState(existing?.reason ?? "");
  const [customizeBreaks, setCustomizeBreaks] = useState(existingBreaks.length > 0);
  const [breaks, setBreaks] = useState<{ label: string; start_time: string; end_time: string }[]>(
    existingBreaks.map((b) => ({ label: b.label, start_time: b.start_time.slice(0, 5), end_time: b.end_time.slice(0, 5) })),
  );
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (kind === "override_breaks" && breaks.length === 0) {
      setBreaks([{ label: tx("Lunch"), start_time: "12:00", end_time: "12:30" }]);
    }
  }, [kind, breaks.length]);

  // If editing and we weren't passed breaks, fetch them once.
  useEffect(() => {
    if (existing && existingBreaks.length === 0 && breaks.length === 0) {
      fetchExceptionBreaks([existing.id])
        .then((bs) => {
          if (bs.length > 0) {
            setBreaks(bs.map((b) => ({ label: b.label, start_time: b.start_time.slice(0, 5), end_time: b.end_time.slice(0, 5) })));
            setCustomizeBreaks(true);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const needsHours = kind === "add_work_day" || kind === "override_hours";
  const needsTimes = needsHours || (kind === "absence" && absencePartial);
  const tech = technicians.find((t) => t.id === techId);
  const rangeEnd = !existing && endDate && endDate > date ? endDate : date;
  const isRange = rangeEnd.getTime() !== date.getTime();
  const useSkip = isRange && skipOff && kind !== "add_work_day";
  const targetDates = existing ? [toDateKey(date)] : datesInRange(date, rangeEnd, tech, useSkip);
  const endPicker = (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="w-full inline-flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-base font-semibold">
          <CalendarIcon className="size-4 text-muted-foreground" />
          {endDate ? format(endDate, "EEE, MMM d, yyyy") : <span className="text-muted-foreground font-normal">{tx("Same day")}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
        <Calendar mode="single" selected={endDate} onSelect={(d) => setEndDate(d ?? undefined)} disabled={(d) => d < date} initialFocus className="pointer-events-auto" />
      </PopoverContent>
    </Popover>
  );
  const needsBreaks = kind === "override_breaks" || (needsHours && customizeBreaks);
  const datePicker = (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "w-full inline-flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-base font-semibold",
          )}
        >
          <CalendarIcon className="size-4 text-muted-foreground" />
          {format(date, "EEE, MMM d, yyyy")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
        <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus className="pointer-events-auto" />
      </PopoverContent>
    </Popover>
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!techId) { setErr(tx("Pick a technician")); return; }
    setSubmitting(true); setErr(null);
    try {
      const cleanBreaks = needsBreaks
        ? breaks
            .filter((b) => b.start_time && b.end_time && timeToMinutes(b.end_time) > timeToMinutes(b.start_time))
            .map((b) => ({ label: b.label.trim() || tx("Break"), start_time: b.start_time, end_time: b.end_time }))
        : [];
      if (needsTimes && timeToMinutes(shiftEnd) <= timeToMinutes(shiftStart) && kind === "absence") {
        throw new Error(tx("End time must be after start time"));
      }
      if (targetDates.length === 0) throw new Error(tx("No days selected (all are days off)"));
      const payload = {
        technician_id: techId,
        kind,
        shift_start: needsTimes ? shiftStart : null,
        shift_end: needsTimes ? shiftEnd : null,
        reason: reason.trim() || null,
        breaks: cleanBreaks,
      };
      if (existing) await saveException({ ...payload, date: toDateKey(date) });
      else await saveExceptionRange(targetDates, payload);
      onClose();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : tx("Failed to save"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!existing || submitting) return;
    if (!confirm(tx("Delete this exception?"))) return;
    setSubmitting(true); setErr(null);
    try {
      await deleteException(existing.id);
      onClose();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : tx("Failed to delete"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-border bg-card p-5 sm:p-6 shadow-2xl my-auto"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-wider">
              {existing ? tx("Edit exception") : tx("Add exception")}
            </h2>
            <button type="button" onClick={onClose} className="p-1 rounded hover:bg-accent">
              <X className="size-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">{tx("Technician")}</label>
              <select
                value={techId}
                onChange={(e) => setTechId(e.target.value)}
                disabled={!!existing}
                className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
              >
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">{existing ? tx("Date") : tx("From")}</label>
              {datePicker}
            </div>
            {!existing && (
              <div className="space-y-1 sm:col-start-2">
                <label className="text-xs font-semibold text-muted-foreground">{tx("To (optional)")}</label>
                {endPicker}
              </div>
            )}
          </div>

          {!existing && isRange && (
            <div className="rounded-lg bg-secondary/50 p-3 space-y-2">
              {kind !== "add_work_day" && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={skipOff} onChange={(e) => setSkipOff(e.target.checked)} className="accent-primary size-4" />
                  <span className="text-sm">{tx("Skip days off")}</span>
                </label>
              )}
              <div className="text-sm font-semibold">
                {tx("{0} day", [targetDates.length])}{targetDates.length === 1 ? "" : "s"}{" "}{tx("will be set")}
                {useSkip ? tx(" (days off skipped)") : ""}{tx(". Existing exceptions on these days will be replaced.")}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">{tx("Type")}</label>
            <div className="grid grid-cols-2 gap-2">
              {KIND_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setKind(opt.value)}
                  className={cn(
                    "text-left p-3 rounded-lg border-2 transition",
                    kind === opt.value ? "border-primary bg-primary/10" : "border-border bg-secondary/50 hover:bg-secondary",
                  )}
                >
                  <div className="text-sm font-bold">{opt.label}</div>
                  <div className="text-xs text-muted-foreground">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {kind === "absence" && (
            <div className="grid grid-cols-2 gap-2">
              {[false, true].map((p) => (
                <button key={String(p)} type="button" onClick={() => setAbsencePartial(p)}
                  className={cn("p-2 rounded-lg border-2 text-sm font-bold", absencePartial === p ? "border-primary bg-primary/10" : "border-border bg-secondary/50")}>
                  {p ? tx("Specific hours") : tx("Full day")}
                </button>
              ))}
            </div>
          )}

          {needsTimes && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">{kind === "absence" ? tx("Absent from") : tx("Shift start")}</label>
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">{kind === "absence" ? tx("Absent until") : tx("Shift end")}</label>
                <input
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}

          {needsHours && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={customizeBreaks}
                onChange={(e) => setCustomizeBreaks(e.target.checked)}
                className="accent-primary size-4"
              />
              <span className="text-sm">{tx("Customize breaks for this day")}</span>
            </label>
          )}

          {needsBreaks && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">{tx("Breaks")}</label>
                <button
                  type="button"
                  onClick={() => setBreaks((p) => [...p, { label: tx("Break"), start_time: "12:00", end_time: "12:30" }])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <Plus className="size-3" />{" "}{tx("Add break")}
                </button>
              </div>
              {breaks.length === 0 && (
                <div className="text-xs text-muted-foreground italic">{tx("No breaks for this day.")}</div>
              )}
              {breaks.map((b, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                  <input
                    value={b.label}
                    onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    placeholder={tx("Label")}
                    className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                  />
                  <input
                    type="time"
                    value={b.start_time}
                    onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, start_time: e.target.value } : x)))}
                    className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                  />
                  <input
                    type="time"
                    value={b.end_time}
                    onChange={(e) => setBreaks((p) => p.map((x, j) => (j === i ? { ...x, end_time: e.target.value } : x)))}
                    className="rounded-lg bg-secondary px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setBreaks((p) => p.filter((_, j) => j !== i))}
                    className="p-1.5 rounded hover:bg-destructive/20 text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-muted-foreground">
              {kind === "absence" ? tx("Reason") : tx("Note (optional)")}
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={kind === "absence" ? tx("Vacation, sick, training…") : tx("e.g. Saturday reinforcement")}
              className="w-full rounded-lg bg-secondary px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {err && <div className="text-sm text-destructive">{err}</div>}

          <div className="flex gap-3 pt-2">
            {existing && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                className="px-4 py-3 rounded-lg bg-destructive/15 text-destructive font-bold text-sm disabled:opacity-50"
              >
                {tx("Delete")}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-3 rounded-lg bg-primary text-primary-foreground font-bold uppercase tracking-wider disabled:opacity-50"
            >
              {submitting ? "…" : existing ? tx("Save") : tx("Add exception")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-lg bg-secondary text-secondary-foreground font-bold uppercase tracking-wider text-sm"
            >
              {tx("Cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
