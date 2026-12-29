export const fields = [
  "catalogId",
  "variantSku",
  "title",
  "category",
  "price",
  "url",
  "image",
  "stock",
] as const;
export const template = fields.join(",");
export function readFeed(text: string) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  if (lines.shift()?.trim() !== template)
    throw Error("Use the CSV template headings.");
  if (!lines.length || lines.length > 200)
    throw Error("Include 1–200 rows per file.");
  return lines.map((line, i) => {
    const cells: string[] = [];
    let quoted = false,
      field = "";
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '"') {
        if (quoted && line[j + 1] === '"') {
          field += '"';
          j++;
        } else quoted = !quoted;
      } else if (ch === "," && !quoted) {
        cells.push(field.trim());
        field = "";
      } else field += ch;
    }
    cells.push(field.trim());
    if (quoted || cells.length !== fields.length || line.length > 3000)
      throw Error("Check the CSV format on line " + (i + 2));
    return Object.fromEntries(fields.map((f, index) => [f, cells[index]]));
  });
}
