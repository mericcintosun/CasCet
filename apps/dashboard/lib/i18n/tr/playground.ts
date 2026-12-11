import type { PlaygroundDictionary } from "../en/playground";

/** Ana sayfadaki limit deneme alanı (components/pages/home/playground), "sen" diliyle ve sade sözcüklerle. */
export const playground: PlaygroundDictionary = {
  label: "Limit deneme alanı",
  simulation: "Simülasyon · para hareket etmez",
  reset: "Sıfırla",

  limits: {
    title: "Limitlerin",
    switchLabel: "“{limit}” kontrol edilsin",
    off: {
      payTo: "Kapalı: her satıcıya öder.",
      assets: "Kapalı: her token'la öder.",
      perCall: "Kapalı: hiçbir fiyat fazla sayılmaz.",
      perSession: "Kapalı: toplam limit yok.",
    },
    emptyList: "Hiçbiri seçili değil: her çağrı engellenir.",
    unit: "token",
    fieldLabel: "{limit}, {unit} cinsinden",
    invalidAmount: "Sıfırdan büyük bir miktar gir.",
  },

  sellers: {
    data: "Veri araçları",
    research: "Araştırma masası",
    lookalike: "Taklitçi",
  },

  tokens: {
    wcspr: "WCSPR",
    cx402: "test token",
  },

  tools: {
    get_cspr_market_data: "CSPR fiyatı",
    get_rwa_price: "Altın fiyatı",
    get_defi_yields: "Staking getirileri",
    deep_research_report: "Araştırma raporu",
  },

  track: {
    agent: "Ajanın",
    tool: "Ücretli araç",
  },

  session: {
    title: "Ajanın (simülasyon)",
    callsTitle: "Bir çağrı yap",
    callLabel: "{seller} satıcısından {tool} çağır, {price}",
    logTitle: "Ne oldu",
    logEmpty: "Henüz çağrı yok. Yukarıdan bir tane yap.",
    paid: "{price} ödendi",
    blocked: {
      payTo: "Engellendi: izin verdiğin bir satıcı değil",
      assets: "Engellendi: izin verdiğin bir token değil",
      perCall: "Engellendi: çağrı başına limitini aşıyor",
      perSession: "Engellendi: oturum limitine ulaşıldı",
    },
    budgetTitle: "Bu oturumda kalan",
    budgetLeft: "{total} içinden {left} kaldı",
    budgetOff: "Oturum limiti yok",
    spent: "{amount} harcandı",
    newSession: "Yeni oturum",
  },
};
