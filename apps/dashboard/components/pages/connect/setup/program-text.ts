/**
 * Product names, file names and flags the setup shows: program text, the same in every language, so it lives in
 * code and is rendered with lang="en" (lib/i18n holds only words that are translated).
 */
export const CLAUDE_CODE = "Claude Code";
export const DEFAULT_TOOL_PINS = "~/.cascet/tool-pins.json";
export const SCOPE_FLAG = "-s user";
export const ADD_CMD = "claude mcp add";
/** The oldest Node.js the pinned CLI supports: `engines.node` of @cascet/cli. */
export const NODE_MIN = "22.12";

/** Placeholders of the program-text fields: an address, a token package, an account hash. */
export const GATEWAY_URL_PLACEHOLDER = "https://tools.example.com/mcp";
export const ASSET_PLACEHOLDER = "hash-…";
export const SELLER_PLACEHOLDER = "00a1b2c3…";

/** The files the JSON's "where" note names. */
export const JSON_FILES = {
  cursorGlobal: "~/.cursor/mcp.json",
  cursorProject: ".cursor/mcp.json",
  desktop: "claude_desktop_config.json",
  shape: "mcpServers",
} as const;
