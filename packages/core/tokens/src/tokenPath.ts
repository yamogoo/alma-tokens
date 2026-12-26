export function normalizeTokenPath(path: readonly unknown[]): string[] {
  return path.map(segment => String(segment).trim()).filter(Boolean);
}

/** Parse declared paths only. A slash ID can contain literal dots inside a segment. */
export function splitTokenPath(value: string, separator?: string): string[] {
  return normalizeTokenPath(value.split(separator ?? (value.includes("/") ? "/" : ".")));
}

export function formatTokenPath(path: string | readonly string[] | undefined): string {
  if (!path) return "";
  return typeof path === "string" ? path.replace(/\s*\/\s*/g, ".") : path.join(".");
}

/** Prefer an exact registry match, including opaque custom identities. */
export function tokenIdentity(index: { has(id: string): boolean }, input: string): string {
  if (index.has(input)) return input;
  const legacy = splitTokenPath(input).join("/");
  if (index.has(legacy)) return legacy;
  const canonical = formatTokenPath(input);
  return index.has(canonical) ? canonical : input;
}

export function tokenAccess(root: string, path: string | readonly string[]): string {
  const segments = typeof path === "string" ? splitTokenPath(path) : path;
  return root + segments.map(key => /^[a-zA-Z_$][\w$]*$/.test(key)
    ? "." + key : "[" + JSON.stringify(key) + "]").join("");
}
