// Reads the text out of a file the author already has. Word and OpenDocument
// files are zip archives with the text inside as XML.
export const TEXT_FILES = ".txt,.md,.markdown,.docx,.odt";

const entities = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function unzip(bytes: Uint8Array<ArrayBuffer>, name: string): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const broken = new Error("This file could not be opened. It may be damaged or protected with a password.");
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken;
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw broken;
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), nameLength = view.getUint16(at + 28, true);
    if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)) === name) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = bytes.slice(start, start + size);
      if (method === 0) return new TextDecoder().decode(packed);
      return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw broken;
}

function wordText(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>|<\/w:p>/g)) {
    out += m[1] !== undefined ? entities(m[1]) : m[2] === "tab" ? "\t" : "\n";
  }
  return out;
}
const openDocumentText = (xml: string) => entities(xml
  .replace(/^[\s\S]*?<office:text\b[^>]*>/, "").replace(/<text:tracked-changes>[\s\S]*?<\/text:tracked-changes>/g, "")
  .replace(/<text:s\b[^>]*\/>/g, " ").replace(/<text:tab\b[^>]*\/>/g, "\t").replace(/<text:line-break\b[^>]*\/>|<\/text:(?:p|h)>/g, "\n").replace(/<[^>]+>/g, ""));

export async function readTextFile(file: File): Promise<string> {
  const kind = file.name.split(".").pop()?.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  if (kind === "docx") text = wordText(await unzip(bytes, "word/document.xml"));
  else if (kind === "odt") text = openDocumentText(await unzip(bytes, "content.xml"));
  else if (["txt", "md", "markdown"].includes(kind ?? "")) {
    const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
    try { text = new TextDecoder(utf16 ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8", { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder("windows-1252").decode(bytes); }
  } else throw new Error("Only Word (.docx), OpenDocument (.odt), .txt and .md files can be read. Save a copy in one of those, or paste the text into a source.");
  text = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("There is no text in this file. A scan or a photo of a page has to be typed out first.");
  return text;
}
