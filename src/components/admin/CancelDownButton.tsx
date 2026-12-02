import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { X, Ban } from "lucide-react";
import { toast } from "sonner";
import { cancelBreakdown } from "@/lib/admin-cancel.functions";
import type { Machine } from "@/lib/andon";

import { tx } from "@/lib/i18n";
export function CancelDownButton({
  machine,
  variant = "compact",
}: {
  machine: Machine;
  variant?: "compact" | "large";
}) {
  const [open, setOpen] = useState(false);
  if (machine.status !== "down") return null;

  const base =
    variant === "large"
      ? "w-full max-w-md px-6 py-4 rounded-2xl bg-secondary text-secondary-foreground text-lg font-bold uppercase tracking-wider hover:bg-accent active:scale-95 transition sm:min-w-[320px] sm:px-8 sm:text-xl inline-flex items-center justify-center gap-2"
      : "inline-flex h-7 items-center gap-1.5 rounded border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition hover:border-destructive hover:text-destructive";

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen(true);
        }}
        className={base}
        title={tx("Cancel this alert (admin)")}
      >
        <Ban className={variant === "large" ? "size-5" : "size-3.5"} />
        {variant === "large" ? tx("Cancel alert (admin)") : tx("Cancel")}
      </button>
      {open && <CancelModal machine={machine} onClose={() => setOpen(false)} />}
    </>
  );
}

function CancelModal({ machine, onClose }: { machine: Machine; onClose: () => void }) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelFn = useServerFn(cancelBreakdown);

  useEffect(() => {
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = o;
    };
  }, []);

  const canSubmit = comment.trim().length >= 3 && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await cancelFn({ data: { machineId: machine.id, comment: comment.trim() } });
      toast.success(tx("{0} alert cancelled", [machine.name]));
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : tx("Failed to cancel");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded w-full max-w-md overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
              {tx("Cancel breakdown alert")}
            </div>
            <div className="text-lg font-black">{machine.name}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary">
            <X className="size-5" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-sm text-muted-foreground">
            {tx("Reset this machine to")}{" "}<span className="font-semibold text-foreground">{tx("Running")}</span>{" "}
            {tx("without going through Acknowledge / Repair. This action is logged in the repair history as an admin cancellation.")}
          </p>
          <label className="block text-sm font-semibold">
            {tx("Reason")}{" "}<span className="text-destructive">*</span>
          </label>
          <textarea
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={tx("e.g. testing, false alarm, operator error…")}
            rows={3}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary resize-none"
            maxLength={300}
          />
          <div className="text-xs text-muted-foreground text-right">
            {comment.trim().length < 3
              ? tx("Min. 3 characters")
              : `${comment.length}/300`}
          </div>
          {error && <div className="text-sm text-destructive">{error}</div>}
        </div>
        <div className="border-t border-border px-5 py-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-md bg-secondary text-secondary-foreground text-sm font-semibold"
          >
            {tx("Keep alert")}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="px-3 py-2 rounded-md bg-destructive text-destructive-foreground text-sm font-bold disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            <Ban className="size-4" />
            {submitting ? tx("Cancelling…") : tx("Cancel alert")}
          </button>
        </div>
      </div>
    </div>
  );
}
