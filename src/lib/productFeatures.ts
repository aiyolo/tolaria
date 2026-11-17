/**
 * Local product profile: the AI agent, MCP bridge and automatic updater are
 * intentionally removed from this Tolaria build. The capability flags are the
 * single source of truth for hiding their UI and for desktop command wiring.
 */

export const PRODUCT_FEATURES = {
  aiAgents: false,
  mcp: false,
  autoUpdate: false,
} as const
