import type { ToolsDictionary } from "../en/tools";

/** /tools metinleri (Türkçe). Tip İngilizce dosyadan gelir: eksik ya da fazla bir anahtar typecheck'i bozar. */
export const tools: ToolsDictionary = {
  meta: {
    title: "Yapay zekâ ajanları için ücretli araçlar",
    description:
      "Yapay zekâ ajanının CasCet ile kullanabileceği ücretli MCP araçları: canlı fiyatlar, canlı kontroller ve limitleri doldurulmuş hazır bir kurulum.",
  },

  header: {
    title: "Yapay zekâ ajanının kullanabileceği ücretli araçlar",
    lead: "Aşağıdaki her gateway, bir <term>mcp</term> sunucusunun önündeki bir ödeme kapısıdır: ajanın ona çağrı başına öder. Fiyatlar ve kontroller, bu sayfayı açtığında canlı olarak okunur.",
  },

  networks: {
    testnet: "Casper test ağı",
    mainnet: "Casper ana ağı",
  },
  tokens: {
    wcsprTestnet: "Wrapped CSPR (resmî, test ağı)",
    wcsprMainnet: "Wrapped CSPR (resmî)",
    cx402: "CX402 (CasCet test token'ı)",
    cx402Note: "CasCet'in kendi test token'ı. Değeri yoktur ve yalnızca test ağında bulunur.",
  },

  gatewayNames: {
    "public-test-gateway": "CasCet herkese açık test gateway'i",
  },

  status: {
    passing: "kontrol geçti",
    median: "ortanca yanıt süresi",
    facts: "Gateway {version} · x402 sürümü {x402}",
    seeChecks: "Kontrolleri tek tek gör",
  },

  testnet: {
    heading: "{network} <em>· değeri olmayan test token'ları</em>",
    empty: "Şu an listelenmiş bir test ağı gateway'i yok.",
  },
  mainnet: {
    heading: "{network} · henüz açılmadı",
    body: "Henüz ana ağ gateway'i yok. Tasarım ortaklarının araçları, ana ağda ödeme almaya başladıklarında burada görünecek.",
    sellHere: "Araçlarını burada sat",
  },

  card: {
    runBy: "İşleten: {operator} · Ağ: {network}",
    endpoint: "MCP adresi",
    copyEndpoint: "MCP adresi",
    facts: {
      network: "Ağ",
      tokens: "Token'lar",
      settle: "Kesinleşme süresi",
      settleValue: "{min}–{max} sn",
      settleNote:
        "Ücretli bir çağrı, ödeme Casper'da kesinleşirken birkaç saniye daha sürer: test ağı denemelerimizde {min} ile {max} saniye arası.",
      payTo: "Ödeme alan",
      payToNote: "Satıcının kendi hesabı: her ödeme doğrudan ona gider. Kurulum bu hesabı ajanının izin verilen satıcılar listesine ekler.",
      copyPayTo: "satıcı hesabı",
    },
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
    details: {
      toggle: "{tool}: 402 yanıtının istediği ödeme",
      title: "402 yanıtının istediği ödeme",
      route: "Uç nokta",
      raw: "ham birim",
      decimals: "{decimals} ondalık",
    },
  },

  toolDescriptions: {
    get_cspr_market_data: "ABD doları cinsinden canlı CSPR fiyatı; 24 saatlik hacim ve fiyat değişimiyle",
    get_rwa_price: "Token'laştırılmış altının (PAXG) ya da ABD hazine tahvillerinin (OUSG) fiyatı",
    get_defi_yields: "Casper'daki getiriler: yerel staking ve likit staking (stCSPR)",
  },

  checks: {
    title: "Canlı kontroller, <em>şu an</em>",
    lead: "Bu sitenin gateway'e gönderdiği beş istek. Birini seç; ne sorduğunu ve ne yanıt geldiğini gör.",
    listLabel: "Beş kontrol",
    loading: "Gateway kontrol ediliyor…",
    failedLoad: "Canlı kontroller şu an yüklenemedi.",
    checkedAt: "Kontrol saati: {time}",
    refresh: "Yeniden kontrol et",
    responseSr: "Yanıt süresi:",
    none: "yok",
    request: "İstek",
    result: "Son sonuç",
    noResult: "Henüz sonuç yok.",
    json: "Aynı rapor JSON olarak:",
    states: {
      up: "geçti",
      degraded: "uyarı",
      down: "başarısız",
      skipped: "kontrol edilmedi",
      pending: "kontrol ediliyor",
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
      timing: "Kontroller bu siteden en fazla {ttl} çalışır. Bu sayfa açık kaldığı sürece {poll} yeniden sorar.",
      everyMinute: "dakikada bir",
      everySeconds: "{seconds} saniyede bir",
      noHistory: "Geçmiş tutulmaz: dünü değil, şu anki durumu görürsün.",
      noPayment:
        "Hiçbir kontrol bir araca ödeme yapmaz ya da bir aracı çalıştırmaz. Ödeme duvarı kontrolü ödemesiz bir çağrı gönderir ve reddedilmesini bekler.",
    },
  },

  checkYourself: {
    title: "Kendin <em>kontrol et</em>",
    lead: "Aynı istekleri kendi terminalinden gönder. Tek ihtiyacın curl.",
    tabsLabel: "İstekler",
    list: {
      tab: "Araçları listele",
      copyLabel: "fiyat listesi komutu",
      comment: '# Fiyatlar ham birimle yazılır: "amount": "{raw}", {amount} {symbol} demektir.',
      commentPlain: "# Her ücretli aracı ve fiyatını ham birimle yazdırır.",
    },
    unpaid: {
      tab: "402'yi gör",
      copyLabel: "ödemesiz çağrı komutu",
      comment: "# 402 Payment Required: araç fiyatını bildirir ve ödenmeyi bekler.",
    },
  },
};
