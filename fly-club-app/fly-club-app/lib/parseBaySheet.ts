// Reads the lines of a bay / target sheet PDF such as:
//   Det Name M/No Bench Target Score 1 ...        (header, ignored)
//   1 Adrian La 870 1 1                           (Det, Name, M/No, Bench, Target)
//   1 Gary T 491 3 5 S1                           (S1, T1, RO2 ... = crew duty, ignored)
//   4 8 32                                        (empty target, ignored)
export type SheetRow = {
  det: number;
  name: string;
  mno: number | null;
  bench: number;
  target: number;
};

const CREW = /^(S|T|RO)\d+$/i;
const NUM = /^\d+$/;

export function parseBaySheet(lines: string[]): SheetRow[] {
  const rows: SheetRow[] = [];
  for (const line of lines) {
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (tokens.length < 5 || !NUM.test(tokens[0])) continue;
    while (tokens.length > 5 && CREW.test(tokens[tokens.length - 1])) tokens.pop();
    const tail = tokens.slice(-3);
    if (!tail.every((t) => NUM.test(t))) continue;
    const name = tokens.slice(1, -3).join(" ").trim();
    if (!name) continue;
    rows.push({
      det: Number(tokens[0]),
      name,
      mno: Number(tail[0]),
      bench: Number(tail[1]),
      target: Number(tail[2]),
    });
  }
  return rows;
}

// Turns a PDF's text pieces into text lines (same height = same line, left to right).
export function itemsToLines(items: { str: string; x: number; y: number }[]): string[] {
  const byY = new Map<number, { x: number; str: string }[]>();
  for (const it of items) {
    if (!it.str.trim()) continue;
    const key = Math.round(it.y / 3);
    const list = byY.get(key) || [];
    list.push({ x: it.x, str: it.str });
    byY.set(key, list);
  }
  return [...byY.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, list]) => list.sort((a, b) => a.x - b.x).map((i) => i.str).join(" "));
}

export async function readPdfLines(file: File): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const items = content.items
      .filter((i): i is typeof i & { str: string; transform: number[] } => "str" in i)
      .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] }));
    lines.push(...itemsToLines(items));
  }
  return lines;
}
