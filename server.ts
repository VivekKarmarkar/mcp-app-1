import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import {
  McpServer,
  type CallToolResult,
  type ReadResourceResult,
} from "@modelcontextprotocol/server";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const DIST_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist");

// The shapes the app steps through, in order. A tap moves to the next one.
const SHAPES = [
  { shape: "square", colorName: "orange", color: "#f97316" },
  { shape: "circle", colorName: "blue", color: "#3b82f6" },
  { shape: "triangle", colorName: "green", color: "#22c55e" },
  { shape: "star", colorName: "purple", color: "#a855f7" },
  { shape: "hexagon", colorName: "red", color: "#ef4444" },
  { shape: "diamond", colorName: "teal", color: "#14b8a6" },
] as const;

const shapeSchema = z.object({
  index: z.number().int(),
  shape: z.string(),
  colorName: z.string(),
  color: z.string(),
});

function shapeResult(index: number, lead: string): CallToolResult {
  const i = ((index % SHAPES.length) + SHAPES.length) % SHAPES.length;
  const s = { index: i, ...SHAPES[i] };
  const article = /^[aeiou]/.test(s.colorName) ? "an" : "a";
  return {
    content: [{ type: "text", text: `${lead} ${article} ${s.colorName} ${s.shape}.` }],
    structuredContent: s,
  };
}

export function createServer(): McpServer {
  const server = new McpServer({ name: "Shape Hello World", version: "1.0.0" });

  // One UI resource, shared by both tools.
  const resourceUri = "ui://shape/mcp-app.html";

  // Called by the model. Opens the app showing the first shape.
  registerAppTool(
    server,
    "show-shape",
    {
      title: "Show Shape",
      description:
        "Shows an interactive shape. It starts as an orange square; each tap turns it into a different shape and color.",
      inputSchema: z.object({}),
      outputSchema: shapeSchema,
      _meta: { ui: { resourceUri } },
    },
    async (): Promise<CallToolResult> =>
      shapeResult(0, "Showing an interactive shape. Tap it to change it. It starts as"),
  );

  // Called only by the app, on each tap. Hidden from the model.
  registerAppTool(
    server,
    "next-shape",
    {
      title: "Next Shape",
      description: "Returns the shape that follows the given one.",
      inputSchema: z.object({ index: z.number().int() }),
      outputSchema: shapeSchema,
      _meta: { ui: { resourceUri, visibility: ["app"] } },
    },
    async ({ index }): Promise<CallToolResult> => shapeResult(index + 1, "Now showing"),
  );

  registerAppResource(
    server,
    resourceUri,
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async (): Promise<ReadResourceResult> => {
      const html = await fs.readFile(path.join(DIST_DIR, "mcp-app.html"), "utf-8");
      return { contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }] };
    },
  );

  return server;
}
