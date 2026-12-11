import type { HomeDictionary } from "../en/home";

/** Ana sayfa metinleri (Türkçe, "sen" diliyle). Kurallar için lib/i18n/en/home.ts dosyasına bak. */
export const home: HomeDictionary = {
  meta: {
    title: "CasCet · Ajan ödemeleri, kontrol altında",
    description:
      "Yapay zekâ ajanın kullandığı araçların ücretini ödesin, limitleri sen belirle. Bugün Casper test ağında çalışıyor; ana ağ henüz açılmadı.",
  },
  heading: "Yapay zekâ ajanın ödeme yapsın, <em>kontrol sende kalsın.</em>",

  hero: {
    lead: "Ajanın ihtiyaç duyduğu araçların ücretini azar azar öder, asla izin verdiğinden fazlasını değil.",
    sell: "Araçlarını sat",
    credentialsSr: "Başarılar:",
    skip: "Girişi geç",
  },

  intro: {
    beat2: "Peki bir ajana <em>cüzdanını</em> verir miydin?",
    beat3Kicker: "Ajan ödemeleri, kontrol altında",
  },

  how: {
    title: "Üç adım. <em>Kontrol hep sende.</em>",
    lead: "Limitleri bir kez belirlersin. CasCet her ödemeyi onlara göre kontrol eder.",
    tagYou: "Sen",
    tagAgent: "Ajanın",
    steps: {
      limits: { title: "Limitlerini belirle", body: "Ajanının kime ve ne kadar ödeyebileceğini seç." },
      ask: { title: "Ajanın ücretli bir araç bulur", body: "Bazı araçlar her kullanımda birkaç sent alır." },
      check: { title: "CasCet kontrol eder, sonra öder", body: "Fiyat limitlerine uyuyorsa öder. Uymuyorsa hiçbir şey ödenmez." },
    },
  },

  limits: {
    title: "Dört limit, <em>her ödemeden önce</em> kontrol edilir",
    lead: "Bir limiti değiştir, sonra bir çağrı yap ve ne olduğunu izle.",
    items: {
      payTo: { title: "Kime ödeyebilir", body: "Yalnızca seçtiğin satıcılara." },
      assets: { title: "Hangi token", body: "Yalnızca seçtiğin token'larla." },
      perCall: { title: "Çağrı başına en fazla", body: "Tek bir çağrının en fazla tutarı." },
      perSession: { title: "Oturum başına en fazla", body: "Toplamda en fazla ne kadar harcayabileceği." },
    },
  },

  sellers: {
    title: "Araçlarını yapay zekâ ajanlarına sat",
    lead: "Her araca bir fiyat koy, bir ajan onu her kullandığında ödemeni al.",
    howSelling: "Satış nasıl işler",
    points: {
      code: { title: "Kod değişikliği yok", body: "Araçların olduğu gibi kalır." },
      price: { title: "Fiyatı sen belirlersin, dolar olarak", body: "Her çağrının ne kadar tutacağını sen seçersin." },
      paid: { title: "Ödeme doğrudan sana", body: "CasCet parayı hiçbir zaman tutmaz." },
    },
    partners: {
      title: "Üç tasarım ortağı arıyoruz.",
      body: "Kurulumda ve fiyatlarını belirlemede sana yardım ederiz.",
    },
  },

  faq: {
    title: "Sorular",
    more: "Tüm ayarlarla birlikte daha fazla yanıt <link>dokümanlarda</link>.",
    items: {
      spendMore: {
        q: "Ajanım izin verdiğimden fazlasını harcayabilir mi?",
        a: "Hayır: CasCet, limitlerinden birine uymayan her ödemeyi engeller. Ajanının cüzdanında yalnızca harcamaya razı olduğun kadarını tut.",
      },
      code: {
        q: "Kod yazmam gerekiyor mu?",
        a: "Hayır. Kurulum sayfası, yapay zekâ uygulamana kopyalayacağın tek bir satır verir.",
      },
      agents: {
        q: "Hangi yapay zekâ uygulamalarıyla çalışır?",
        a: "Claude Code, Claude Desktop, Cursor ve dış araç kullanabilen diğer uygulamalarla.",
      },
      payWith: {
        q: "Ajanım ne ile ödeme yapar?",
        a: "Bugün Casper test ağındaki test token'larıyla. Bunların değeri yoktur; ana ağ da henüz açılmadı.",
      },
      fee: {
        q: "CasCet paramı tutar mı?",
        a: "Hayır. Her ödeme doğrudan ajanından satıcıya gider; pilot süresince ücret alınmaz.",
      },
    },
  },

  closing: {
    title: "Ajanına cüzdanını değil, <em>bir bütçe ver.</em>",
    body: "<term>testnet|Casper test ağında</term> dene; oradaki token'ların değeri yoktur. Ana ağ henüz açılmadı.",
    readCode: "Kodu incele",
    follow: "Gelişmeleri takip et",
    xLabel: "X'te CasCet",
    githubLabel: "GitHub'da CasCet",
  },
};
