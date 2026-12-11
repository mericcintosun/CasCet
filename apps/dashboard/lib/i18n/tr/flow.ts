import type { FlowDictionary } from "../en/flow";

/** Ana sayfadaki ödeme akışı şeması (components/pages/home/flow, #how-it-works bölümü), "sen" diliyle. */
export const flow: FlowDictionary = {
  label: "Ücretli bir araç çağrısının yolu",
  stepsLabel: "Ücretli bir çağrının üç adımı",
  hint: "Ne işe yaradığını görmek için herhangi bir parçanın üzerine gel, dokun ya da Tab ile seç.",
  controls: {
    label: "Bir çağrı göster",
    paid: "Ödenen çağrı",
    refused: "Reddedilen çağrı",
    pause: "Duraklat",
    play: "Oynat",
  },
  nodes: {
    agent: {
      label: "Ajanın",
      note: "Claude Code, Cursor ya da herhangi bir MCP istemcisi. Ücretli bir aracı, diğer araçları çağırdığı gibi çağırır.",
    },
    bridge: {
      label: "CasCet köprüsü",
      note: "Bilgisayarında çalışır. Fiyatı dört limitinle karşılaştırır ve yalnızca uyanı imzalar.",
    },
    gateway: {
      label: "Ödeme kapısı",
      note: "Satıcının araçlarının önünde durur. Fiyatı bildirir, ödeme yapılınca çağrıyı geçirir.",
    },
    seller: {
      label: "Satıcı",
      note: "Ücretli araçları sunan MCP sunucusu. Ödeme doğrudan satıcının hesabına gider.",
    },
    facilitator: {
      label: "Aracı servis",
      note: "İmzalı ödemeyi kontrol eder ve Casper'da kesinleştirir. Ağ ücretini o öder, parayı hiçbir zaman tutmaz.",
    },
    casper: {
      note: "Her ödeme saniyeler içinde Casper'da kesinleşir ve herkesin bakabileceği açık bir kayıtta durur.",
    },
  },
  limits: {
    payTo: "Kime öder",
    asset: "Hangi token",
    perCall: "Çağrı başına",
    perSession: "Oturum başına",
  },
  listed: "listende",
  check: {
    waiting: "henüz kontrol edilmedi",
    pass: "geçti",
    fail: "reddedildi",
    skip: "kontrol edilmedi",
  },
  outcome: {
    paid: "Ödendi. Satıcı yanıt verir, ödeme Casper'da kesinleşir.",
    refused: "Çağrı başına limitine takıldı. Hiçbir şey imzalanmadı.",
  },
};
