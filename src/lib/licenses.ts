import { supabase } from "@/integrations/supabase/client";
import { currentOrg } from "@/lib/current-org";

export interface LicenseType {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
}

export interface TechnicianLicense {
  id: string;
  technician_id: string;
  license_type_id: string;
  license_number: string | null;
  issued_on: string | null; // YYYY-MM-DD
  expires_on: string | null;
  document_url: string | null; // storage path within technician-files
  notes: string | null;
  updated_at: string;
}

export const TECH_FILES_BUCKET = "technician-files";

export async function fetchLicenseTypes(activeOnly = false): Promise<LicenseType[]> {
  let q = supabase.from("license_types").select("*").order("sort_order").order("name");
  if (activeOnly) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as LicenseType[];
}

export async function createLicenseType(name: string, sort_order = 100): Promise<void> {
  const { error } = await supabase
    .from("license_types")
    .insert({ name: name.trim(), sort_order, active: true } as never);
  if (error) throw error;
}

export async function updateLicenseType(
  id: string,
  patch: Partial<Pick<LicenseType, "name" | "active" | "sort_order">>,
): Promise<void> {
  const { error } = await supabase.from("license_types").update(patch as never).eq("id", id);
  if (error) throw error;
}

export async function deleteLicenseType(id: string): Promise<void> {
  const { error } = await supabase.from("license_types").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchTechnicianLicenses(technicianId: string): Promise<TechnicianLicense[]> {
  const { data, error } = await supabase
    .from("technician_licenses")
    .select("*")
    .eq("technician_id", technicianId);
  if (error) throw error;
  return (data ?? []) as unknown as TechnicianLicense[];
}

export interface UpsertLicenseInput {
  technician_id: string;
  license_type_id: string;
  license_number?: string | null;
  issued_on?: string | null;
  expires_on?: string | null;
  document_url?: string | null;
  notes?: string | null;
}

export async function upsertTechnicianLicense(input: UpsertLicenseInput): Promise<void> {
  const { error } = await supabase
    .from("technician_licenses")
    .upsert(input as never, { onConflict: "technician_id,license_type_id" });
  if (error) throw error;
}

export async function deleteTechnicianLicense(id: string): Promise<void> {
  const { error } = await supabase.from("technician_licenses").delete().eq("id", id);
  if (error) throw error;
}

/** Upload a file to the private technician-files bucket. Returns the storage path. */
export async function uploadTechnicianFile(
  technicianId: string,
  subPath: string, // e.g. "avatar.jpg" or "licenses/<typeId>.pdf"
  file: File | Blob,
  contentType?: string,
): Promise<string> {
  // Files live under the organization's folder (see storage policies).
  const orgId = currentOrg()?.id;
  if (!orgId) throw new Error("Organization not loaded yet");
  const path = `${orgId}/technicians/${technicianId}/${subPath}`;
  const { error } = await supabase.storage
    .from(TECH_FILES_BUCKET)
    .upload(path, file, {
      upsert: true,
      contentType: contentType ?? (file instanceof File ? file.type : undefined),
    });
  if (error) throw error;
  return path;
}

/** Create a short-lived signed URL for a stored file path. */
export async function signedUrlFor(path: string, expiresInSec = 3600): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(TECH_FILES_BUCKET)
    .createSignedUrl(path, expiresInSec);
  if (error) return null;
  return data.signedUrl;
}

/** Days until expiry; negative if expired; null if no date. */
export function daysUntil(date: string | null | undefined): number | null {
  if (!date) return null;
  const d = new Date(date + "T00:00:00").getTime();
  const now = Date.now();
  return Math.ceil((d - now) / 86400000);
}

export type LicenseStatus = "valid" | "expiring" | "expired" | "missing";

export function licenseStatus(rec: TechnicianLicense | null | undefined): LicenseStatus {
  if (!rec || !rec.expires_on) return rec?.license_number ? "valid" : "missing";
  const d = daysUntil(rec.expires_on);
  if (d == null) return "valid";
  if (d < 0) return "expired";
  if (d <= 30) return "expiring";
  return "valid";
}
