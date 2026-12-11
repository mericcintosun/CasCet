import type { FlowDictionary } from "../en/flow";

/** Ana sayfadaki ödeme akışı şeması (components/pages/home/flow, #how-it-works bölümü), sade ve "sen" diliyle. */
export const flow: FlowDictionary = {
  label: "Ücretli bir çağrı nasıl işler",
  stepsLabel: "Üç adım",
  hint: "Ne işe yaradığını görmek için herhangi bir parçaya dokun ya da üzerine gel.",
  controls: {
    label: "Bir çağrı göster",
    paid: "Ödenen çağrı",
    refused: "Engellenen çağrı",
    pause: "Duraklat",
    play: "Oynat",
  },
  nodes: {
    agent: {
      label: "Yapay zekâ ajanın",
      note: "Araçları her zamanki gibi kullanır. Bazıları kullanım başına biraz ücret ister.",
    },
    cascet: {
      note: "Senin bilgisayarında çalışır ve ödemeden önce her fiyatı limitlerinle karşılaştırır.",
    },
    tool: {
      label: "Ücretli araç",
      note: "Başka birinin çalıştırdığı, kullanım başına küçük bir ücret alan bir araç.",
    },
    casper: {
      label: "Casper test ağı",
      note: "Her ödeme burada, herkese açık olarak kaydedilir. Şimdilik bu bir test ağı; ana ağ henüz açılmadı.",
    },
  },
  limits: {
    payTo: "Kime ödeyebilir",
    asset: "Hangi token",
    perCall: "Çağrı başına en fazla",
    perSession: "Oturum başına en fazla",
  },
  check: {
    waiting: "henüz kontrol edilmedi",
    pass: "uygun",
    fail: "engellendi",
    skip: "kontrol edilmedi",
  },
  outcome: {
    paid: "Ödendi. Araç yanıt verir, ödeme Casper'a kaydedilir.",
    refused: "Engellendi: çağrı başına limitini aşıyor. Hiçbir şey ödenmedi.",
  },
};
