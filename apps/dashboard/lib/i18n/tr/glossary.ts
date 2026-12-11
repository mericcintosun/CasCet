import type { GlossaryDictionary } from "../en/glossary";

/** Sözlük: lib/glossary.ts anahtarları için açılır pencere başlığı ve tanımı ("sen" diliyle). */
export const glossary: GlossaryDictionary = {
  ui: {
    title: "Kullandığımız terimler",
  },
  terms: {
    x402: {
      term: "x402",
      definition:
        "Web üzerinden ödeme için açık bir standart. Ücretli bir araç fiyatıyla birlikte “402 Payment Required” yanıtı verir; alıcı ödemeyi imzalar ve isteği yeniden gönderir.",
    },
    mcp: {
      term: "MCP",
      definition: "Model Context Protocol: Claude Code ve Cursor gibi yapay zekâ uygulamalarının dış araçları kullanma yolu.",
    },
    wcspr: {
      term: "WCSPR",
      definition: "Wrapped CSPR: Casper'ın kendi parası CSPR'ın bire bir sarılmış token hâli; ajanın imzalı bir yetkiyle onunla ödeme yapabilir.",
    },
    facilitator: {
      term: "Facilitator (aracı servis)",
      definition: "İmzalı ödemeyi kontrol edip Casper'da kesinleştiren servis. Ağ ücretini o öder ve parayı hiçbir zaman tutmaz.",
    },
    testnet: {
      term: "Test ağı",
      definition: "Casper'ın deneme ağı. Token'larının değeri yoktur; ücretli çağrıları burada hiçbir şeyi riske atmadan deneyebilirsin.",
    },
    gateway: {
      term: "Gateway (ödeme kapısı)",
      definition: "Satıcının MCP sunucusunun önündeki CasCet ödeme kapısı. Her aracın fiyatını bildirir, ödeme yapılınca çağrıyı geçirir.",
    },
    bridge: {
      term: "Köprü (bridge)",
      definition: "Bilgisayarında, ajanınla ücretli araçlar arasında çalışan küçük program. Her fiyatı limitlerinle karşılaştırır ve yalnızca uyanı imzalar.",
    },
  },
};
