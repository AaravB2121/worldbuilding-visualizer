// Keeps simple text formatting and drops everything else, so a world file from
// someone else (or a paste from a web page) cannot bring scripts or tracking in.
const ALLOWED = new Set(["B", "STRONG", "I", "EM", "U", "S", "P", "DIV", "BR", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "HR"]);
const DROPPED = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "TITLE", "SVG", "MATH", "IFRAME", "OBJECT"]);

export function sanitizeHtml(html: string): string {
  const source = new DOMParser().parseFromString(html, "text/html");
  const out = document.implementation.createHTMLDocument("");
  const copy = (from: Node, to: Node) => {
    for (const child of Array.from(from.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) to.appendChild(out.createTextNode(child.textContent ?? ""));
      if (!(child instanceof Element)) continue;
      const tag = child.tagName.toUpperCase();
      if (DROPPED.has(tag)) continue;
      copy(child, ALLOWED.has(tag) ? to.appendChild(out.createElement(tag)) : to);
    }
  };
  copy(source.body, out.body);
  return out.body.innerHTML;
}

export function textToHtml(text: string): string {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.split(/\r?\n/).map((line) => `<div>${line || "<br>"}</div>`).join("");
}
