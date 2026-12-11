import type { PlaygroundDictionary } from "../en/playground";

/** Ana sayfadaki limit deneme alanı (components/pages/home/playground), "sen" diliyle. */
export const playground: PlaygroundDictionary = {
  label: "Limit deneme alanı",
  simulation: "Simülasyon · ödeme yapılmaz",
  fidelity: "Gerçek köprünün dört kontrolü: aynı sırayla, aynı ret metniyle.",
  reset: "Limitleri sıfırla",

  limits: {
    title: "Limitlerin",
    switchLabel: "“{limit}” kontrol edilsin",
    off: {
      payTo: "Kapalı: köprü her satıcıya öder.",
      assets: "Kapalı: köprü her token'la öder.",
      perCall: "Kapalı: tek bir çağrı için hiçbir fiyat fazla sayılmaz.",
      perSession: "Kapalı: oturum toplamının bir üst sınırı yok.",
    },
    emptyList: "Hiçbiri seçili değil: her çağrı reddedilir.",
    unit: "token",
    fieldLabel: "{limit}, {unit} cinsinden",
    invalidAmount: "Sıfırdan büyük bir miktar gir.",
  },

  sellers: {
    data: "Veri araçları",
    research: "Araştırma masası",
    lookalike: "Taklitçi",
  },

  track: {
    agent: "Ajanın",
    bridge: "CasCet köprüsü",
    tool: "Ücretli araç",
  },

  session: {
    title: "Ajan oturumu (simülasyon)",
    callsTitle: "Bir çağrı yap",
    callLabel: "{seller} satıcısından {tool} aracını {price} karşılığında çağır",
    logTitle: "Köprünün kararları",
    logEmpty: "Henüz çağrı yok. Bir tane yap, köprünün nasıl karar verdiğini gör.",
    paid: "{price} ödendi",
    refused: "“{limit}” limitine takıldı",
    budgetTitle: "Oturum bütçesi",
    budgetHint: "Token başına kalan",
    budgetLeft: "{total} içinden {left} kaldı",
    budgetOff: "Oturum sınırı yok",
    spent: "{amount} harcandı",
    newSession: "Yeni oturum başlat",
  },

  prices: {
    live: "Test araçlarının fiyatları, herkese açık test gateway'inden {time} itibarıyla okundu.",
    fallback: "Test araçlarının son kontroldeki fiyatları: gateway şu anda okunamadı.",
  },
};
