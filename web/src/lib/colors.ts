// Mid-tones that stay readable on both the light and the dark theme.
export const PALETTE: { name: string; hex: string }[] = [
  { name: "Gold", hex: "#b8902f" }, { name: "Red", hex: "#cf3b2c" }, { name: "Orange", hex: "#c9702b" },
  { name: "Green", hex: "#3f8159" }, { name: "Teal", hex: "#1f8f8a" }, { name: "Blue", hex: "#2f80c4" },
  { name: "Violet", hex: "#9159b3" }, { name: "Rose", hex: "#cf5f8a" }, { name: "Slate", hex: "#6b6878" },
];

export function displayColor(hex?: string): string {
  return hex && /^#[0-9a-f]{3,8}$/i.test(hex) ? hex : "var(--line2)";
}
