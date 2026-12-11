import type { FlowDictionary } from "../en/flow";

/** Ana sayfadaki ödeme akışı şeması (components/pages/home/flow, #how-it-works bölümü), "sen" diliyle. */
export const flow: FlowDictionary = {
  label: "Ücretli bir araç çağrısının yolu",
  controls: {
    label: "Bir çağrı göster",
    paid: "Ödenen çağrı",
    refused: "Reddedilen çağrı",
  },
  nodes: {
    agent: {
      label: "Ajanın",
      note: "Claude Code, Cursor ya da herhangi bir MCP istemcisi. Bir aracı çağırır ve karşılığında bir fiyat alır.",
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
    casper: {
      note: "Her ödeme saniyeler içinde Casper'da kesinleşir. Ağ ücretini facilitator öder.",
    },
  },
  limits: {
    payTo: "Kime öder",
    asset: "Hangi token",
    perCall: "Çağrı başına",
    perSession: "Oturum başına",
  },
  outcome: {
    paid: "Ödendi. Satıcı yanıt verir, ödeme Casper'da kesinleşir.",
    refused: "Çağrı başına limitine takıldı. Hiçbir şey imzalanmadı.",
  },
};
