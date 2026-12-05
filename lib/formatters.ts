export function formatPhone(raw?: string | null, fallback = "-") {
  if (!raw || !raw.trim()) return fallback;
  const compact = raw.replace(/\s+/g, "");
  if (!compact.startsWith("+") || compact.length <= 3) {
    return raw.trim() || fallback;
  }
  const country = compact.slice(0, 3);
  const rest = compact.slice(3);
  const groups = rest.match(/.{1,2}/g);
  const spaced = groups ? groups.join(" ") : rest;
  return `${country} ${spaced}`.trim();
}

export function normalizePhone(raw?: string | null): string | null {
  if (raw === null || raw === undefined) return null;

  let s = String(raw).trim();
  if (!s) return null;

  if (/^(null|undefined|nan)$/i.test(s)) return null;

  s = s.replace(/[\s\-().]/g, "");
  if (!s) return null;

  if (s.startsWith("+")) {
    const digits = s.slice(1);
    return /^\d+$/.test(digits) ? `+${digits}` : null;
  }

  if (s.startsWith("00")) {
    const digits = s.slice(2);
    return /^\d+$/.test(digits) && digits.length > 0 ? `+${digits}` : null;
  }

  if (!/^\d+$/.test(s)) return null;
  if (s.length < 7) return null;

  if (s.length === 8) {
    return `+47${s}`;
  }

  return `+${s}`;
}

export function formatDisplay(value?: string | null, fallback = "-") {
  if (!value) return fallback;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : fallback;
}

export function formatDate(
  value?: string | Date | null,
  options?: { multiline?: boolean; showTime?: boolean },
): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const pad = (n: number) => n.toString().padStart(2, "0");
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  if (options?.showTime === false) {
    return `${day}.${month}.${year}`;
  }
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const separator = options?.multiline ? "\n" : " ";
  return `${day}.${month}.${year}${separator}kl. ${hours}:${minutes}`;
}

export function formatUserAddress(
  {
    street,
    postalCode,
    region,
  }: {
    street?: string | null;
    postalCode?: string | null;
    region?: string | null;
  },
  fallback = "N/A",
) {
  const parts: string[] = [];
  if (street?.trim()) {
    parts.push(street.trim());
  }
  const postalRegion = [postalCode, region]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" ");
  if (postalRegion) {
    parts.push(postalRegion);
  }
  return parts.length ? parts.join(", ") : fallback;
}

export function formatCustomerAddress(
  customer?: {
    address?: string | null;
    postalCode?: string | null;
    city?: string | null;
  } | null,
  fallback = "N/A",
) {
  if (!customer) return fallback;
  const parts: string[] = [];
  if (customer.address?.trim()) {
    parts.push(customer.address.trim());
  }
  const postalRegion = [customer.postalCode, customer.city]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" ");
  if (postalRegion) {
    parts.push(postalRegion);
  }
  return parts.length ? parts.join(", ") : fallback;
}

/**
 * An area, always in square metres ("26 540 m²"). The app never switches to
 * dekar (daa) or hectares for large areas.
 */
export function formatArea(squareMeters: number | null | undefined, fallback = "-") {
  if (squareMeters === null || squareMeters === undefined || !Number.isFinite(squareMeters)) return fallback;
  return `${new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 }).format(squareMeters)} m²`;
}

/**
 * Two initials for a person: first and last name. Anything that is not a name,
 * such as a "[TEST]" tag, is skipped; a single name gives its first two letters.
 */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "")
    // Tags in brackets or parentheses are not part of the name.
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}]+/u, ""))
    .filter((word) => /^\p{L}/u.test(word));
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}
