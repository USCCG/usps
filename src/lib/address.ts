export type ParsedUspsAddress = {
  firm: string;
  streetAddress: string;
  city: string;
  state: string;
  zipPlus4: string;
};

export type ParseUspsAddressResult =
  | { ok: true; address: ParsedUspsAddress }
  | { ok: false; reason: "empty" | "lineCount" | "cityLine" };

export function parseUspsAddress(text: string): ParseUspsAddressResult {
  const lines = text
    .replaceAll("**", "")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (lines.length === 0) return { ok: false, reason: "empty" };
  if (lines.length !== 2 && lines.length !== 3) return { ok: false, reason: "lineCount" };

  const cityLine = lines.at(-1) ?? "";
  const match = cityLine.match(/^(.+?)(?:,\s*|\s+)([A-Z]{2})\s+(\d{5})(?:-(\d{4}))?$/i);
  if (!match) return { ok: false, reason: "cityLine" };

  return {
    ok: true,
    address: {
      firm: lines.length === 3 ? lines[0] : "",
      streetAddress: lines.at(-2) ?? "",
      city: match[1].trim(),
      state: match[2].toUpperCase(),
      zipPlus4: match[4] ? `${match[3]}-${match[4]}` : match[3],
    },
  };
}
