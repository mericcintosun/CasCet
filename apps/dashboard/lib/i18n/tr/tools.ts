import type { ToolsDictionary } from "../en/tools";

/** /tools metinleri (Türkçe). Tip İngilizce dosyadan gelir: eksik ya da fazla bir anahtar typecheck'i bozar. */
export const tools: ToolsDictionary = {
  meta: {
    title: "Yapay zekâ ajanları için ücretli araçlar",
    description:
      "Yapay zekâ ajanının CasCet ile kullanabileceği ücretli araçlar: canlı fiyatlar ve canlı durum. Bugün Casper test ağında çalışıyor.",
  },

  header: {
    title: "Yapay zekâ ajanının kullanabileceği ücretli araçlar",
    lead: "Ajanın bu araçları her kullanışında küçük bir ücret öder. Fiyatlar ve durum canlı gösterilir.",
  },

  networks: {
    testnet: "Casper test ağı",
    mainnet: "Casper ana ağı",
  },

  gatewayNames: {
    "public-test-gateway": "CasCet herkese açık test gateway'i",
  },

  status: {
    words: {
      checking: "Kontrol ediliyor",
      unavailable: "Bilinmiyor",
      operational: "Çevrimiçi",
      degraded: "Kısmen çevrimiçi",
      down: "Çevrimdışı",
    },
    lines: {
      checking: "Araçlar şimdi kontrol ediliyor…",
      unavailable: "Araçları şu an kontrol edemedik.",
      operational: "Tüm araçlar çalışıyor ve ödeme alıyor.",
      degraded: "Araçlar çalışıyor ama bir sorun var.",
      down: "Araçlar şu an ödeme almıyor.",
    },
    checkedAt: "Son kontrol: {time}",
    refresh: "Yeniden kontrol et",
  },

  testnet: {
    heading: "{network} <em>· değeri olmayan test token'ları</em>",
    empty: "Şu an listelenmiş bir test ağı aracı yok.",
  },
  mainnet: {
    heading: "{network} · henüz açılmadı",
    body: "Henüz gerçek ödeme alan bir araç yok. Ana ağ araçları açıldığında burada listelenecek.",
    sellHere: "Araçlarını burada sat",
  },

  card: {
    runBy: "İşleten: {operator} · {network}",
    tableCaption: "{gateway}: ücretli araçlar, çağrı başına fiyat ve durum",
    colTool: "Araç",
    colPrice: "Çağrı başına fiyat",
    colStatus: "Durum",
    priceSr: "Çağrı başına fiyat:",
    online: "Çevrimiçi",
    offline: "Çevrimdışı",
    unavailable: "Henüz fiyat yok",
    notOffered: "Şu an sunulmuyor",
    unread: "Fiyatlar şu an okunamadı. Gateway yanıt verince geri gelir.",
    addToAgent: "Ajanıma ekle",
  },

  toolNames: {
    get_cspr_market_data: "CSPR piyasa verisi",
    get_rwa_price: "Altın ve tahvil fiyatları",
    get_defi_yields: "Casper staking getirileri",
  },

  toolDescriptions: {
    get_cspr_market_data: "ABD doları cinsinden canlı CSPR fiyatı ve 24 saatlik değişimi.",
    get_rwa_price: "Tokenlaştırılmış altının ya da ABD hazine tahvillerinin canlı fiyatı.",
    get_defi_yields: "Casper'da CSPR stake ederek ne kazanabileceğin.",
  },

  setup: {
    toggle: "Kurulum ayrıntılarını göster",
    lead: "Geliştiriciler için: sunucu adresi, kendin çalıştırabileceğin iki istek ve neleri kontrol ettiğimiz.",
    address: "Yapay zekâ uygulaman için sunucu adresi",
    copyAddress: "sunucu adresi",
    commandsTitle: "Terminalden dene",
    tabsLabel: "İstekler",
    list: {
      tab: "Araçları listele",
      copyLabel: "fiyat listesi komutu",
      comment: "# Her ücretli aracı ve fiyatını yazdırır.",
    },
    unpaid: {
      tab: "Ödemeden çağır",
      copyLabel: "ödemesiz çağrı komutu",
      comment: "# 402: önce ödeme yap. Araç ödemeyi bekler.",
    },
    checksTitle: "Neleri kontrol ediyoruz",
    states: {
      up: "Tamam",
      degraded: "Uyarı",
      down: "Başarısız",
      skipped: "Kontrol edilmedi",
      pending: "Kontrol ediliyor",
    },
    checks: {
      discovery: { label: "Araç listesi", meaning: "Ajanlar araçları ve fiyatlarını bulabiliyor." },
      mcp: { label: "Bağlantı", meaning: "Claude Code ya da Cursor gibi yapay zekâ uygulamaları bağlanabiliyor." },
      paywall: { label: "Ödeme adımı", meaning: "Ödemesiz bir çağrıdan önce ödeme isteniyor." },
      upstream: { label: "Araç sunucusu", meaning: "Gateway'in arkasındaki araçlar yanıt veriyor." },
      feePayer: { label: "Ağ ücretleri", meaning: "Her ödemenin ağ ücretini karşılayacak kadar CSPR var." },
    },
  },
};
