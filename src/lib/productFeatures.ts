/**
 * Local product profile: the note list, AI agent, MCP bridge and automatic
 * updater are intentionally removed from this Tolaria build. The capability
 * flags are the single source of truth for hiding their UI and wiring.
 */

export const PRODUCT_FEATURES = {
  git: false,
  noteList: false,
  aiAgents: false,
  mcp: false,
  autoUpdate: false,
} as const
