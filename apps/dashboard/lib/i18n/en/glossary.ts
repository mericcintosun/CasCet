/**
 * Glossary strings in English: the source of GlossaryDictionary. One entry per key of lib/glossary.ts:
 * `term` is the popover's title, `definition` one or two plain sentences. Product names (x402, MCP, WCSPR)
 * read the same in every language.
 */
export const glossary = {
  ui: {
    /** The row of glossary chips next to a FAQ. */
    title: "Words we use",
  },
  terms: {
    x402: {
      term: "x402",
      definition:
        "An open standard for paying over the web. A paid tool answers “402 Payment Required” with its price; the buyer signs a payment and asks again.",
    },
    mcp: {
      term: "MCP",
      definition: "The Model Context Protocol: how AI apps such as Claude Code and Cursor plug in outside tools.",
    },
    wcspr: {
      term: "WCSPR",
      definition: "Wrapped CSPR: Casper's own coin, CSPR, wrapped one to one as a token, so an agent can pay with a signed authorization.",
    },
    facilitator: {
      term: "Facilitator",
      definition: "The service that checks a signed payment and settles it on Casper. It pays the network fee and never holds the money.",
    },
    testnet: {
      term: "Testnet",
      definition: "Casper's practice network. Its tokens have no value, so you can try paid calls without risking anything.",
    },
    gateway: {
      term: "Gateway",
      definition: "CasCet's payment gate in front of a seller's MCP server. It names the price of each tool and lets a call through once it is paid.",
    },
    bridge: {
      term: "Bridge",
      definition: "The small program on your computer between your agent and paid tools. It checks every price against your limits and signs only what fits.",
    },
  },
};

export type GlossaryDictionary = typeof glossary;
