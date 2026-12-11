import type { CommonDictionary } from "../en/common";

/** Ortak metinler (Türkçe). Tip İngilizce dosyadan gelir: eksik ya da fazla bir anahtar typecheck'i bozar. */
export const common: CommonDictionary = {
  meta: {
    title: "CasCet · Ajan ödemeleri, kontrol altında",
    description:
      "CasCet, yapay zekâ ajanının araçlara çağrı başına ödeme yapmasını sağlar. Limitleri sen koyarsın: kime ödeyebilir, hangi token'la, çağrı ve oturum başına en fazla ne kadar. Bugün Casper test ağında çalışıyor.",
    shareDescription: "Yapay zekâ ajanın ödeme yapsın, kontrol sende kalsın. Casper'da çağrı başına ücretli araçlar, senin koyduğun limitlerle.",
    shareImageAlt: "CasCet: yapay zekâ ajanın ödeme yapsın, kontrol sende kalsın",
  },

  nav: {
    label: "Ana menü",
    homeLabel: "CasCet ana sayfa",
    product: "Ürün",
    items: {
      howItWorks: { title: "Nasıl çalışır", body: "Bir ödemenin ajanından araca nasıl gittiğini gör." },
      playground: { title: "Limit deneme alanı", body: "Dört limiti simüle edilen bir ajanda dene." },
      tools: { title: "Ücretli araçlar", body: "Ajanının ödeme yapabileceği araçlar ve dolar fiyatları." },
    },
    featured: "Kime, hangi token'la ve en fazla ne kadar ödeyeceğini sen seç.",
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
    description: "Bir sayfaya ya da bölüme git veya dili ya da temayı değiştir. Ok tuşlarıyla gezin, Enter ile aç.",
    placeholder: "Sayfa ya da bölüm ara…",
    empty: "“{query}” ile eşleşen bir şey yok.",
    groups: {
      pages: "Git",
      sections: "Bu sayfada",
      actions: "Dil ve tema",
      elsewhere: "Bağlantılar",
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
      tryIt: "Dene",
      sellers: "Satıcılar için",
      faq: "Sorular",
      setup: "Kurulumun",
      testnet: "Test ağındaki araçlar",
      publicTestGateway: "CasCet'in test araçları",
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
    },
    elsewhere: {
      docs: "Belgeler (İngilizce)",
      github: "GitHub'da CasCet",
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
    tagline: "Ajan ödemeleri, kontrol altında",
    feeLine: "Pilot süresince ücret yok: ödemeler doğrudan alıcıdan satıcıya gider.",
    securityLine: "İç güvenlik incelemeleri yapıldı; bağımsız bir denetim yapılmadı",
    testToken: "CX402 (CasCet test token'ı)",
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
    blurb: "Yapay zekâ ajanın araçlar için ödeme yapsın, limitleri sen koy.",
    navLabel: "Alt menü",
    titles: {
      pages: "Sayfalar",
      links: "Bağlantılar",
    },
    x: "X'te {handle}",
    socialLabel: "CasCet başka nerede",
    credentialsLabel: "Başarılar",
    license: "Açık kaynak · Casper üzerinde geliştirildi",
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
      degraded: "Sorunlu",
      down: "Çalışmıyor",
      checkedAt: "kontrol: {time}",
    },
    notFound: {
      title: "Sayfa bulunamadı",
      body: "Bu adreste bir sayfa yok.",
      home: "Ana sayfaya dön",
      tools: "Ücretli araçlara bak",
    },
    error: {
      title: "Bir şeyler ters gitti",
      body: "Bu sayfa yüklenemedi. Lütfen tekrar dene.",
      retry: "Tekrar dene",
      home: "Ana sayfaya dön",
    },
  },
};
