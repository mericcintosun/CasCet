import type { ToolsDictionary } from "../en/tools";

/** /tools metinleri (Türkçe). Tip İngilizce dosyadan gelir: eksik ya da fazla bir anahtar typecheck'i bozar. */
export const tools: ToolsDictionary = {
  meta: {
    title: "Yapay zekâ ajanları için ücretli araçlar",
    description:
      "Yapay zekâ ajanının CasCet ile kullanabileceği ücretli MCP araçları: canlı fiyatlar, canlı kontroller ve limitleri doldurulmuş hazır bir kurulum.",
  },
  heading: "Yapay zekâ ajanının kullanabileceği ücretli araçlar",

  header: {
    eyebrow: "Ücretli araçlar",
    title: "Yapay zekâ ajanının kullanabileceği ücretli araçlar",
    lead: "Aşağıdaki her gateway, bir MCP sunucusunun önündeki bir ödeme kapısıdır: ajanın ona çağrı başına öder. Fiyatlar ve kontroller, bu sayfayı açtığında canlı olarak okunur.",
  },

  networks: {
    testnet: "Casper test ağı",
    mainnet: "Casper ana ağı",
  },
  tokens: {
    wcsprTestnet: "Wrapped CSPR (resmî, test ağı)",
    wcsprMainnet: "Wrapped CSPR (resmî)",
    cx402: "CX402 (CasCet test token'ı)",
  },

  gatewayNames: {
    "public-test-gateway": "CasCet herkese açık test gateway'i",
  },

  testnet: {
    heading: "{network} · değeri olmayan test token'ları",
    empty: "Şu an listelenmiş bir test ağı gateway'i yok.",
  },
  mainnet: {
    heading: "{network} · Ocak 2027'de planlanıyor",
    body: "Henüz ana ağ gateway'i yok. Tasarım ortaklarının araçları, ana ağda ödeme almaya başladıklarında burada görünecek.",
    sellHere: "Araçlarını burada sat",
  },

  card: {
    runBy: "İşleten: {operator} · Ağ: {network}",
    endpoint: "MCP adresi",
    tableCaption: "Ücretli araçlar ve tek çağrının fiyatı: {gateway}",
    colTool: "Araç",
    colPrice: "Çağrı başına fiyat",
    priceSr: "Çağrı başına fiyat:",
    or: "veya",
    unavailable: "Fiyat bilgisi yok",
    notOffered: "Şu an sunulmuyor",
    paymentNoteTestnet: "Ödeme: {tokens}. Bunlar değeri olmayan test token'larıdır.",
    paymentNote: "Ödeme: {tokens}.",
    asOf: "Fiyatlar gateway'in kendi listesinden, {date} itibarıyla.",
    asOfNoDate: "Fiyatlar gateway'in kendi listesinden.",
    unread: "Gateway'in fiyatları şu an okunamadı. Gateway yanıt verince yeniden görünecek.",
    addToAgent: "Ajanıma ekle",
    settleLatency:
      "Ücretli bir çağrı, ödeme Casper'da kesinleşirken birkaç saniye daha sürer: test ağı denemelerimizde 4 ile 14 saniye arası.",
  },

  toolDescriptions: {
    get_cspr_market_data: "ABD doları cinsinden canlı CSPR fiyatı; 24 saatlik hacim ve fiyat değişimiyle",
    get_rwa_price: "Token'laştırılmış altının (PAXG) ya da ABD hazine tahvillerinin (OUSG) fiyatı",
    get_defi_yields: "Casper'daki getiriler: yerel staking ve likit staking (stCSPR)",
  },

  checks: {
    trigger: "Canlı kontroller",
    loading: "Gateway kontrol ediliyor…",
    failedLoad: "Canlı kontroller şu an yüklenemedi.",
    checkedAt: "Kontrol saati: {time}",
    refresh: "Yeniden kontrol et",
    caption: "Gateway'in canlı kontrolleri, sonuçları ve yanıt süreleri",
    colCheck: "Kontrol",
    colResult: "Sonuç",
    colTime: "Yanıt süresi",
    responseSr: "Yanıt süresi:",
    none: "yok",
    json: "Aynı rapor JSON olarak:",
    states: {
      up: "geçti",
      degraded: "uyarı",
      down: "başarısız",
      skipped: "kontrol edilmedi",
    },
    summary: {
      none: "Henüz kontrol sonucu yok.",
      allPass: "{total} kontrolün hepsi geçti.",
      partial: "{total} kontrolden {up} tanesi geçti",
      failOne: "{n} başarısız",
      failMany: "{n} tanesi başarısız",
      warning: "{n} uyarılı",
      skipped: "{n} kontrol edilmedi",
    },
    items: {
      discovery: {
        label: "Ücretli araç listesi",
        meaning: "Ajanlar ücretli araçları ve fiyatlarını bulabiliyor.",
      },
      mcp: {
        label: "MCP adresi",
        meaning: "Claude Code ya da Cursor gibi bir MCP uygulaması bağlanabiliyor.",
      },
      paywall: {
        label: "Ödeme duvarı",
        meaning: "Ödemesiz bir çağrı, HTTP 402 ve ödeme koşullarıyla reddediliyor.",
      },
      upstream: {
        label: "Araç sunucusu",
        meaning: "Gateway, arkasındaki araç sunucusuna ulaşabiliyor.",
      },
      feePayer: {
        label: "Ağ ücretini ödeyen hesap",
        meaning:
          "Ödemeler kesinleşebiliyor: ağ ücretlerini ödeyen hesapta en az {up} CSPR var. Hesap, bu gateway'in ödemelerini kesinleştiren servise ait: {facilitator}. Bakiye {down} CSPR'ın altına düşerse kontrol başarısız olur.",
      },
    },
    facilitators: {
      selfHosted: "CasCet'in kendi çalıştırdığı facilitator",
    },
    notes: {
      timing: "Kontroller bu siteden en fazla {ttl} çalışır. Bu panel açık kaldığı sürece {poll} yeniden sorar.",
      everyMinute: "dakikada bir",
      everySeconds: "{seconds} saniyede bir",
      noHistory: "Geçmiş tutulmaz: dünü değil, şu anki durumu görürsün.",
      noPayment:
        "Hiçbir kontrol bir araca ödeme yapmaz ya da bir aracı çalıştırmaz. Ödeme duvarı kontrolü ödemesiz bir çağrı gönderir ve reddedilmesini bekler.",
    },
  },

  checkYourself: {
    title: "Kendin kontrol et",
    lead: "Aynı istekleri kendi terminalinden gönder.",
    list: {
      what: "Ücretli araçları ve fiyatlarını listele",
      copyLabel: "fiyat listesi komutu",
    },
    unpaid: {
      what: "Ücretli bir aracı ödemeden çağır: 402 yazdırır",
      copyLabel: "ödemesiz çağrı komutu",
    },
  },
};
