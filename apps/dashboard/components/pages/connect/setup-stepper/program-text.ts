import { CLI_SPEC } from "@/lib/connect-config";
import type { SetupOutput } from "@/lib/connect-form";

/**
 * Product names, file names and flags the setup shows: program text, the same in every language, so it lives in
 * code and is rendered with lang="en" (lib/i18n holds only words that are translated).
 */
export const CLAUDE_CODE = "Claude Code";
export const DEFAULT_TOOL_PINS = "~/.cascet/tool-pins.json";
export const ACCEPT_FLAG = "--accept-tool-changes=<sha256>";
export const SCOPE_FLAG = "-s user";
export const ADD_CMD = "claude mcp add";

/** The title of each output's code block. */
export const OUTPUT_FILE: Readonly<Record<SetupOutput, string>> = {
  claude: "terminal",
  json: "mcp.json",
  shell: "terminal",
};

/** What each output is, as the app choice shows it under the app's name. */
export const OUTPUT_DETAIL: Readonly<Record<SetupOutput, string>> = {
  claude: `${ADD_CMD} …`,
  json: "mcp.json · mcpServers",
  shell: `npx ${CLI_SPEC} connect …`,
};

/** Placeholders of the program-text fields: an address, a token package, an account hash. */
export const GATEWAY_URL_PLACEHOLDER = "https://gateway.example.com/mcp";
export const ASSET_PLACEHOLDER = "hash-…";
export const SELLER_PLACEHOLDER = `00${"0".repeat(64)}`;

/** The files the JSON's "where" note names. */
export const JSON_FILES = {
  cursorGlobal: "~/.cursor/mcp.json",
  cursorProject: ".cursor/mcp.json",
  desktop: "claude_desktop_config.json",
  mcpJson: ".mcp.json",
  shape: "mcpServers",
} as const;
