// Labels, icons and colours of the operations data (alerts, incidents, fan messages).
import type { IncidentType } from "../../../../packages/shared/types.ts";
import type { IconName } from "../components/Icon.tsx";
import type { Kind } from "../components/ui.tsx";

/** Fan messages count towards a zone's pressure for this long. */
export const WINDOW_MIN = 5;
export const TYPE_META: Record<IncidentType, { kind: Kind; icon: IconName; label: string }> = {
  medical: { kind: "medical", icon: "cross", label: "Medical" },
  security: { kind: "securitate", icon: "shield", label: "Securitate" },
  crowd: { kind: "aglomeratie", icon: "users", label: "Aglomerație" },
  lost_person: { kind: "copil_pierdut", icon: "child", label: "Persoană pierdută" },
  technical: { kind: "tehnic", icon: "wrench", label: "Tehnic" },
  cleanliness: { kind: "curatenie", icon: "broom", label: "Curățenie" },
  other: { kind: "altele", icon: "alert", label: "Altele" },
};
export const TEAMS = ["Echipa Medicală", "Securitate A", "Securitate B", "Staff Arena", "Staff Food Corner", "Staff Transport", "Curățenie", "Help Desk"];
export const INTENT_LABEL: Record<string, string> = {
  water: "apă", toilet: "toalete", queue: "cozi", crowd: "aglomerație", safety: "siguranță", medical: "medical", transport: "transport",
  schedule: "program", directions: "direcții", food: "mâncare", drink: "băuturi", lost_found: "pierdute", tickets_payment: "bilete/plată",
  info: "info", complaint: "plângeri", smalltalk: "small talk", other: "altele",
};

export const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
};

export const ALERT_META: Record<string, { icon: string; label: string; kind: string }> = {
  crowd_forecast: { icon: "clock", label: "Predicție aglomerație", kind: "aglomeratie" },
  crowd: { icon: "users", label: "Aglomerație", kind: "aglomeratie" },
  water: { icon: "drop", label: "Apă / căldură", kind: "toaleta" },
  toilet: { icon: "broom", label: "Toalete", kind: "toaleta" },
  queue: { icon: "users", label: "Cozi", kind: "warn" },
  safety: { icon: "shield", label: "Siguranță", kind: "securitate" },
  medical: { icon: "cross", label: "Medical", kind: "medical" },
  transport_surge: { icon: "bus", label: "Transport", kind: "me" },
  spike: { icon: "signal", label: "Val de mesaje", kind: "warn" },
  fan_reports: { icon: "megaphone", label: "Rapoarte de la fani", kind: "brand" },
};
export const alertMeta = (kind: string) => ALERT_META[kind] ?? { icon: "alert", label: kind.replace(/_/g, " "), kind: "neutral" };

export const INTENT_META: Record<string, { kind: string; icon: string }> = {
  water: { kind: "toaleta", icon: "drop" }, toilet: { kind: "curatenie", icon: "broom" }, queue: { kind: "aglomeratie", icon: "users" }, crowd: { kind: "aglomeratie", icon: "users" },
  safety: { kind: "securitate", icon: "shield" }, medical: { kind: "medical", icon: "cross" }, transport: { kind: "me", icon: "bus" }, schedule: { kind: "tehnic", icon: "music" },
  directions: { kind: "me", icon: "pin" }, food: { kind: "bar_logistica", icon: "cup" }, drink: { kind: "bar_logistica", icon: "cup" }, complaint: { kind: "warn", icon: "alert" },
  other: { kind: "neutral", icon: "chat" },
};
