import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/client";
import "./global.css";
import "./mcp-app.css";

interface Shape {
  index: number;
  shape: string;
  colorName: string;
  color: string;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const mainEl = document.querySelector(".main") as HTMLElement;
const btn = document.getElementById("shape-btn") as HTMLButtonElement;
const svg = document.getElementById("shape-svg") as unknown as SVGSVGElement;
const caption = document.getElementById("caption")!;

let current: Shape | null = null;

// Points of a regular polygon (or a star, when inner < outer) centred in the 200x200 box.
function polygonPoints(corners: number, outer: number, inner = outer, rotateDeg = -90): string {
  const pts: string[] = [];
  const steps = inner === outer ? corners : corners * 2;
  for (let k = 0; k < steps; k++) {
    const r = inner === outer || k % 2 === 0 ? outer : inner;
    const a = ((rotateDeg + (360 / steps) * k) * Math.PI) / 180;
    pts.push(`${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

function shapeElement(shape: string): SVGElement {
  const el = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  switch (shape) {
    case "square":
      return el("rect", { x: "30", y: "30", width: "140", height: "140", rx: "12" });
    case "circle":
      return el("circle", { cx: "100", cy: "100", r: "75" });
    case "triangle": // shifted down so its bounding box, not its centroid, is centred
      return el("polygon", { points: polygonPoints(3, 85, 85, -90), transform: "translate(0 21)" });
    case "star":
      return el("polygon", { points: polygonPoints(5, 85, 36) });
    case "hexagon":
      return el("polygon", { points: polygonPoints(6, 80, 80, 0) });
    case "diamond":
      return el("polygon", { points: "100,18 182,100 100,182 18,100" });
    default:
      return el("rect", { x: "30", y: "30", width: "140", height: "140" });
  }
}

function render(s: Shape) {
  current = s;
  const shapeEl = shapeElement(s.shape);
  shapeEl.setAttribute("fill", s.color);
  svg.replaceChildren(shapeEl);
  svg.classList.remove("pop");
  void svg.getBoundingClientRect(); // restart the pop animation
  svg.classList.add("pop");
  caption.textContent = `${s.colorName} ${s.shape} · tap to change`;
  btn.setAttribute("aria-label", `${s.colorName} ${s.shape}. Tap to change.`);
  btn.disabled = false;
}

function shapeFrom(result: CallToolResult): Shape | null {
  const s = result.structuredContent as Partial<Shape> | undefined;
  return s && typeof s.index === "number" && s.shape && s.color && s.colorName
    ? (s as Shape)
    : null;
}

function handleHostContextChanged(ctx: McpUiHostContext) {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  if (ctx.safeAreaInsets) {
    const { top, right, bottom, left } = ctx.safeAreaInsets;
    mainEl.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  }
}

const app = new App({ name: "Shape Hello World", version: "1.0.0" });

// Register every handler before connect().
app.ontoolresult = (result) => {
  const s = shapeFrom(result);
  if (s) render(s);
  else caption.textContent = "No shape in the tool result.";
};
app.onhostcontextchanged = handleHostContextChanged;
app.onteardown = async () => ({});
app.onerror = console.error;

// Each tap asks the server for the next shape (UI -> host -> server -> UI).
btn.addEventListener("click", async () => {
  if (!current || btn.disabled) return;
  btn.disabled = true;
  btn.classList.add("pending");
  try {
    const result = await app.callServerTool({
      name: "next-shape",
      arguments: { index: current.index },
    });
    const s = shapeFrom(result);
    if (s) render(s);
    else throw new Error("next-shape returned no shape");
  } catch (e) {
    console.error(e);
    caption.textContent = "Couldn't reach the server. Tap to try again.";
    btn.disabled = false;
  } finally {
    btn.classList.remove("pending");
  }
});

app.connect().then(() => {
  const ctx = app.getHostContext();
  if (ctx) handleHostContextChanged(ctx);
});
