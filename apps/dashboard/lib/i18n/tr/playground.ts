import type { PlaygroundDictionary } from "../en/playground";

/** Ana sayfadaki limit deneme alanı (components/pages/home/playground), "sen" diliyle. */
export const playground: PlaygroundDictionary = {
  label: "Limit deneme alanı",
  simulation: "Simülasyon · ödeme yapılmaz",

  limits: {
    title: "Senin limitlerin",
    switchLabel: "“{limit}” kontrol edilsin",
    off: {
      payTo: "Kapalı: köprü her satıcıya öder.",
      assets: "Kapalı: köprü her token'la öder.",
      perCall: "Kapalı: tek bir çağrı için hiçbir fiyat fazla sayılmaz.",
      perSession: "Kapalı: oturum toplamının bir üst sınırı yok.",
    },
    emptyList: "Hiçbiri seçili değil: her çağrı reddedilir.",
    unit: "token",
    invalidAmount: "Sıfırdan büyük bir miktar gir.",
  },

  sellers: {
    data: "Veri araçları",
    research: "Araştırma masası",
    lookalike: "Taklitçi",
  },

  session: {
    title: "Ajan oturumu (simülasyon)",
    callsTitle: "Bir çağrı yap",
    call: "{tool} · {price}",
    seller: "Satıcı: {seller}",
    callLabel: "{seller} satıcısından {tool} aracını {price} karşılığında çağır",
    logTitle: "Köprünün kararları",
    logEmpty: "Henüz çağrı yok. Bir tane yap, köprünün nasıl karar verdiğini gör.",
    paid: "{price} ödendi",
    refused: "“{limit}” limitine takıldı",
    budgetTitle: "Oturum bütçesi",
    budgetLeft: "{total} bütçeden {left} kaldı",
    budgetOff: "Oturum sınırı yok",
    newSession: "Yeni oturum başlat",
    reset: "Limitleri sıfırla",
  },

  prices: {
    live: "Test araçlarının fiyatları, herkese açık test gateway'inden {time} itibarıyla okundu.",
    fallback: "Test araçlarının son kontroldeki fiyatları: gateway şu anda okunamadı.",
  },
};
