import type { PlaygroundDictionary } from "../en/playground";

/** Ana sayfadaki limit deneme alanı (components/pages/home/playground), "sen" diliyle ve sade sözcüklerle. */
export const playground: PlaygroundDictionary = {
  label: "Limit deneme alanı",
  simulation: "Simülasyon · para hareket etmez",
  startOver: "Baştan başla",

  limits: {
    title: "Limitlerin",
    emptyList: "Hiçbiri seçili değil: her çağrı engellenir.",
  },

  sellers: {
    data: "Veri araçları",
    research: "Araştırma masası",
    unknown: "Bilinmeyen satıcı",
  },

  tokens: {
    wcspr: "WCSPR",
    other: "Başka bir token",
  },

  tools: {
    cspr: "CSPR fiyatı",
    gold: "Altın fiyatı",
    yields: "Staking getirileri",
    report: "Araştırma raporu",
  },

  track: {
    agent: "Ajanın",
    tool: "Ücretli araç",
  },

  session: {
    title: "Ajanın",
    callsTitle: "Bir çağrı yap",
    callLabel: "{tool} aracını çağır. Satıcı: {seller}. Fiyat: {price}, {token} ile ödenir",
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
    budgetLeft: "{left} / {total}",
  },
};
