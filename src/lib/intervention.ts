// Shared, pure logic for tracking initial-notification response per intervention.

export const RESPONSE_WINDOW_MIN = 10;

/** Stable, readable id of a breakdown, in the plant's time zone. */
export function interventionId(breakdownAtIso: string, machineId: number, timeZone: string): string {
  const idFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "2-digit", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const p = Object.fromEntries(idFmt.formatToParts(new Date(breakdownAtIso)).map((x) => [x.type, x.value])) as Record<string, string>;
  const hh = p.hour === "24" ? "00" : p.hour;
  return `INT-${p.year}${p.month}${p.day}-${hh}${p.minute}-M${machineId}`;
}

export type InitialResult = "Responded" | "Missed – Escalated" | "Missed – Taken by other" | "Pending" | "Cancelled" | "Unknown";

export type HistLike = {
  id: string; machine_id: number; breakdown_at: string; acknowledged_at: string | null;
  closed_at: string; technician_names: string[] | null; cancelled?: boolean | null;
};
export type MachineLike = {
  id: number; breakdown_started_at: string | null; acknowledged_at: string | null;
  technician_names: string[] | null; escalated_at?: string | null;
};
export type NotifLike = { id: string; technician_id: string; machine_id: number; kind: string; sent_at: string };

export type InitialRecord = {
  notifId: string;
  interventionId: string;
  machineId: number;
  technicianId: string;
  technicianName: string;
  breakdownAt: string | null;
  sentAt: string;
  ackAt: string | null;
  ackBy: string[];
  escalatedAt: string | null;
  responseMin: number | null; // only when the notified tech responded
  result: InitialResult;
};

export function analyzeInitialNotifications(
  notifs: NotifLike[],
  history: HistLike[],
  machines: MachineLike[],
  techName: Map<string, string>,
  timeZone: string,
  nowMs = Date.now(),
): InitialRecord[] {
  type Bd = { key: string; breakdownAt: string; ackAt: string | null; ackBy: string[]; cancelled: boolean; open: boolean; escAt: string | null };
  const findBd = (mid: number, sent: number): Bd | null => {
    for (const h of history) {
      if (h.machine_id !== mid) continue;
      const b = new Date(h.breakdown_at).getTime();
      const c = new Date(h.closed_at).getTime();
      if (sent >= b - 60000 && sent <= c) {
        return { key: `h${h.id}`, breakdownAt: h.breakdown_at, ackAt: h.acknowledged_at, ackBy: h.technician_names ?? [], cancelled: !!h.cancelled, open: false, escAt: null };
      }
    }
    const m = machines.find((x) => x.id === mid);
    if (m && m.breakdown_started_at && sent >= new Date(m.breakdown_started_at).getTime() - 60000) {
      return { key: `m${mid}-${m.breakdown_started_at}`, breakdownAt: m.breakdown_started_at, ackAt: m.acknowledged_at, ackBy: m.technician_names ?? [], cancelled: false, open: true, escAt: m.escalated_at ?? null };
    }
    return null;
  };

  const matched = notifs.map((n) => ({ n, bd: findBd(n.machine_id, new Date(n.sent_at).getTime()) }));
  const escByBd = new Map<string, string>();
  for (const { n, bd } of matched) {
    if (!bd || n.kind !== "escalation") continue;
    const prev = escByBd.get(bd.key);
    if (!prev || n.sent_at < prev) escByBd.set(bd.key, n.sent_at);
  }

  const out: InitialRecord[] = [];
  for (const { n, bd } of matched) {
    if (n.kind === "escalation") continue;
    const tech = techName.get(n.technician_id) ?? n.technician_id;
    const sentMs = new Date(n.sent_at).getTime();
    const escAt = bd ? escByBd.get(bd.key) ?? bd.escAt : null;
    let result: InitialResult = "Unknown";
    let responseMin: number | null = null;
    if (bd) {
      const ackMs = bd.ackAt ? new Date(bd.ackAt).getTime() : null;
      const minsToAck = ackMs != null ? Math.max(0, (ackMs - sentMs) / 60000) : null;
      const byRecipient = bd.ackBy.includes(tech);
      const escMs = escAt ? new Date(escAt).getTime() : null;
      const ackedBeforeEsc = ackMs != null && (escMs == null || ackMs <= escMs);
      if (bd.cancelled) result = "Cancelled";
      else if (ackMs != null && byRecipient && ackedBeforeEsc && minsToAck! <= RESPONSE_WINDOW_MIN + 0.5) {
        result = "Responded";
        responseMin = Math.round(minsToAck! * 10) / 10;
      } else if (escMs != null || (minsToAck != null && minsToAck > RESPONSE_WINDOW_MIN)) result = "Missed – Escalated";
      else if (ackMs != null) result = "Missed – Taken by other";
      else if (bd.open) result = (nowMs - sentMs) / 60000 < RESPONSE_WINDOW_MIN ? "Pending" : "Missed – Escalated";
    }
    out.push({
      notifId: n.id,
      interventionId: bd ? interventionId(bd.breakdownAt, n.machine_id, timeZone) : `INT-?-M${n.machine_id}`,
      machineId: n.machine_id, technicianId: n.technician_id, technicianName: tech,
      breakdownAt: bd?.breakdownAt ?? null, sentAt: n.sent_at, ackAt: bd?.ackAt ?? null,
      ackBy: bd?.ackBy ?? [], escalatedAt: escAt ?? null, responseMin, result,
    });
  }
  return out;
}

export const isMissed = (r: InitialResult) => r === "Missed – Escalated" || r === "Missed – Taken by other";
