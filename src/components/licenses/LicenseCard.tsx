import { useEffect, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import {
  daysUntil,
  deleteTechnicianLicense,
  licenseStatus,
  signedUrlFor,
  upsertTechnicianLicense,
  uploadTechnicianFile,
  type LicenseType,
  type TechnicianLicense,
} from "@/lib/licenses";

import { tx } from "@/lib/i18n";
export function LicenseCard({
  type,
  record,
  technicianId,
  onChanged,
  canDelete = true,
}: {
  type: LicenseType;
  record: TechnicianLicense | null;
  technicianId: string;
  onChanged: () => void;
  canDelete?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [docUrl, setDocUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (record?.document_url) {
      signedUrlFor(record.document_url).then((u) => alive && setDocUrl(u));
    } else {
      setDocUrl(null);
    }
    return () => {
      alive = false;
    };
  }, [record?.document_url]);

  const status = licenseStatus(record);
  const days = daysUntil(record?.expires_on);

  return (
    <article className="border-2 border-border rounded-xl p-4 flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <FileText className="size-4 shrink-0" />
        <h3 className="font-bold flex-1 min-w-0 truncate">{type.name}</h3>
        <StatusBadge status={status} days={days} />
      </header>

      {record ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
          <Field label={tx("Number")} value={record.license_number || "—"} />
          <Field label={tx("Issued")} value={record.issued_on || "—"} />
          <Field label={tx("Expires")} value={record.expires_on || "—"} />
          <Field
            label={tx("Document")}
            value={
              docUrl ? (
                <a href={docUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                  {tx("View")}
                </a>
              ) : (
                "—"
              )
            }
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground italic">{tx("Not on file yet.")}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setEditing(true)}
          className="text-xs rounded-md bg-primary text-primary-foreground px-3 py-1.5 font-semibold"
        >
          {record ? tx("Update") : tx("Add details")}
        </button>
        {record && canDelete && (
          <button
            onClick={async () => {
              if (!confirm(tx("Remove {0} record?", [type.name]))) return;
              await deleteTechnicianLicense(record.id);
              onChanged();
            }}
            className="text-xs rounded-md border border-border px-3 py-1.5 hover:bg-accent inline-flex items-center gap-1"
          >
            <Trash2 className="size-3.5" />{" "}{tx("Remove")}
          </button>
        )}
      </div>

      {editing && (
        <LicenseEditDialog
          type={type}
          record={record}
          technicianId={technicianId}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      )}
    </article>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-medium truncate">{value}</div>
    </div>
  );
}

function StatusBadge({ status, days }: { status: ReturnType<typeof licenseStatus>; days: number | null }) {
  if (status === "missing") return <Badge className="bg-muted text-muted-foreground">{tx("Missing")}</Badge>;
  if (status === "expired") return <Badge className="bg-destructive/15 text-destructive">{tx("Expired")}</Badge>;
  if (status === "expiring")
    return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400">{tx("Expires in {0}d", [days])}</Badge>;
  return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">{tx("Valid")}</Badge>;
}

function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${className ?? ""}`}>{children}</span>
  );
}

function LicenseEditDialog({
  type,
  record,
  technicianId,
  onClose,
  onSaved,
}: {
  type: LicenseType;
  record: TechnicianLicense | null;
  technicianId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [num, setNum] = useState(record?.license_number ?? "");
  const [issued, setIssued] = useState(record?.issued_on ?? "");
  const [expires, setExpires] = useState(record?.expires_on ?? "");
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      let docPath = record?.document_url ?? null;
      if (file) {
        const ext = (file.name.split(".").pop() || "pdf").toLowerCase();
        docPath = await uploadTechnicianFile(technicianId, `licenses/${type.id}.${ext}`, file);
      }
      await upsertTechnicianLicense({
        technician_id: technicianId,
        license_type_id: type.id,
        license_number: num.trim() || null,
        issued_on: issued || null,
        expires_on: expires || null,
        notes: notes.trim() || null,
        document_url: docPath,
      });
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? tx(e.message) : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-card border-2 border-border rounded-xl p-5 w-full max-w-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold">{type.name}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tx("Number")}</span>
            <input
              value={num}
              onChange={(e) => setNum(e.target.value)}
              className="bg-secondary border border-border rounded-md px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tx("Issued on")}</span>
            <input
              type="date"
              value={issued}
              onChange={(e) => setIssued(e.target.value)}
              className="bg-secondary border border-border rounded-md px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tx("Expires on")}</span>
            <input
              type="date"
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
              className="bg-secondary border border-border rounded-md px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tx("Notes")}</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="bg-secondary border border-border rounded-md px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider inline-flex items-center gap-1.5">
              <Upload className="size-3.5" />{" "}{tx("Document or photo")}
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
            {record?.document_url && !file && (
              <span className="text-xs text-muted-foreground">
                {tx("A document is already on file. Choose a new file to replace it.")}
              </span>
            )}
          </label>
        </div>
        {err && <p className="text-sm text-destructive">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="text-sm px-3 py-1.5 rounded-md border border-border hover:bg-accent"
          >
            {tx("Cancel")}
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="text-sm px-4 py-1.5 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-50"
          >
            {busy ? tx("Saving…") : tx("Save")}
          </button>
        </div>
      </div>
    </div>
  );
}
