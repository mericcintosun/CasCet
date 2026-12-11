import type { CommonDictionary } from "../en/common";

/** Ortak metinler (Türkçe). Tip İngilizce dosyadan gelir: eksik ya da fazla bir anahtar typecheck'i bozar. */
export const common: CommonDictionary = {
  meta: {
    title: "CasCet · Ajan ödemeleri kontrolünde",
    description:
      "CasCet, yapay zekâ ajanlarının Casper'daki MCP araçlarına x402 ile çağrı başına ödeme yapmasını sağlar. Harcama limitlerini sen belirlersin: hangi satıcıya, hangi token'la, çağrı başına ve oturum başına ne kadar.",
    shareDescription: "Yapay zekâ ajanın ödeme yapsın, kontrol sende kalsın. Casper'da çağrı başına ücretli MCP araçları, x402 ile ve senin koyduğun limitlerle.",
    shareImageAlt: "CasCet: yapay zekâ ajanın ödeme yapsın, kontrol sende kalsın",
  },

  nav: {
    label: "Ana menü",
    homeLabel: "CasCet ana sayfa",
    product: "Ürün",
    items: {
      howItWorks: { title: "Nasıl çalışır", body: "Tek bir ödemeyi ajanından ücretli araca kadar izle." },
      playground: { title: "Limit deneme alanı", body: "Dört limiti ayarla, sonra simüle edilen bir ajanın onlara takılmasını izle." },
      tools: { title: "Ücretli araçlar", body: "Herkese açık test gateway'inin canlı fiyatları ve kontrolleri." },
    },
    featured: "Ajanının kime, hangi token'la, çağrı ve oturum başına ne kadar ödeyeceğini sen seç.",
    sell: "Araçlarını sat",
    docs: "Belgeler",
    github: "GitHub",
    githubLabel: "GitHub'da CasCet (yeni sekmede açılır)",
  },

  cta: {
    setLimits: "Ajanının limitlerini belirle",
    setLimitsShort: "Limitleri belirle",
  },

  palette: {
    title: "Sitede ara",
    description: "Bir sayfaya ya da bölüme git veya bir işlem çalıştır. Ok tuşlarıyla gezin, Enter ile aç.",
    placeholder: "Sayfa, bölüm ya da işlem ara…",
    empty: "“{query}” ile eşleşen bir şey yok.",
    groups: {
      pages: "Git",
      sections: "Bu sayfada",
      actions: "İşlemler",
      elsewhere: "Başka yerlerde",
    },
    pages: {
      home: "Ana sayfa",
      connect: "Ajanının limitlerini belirle",
      tools: "Ücretli araçlar",
      sell: "Araçlarını sat",
    },
    sections: {
      howItWorks: "Nasıl çalışır",
      limits: "Limit deneme alanı",
      tryIt: "Test ağında dene",
      sellers: "Satıcılar için",
      faq: "Sorular",
      setup: "Kurulum",
      testnet: "Test ağındaki gateway'ler",
      publicTestGateway: "Herkese açık test gateway'i",
      mainnet: "Ana ağ",
      howSellingWorks: "Satış nasıl işler",
      apply: "Tasarım ortakları",
      doItYourself: "Kendin yap",
    },
    actions: {
      language: "Dili değiştir: {language}",
      theme: {
        light: "Açık temayı kullan",
        dark: "Koyu temayı kullan",
        system: "Sistem temasını izle",
      },
      copyMcp: "Test gateway'inin MCP adresini kopyala",
      copied: "MCP adresi kopyalandı",
    },
    elsewhere: {
      docs: "Belgeler (İngilizce)",
      github: "GitHub'da kaynak kod",
      npm: "npm'de @cascet/cli",
      x: "X'te {handle}",
    },
    current: "Şu anki",
    hints: {
      move: "gezin",
      open: "aç",
      close: "kapat",
    },
  },

  facts: {
    tagline: "Ajan ödemeleri kontrolünde",
    feeLine: "Pilot süresince ücret yok: ödemeler doğrudan alıcıdan satıcıya gider.",
    securityLine: "İç güvenlik incelemeleri yapıldı; bağımsız bir denetim yapılmadı",
    testToken: "CX402 (CasCet'in test token'ı)",
    csprUsdLine: "csprUSD hâlâ geliştiriliyor; ana ağ için kesinleşmiş bir çıkış tarihi ya da takvimi yok.",
    partners: "Üç tasarım ortağı arıyoruz.",
    becomePartner: "Tasarım ortağımız ol",
    replyTime: "İki iş günü içinde yanıt veriyoruz.",
    requestTestTokens: "Test token'ı iste",
    testTokensNote: "Form İngilizce. Ekipten biri sana az miktarda test token'ı elle gönderir.",
    cohort: "Casper Forward · 1. Dönem",
    buildathon: "Casper Agentic Buildathon 2026'da ikincilik",
  },

  footer: {
    blurb: "Casper'da ücretli MCP araçları; onları satın alan yapay zekâ ajanları için de harcama limitleri.",
    navLabel: "Alt menü",
    titles: {
      product: "Ürün",
      developers: "Geliştiriciler",
      contact: "İletişim",
    },
    developers: {
      docs: "Belgeler (İngilizce)",
      npm: "npm'de @cascet/cli",
      spec: "x402-MCP belirtimi (İngilizce)",
      releaseNotes: "Sürüm notları v{version}",
      security: "Güvenlik politikası",
    },
    contact: {
      x: "X'te {handle}",
      issues: "GitHub'da soru ve sorunlar",
      securityReports: "Güvenlik açıklarını <link>SECURITY.md</link> dosyasında anlatıldığı gibi gizlice bildir",
    },
    socialLabel: "CasCet başka nerede",
    credentialsLabel: "Başarılar",
    license: "Apache-2.0 · Casper üzerinde geliştirildi",
    preferencesLabel: "Site tercihleri",
  },

  ui: {
    skipToContent: "İçeriğe geç",
    languageSwitch: { label: "Dil" },
    menu: { label: "Menü" },
    theme: {
      label: "Tema: {current} (sonraki: {next})",
      announce: "Tema: {current}",
      light: "açık",
      dark: "koyu",
      system: "sistem",
      systemResolved: "sistem ({resolved})",
      choice: {
        label: "Tema",
        light: "Açık",
        dark: "Koyu",
        system: "Sistem",
      },
    },
    search: {
      text: "Ara",
      label: "Sitede ara",
    },
    newTab: "(yeni sekmede açılır)",
    close: "Kapat",
    replay: "Tekrar oynat",
    copy: {
      label: "Kopyala: {what}",
      unavailable: "Kopyalanamıyor: {what}",
      copied: "Kopyalandı: {what}",
      blocked: "Kopyalama engellendi; metni seçip kendin kopyala",
    },
    gatewayStatus: {
      checking: "Kontrol ediliyor",
      unavailable: "Durum alınamadı",
      operational: "Canlı",
      degraded: "Yavaşladı",
      down: "Çalışmıyor",
      checkedAt: "kontrol: {time}",
    },
    notFound: {
      title: "Sayfa bulunamadı",
      body: "Bu adreste bir sayfa yok. Site sadeleşirken taşınmış olabilir.",
      home: "Ana sayfaya dön",
      tools: "Ücretli araçlara bak",
    },
    error: {
      title: "Bir şeyler ters gitti",
      body: "Bu sayfa yüklenemedi. Tekrar dene; sorun sürerse bize GitHub'dan yaz.",
      retry: "Tekrar dene",
      home: "Ana sayfaya dön",
      digest: "Hata kodu: {digest}",
    },
  },
};
