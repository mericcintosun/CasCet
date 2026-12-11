import type { HomeDictionary } from "../en/home";

/** Ana sayfa metinleri (Türkçe). Kurallar için lib/i18n/en/home.ts dosyasına bak. */
export const home: HomeDictionary = {
  meta: {
    title: "CasCet · Ajan ödemeleri, kontrol altında",
    description:
      "Yapay zekâ ajanın kullandığı araçların ücretini çağrı başına kendisi ödesin, limitleri sen belirle. Casper test ağında canlı; ana ağa geçiş Ocak 2027'de planlanıyor.",
  },
  heading: "Yapay zekâ ajanın ödeme yapsın, <em>kontrol sende kalsın.</em>",

  hero: {
    lead: "CasCet, yapay zekâ ajanın için bir harcama limiti: ajanın ihtiyaç duyduğu araçlar için çağrı başına öder ve asla izin verdiğinden fazlasını harcamaz.",
    sell: "Araçlarını sat",
    note: "Önce Casper test ağında dene. Limitin çalıştığını görmek için hiç token gerekmez.",
    statusSr: "Durum:",
    credentialsSr: "Başarılar:",
  },

  intro: {
    beat2: "Peki bir ajana <em>cüzdanını</em> verir miydin?",
    beat3Kicker: "Ajan ödemeleri, kontrol altında",
  },

  how: {
    eyebrow: "Nasıl çalışır",
    title: "Üç adım. <em>Kontrol hep sende.</em>",
    railLabel: "Üç adım",
    tagYou: "Sen",
    tagAgent: "Ajanın",
    steps: {
      limits: {
        title: "Limitleri belirle",
        body: "Ajanının kime, hangi token'la, çağrı başına ve oturum başına ne kadar ödeyebileceğini seç. Kurulum sayfamız bunu kopyalayacağın tek bir satıra çevirir.",
      },
      ask: {
        title: "Ajanın ücretli bir araç bulur",
        body: "Bazı araçlar her kullanımda küçük bir ücret alır. Bunlar MCP araçlarıdır: MCP, Claude Code ve Cursor gibi uygulamaların dış araçlara bağlanma yoludur. Araç, fiyatını x402 ile bildirir: web üzerinden ödeme için açık bir standart.",
      },
      check: {
        title: "CasCet kontrol eder, sonra öder",
        body: "Bilgisayarındaki küçük bir köprü, fiyatı limitlerinle karşılaştırır. Uygunsa ödeme doğrudan satıcıya gider. Değilse reddedilir ve hiçbir şey ödenmez.",
      },
    },
  },

  limits: {
    eyebrow: "Harcama limitleri",
    title: "Dört limit, <em>her ödemeden önce</em> kontrol edilir",
    lead: "Bir araç para istediğinde köprü önce dört kuralına bakar. Biri bile tutmazsa <strong>hiçbir şey imzalamaz</strong>; ajanın fatura yerine bir hata alır.",
    items: {
      payTo: { title: "Kime ödeyebilir", body: "Yalnızca listendeki satıcı hesaplarına. Başka herkes reddedilir." },
      assets: { title: "Hangi token'la", body: "Yalnızca listendeki token'larla. Başka bir token reddedilir." },
      perCall: { title: "Çağrı başına ne kadar", body: "Tek bir araç çağrısının en fazla tutarı. Daha yüksek bir fiyat reddedilir." },
      perSession: {
        title: "Oturum başına ne kadar",
        body: "Köprü çalıştığı sürece ajanının harcayabileceği toplam. Bu tutar dolunca sonraki her ödeme reddedilir.",
      },
    },
    refusal: {
      title: "limitini aşan bir fiyat",
      commentRules: "# kuralların ({raw} = {whole} test WCSPR)",
      commentAsk: "# {tool} {price} test WCSPR istiyor",
      footnote: "Test aracı {cx402} ile de ödeme kabul ediyor. Bu kurallar buna izin vermediği için köprü onu da reddeder.",
    },
    details: {
      trigger: "Bu limitler nerede çalışır, neyi yapamaz?",
      items: {
        where: "Limitler bir sözleşmede değil, bilgisayarındaki köprüde çalışır. <strong>Anahtarı elinde tutan herkes onlara takılmadan imza atabilir.</strong>",
        start: "Sen bilerek birini kapatmadıkça köprü dört limit olmadan başlamaz.",
        session: "Köprü yeniden başlayınca oturum toplamı sıfırlanır.",
        ceiling:
          "Asıl tavan, ajanına verdiğin anahtardaki bakiyedir. Bu yüzden <strong>ona yalnızca harcamayı göze aldığın kadarını yükle.</strong>",
        builtIn:
          "Ayrıca {minutes} dakikadan uzun geçerli kalacak bir ödeme iznini reddeder; yeni ya da değişmiş bir aracı (yeni bir fiyat da dahil) sen onaylayana kadar bekletir.",
        key: "Ajanının okuyabildiği bir anahtarı koruyamazlar. Anahtar dosyasını proje klasörlerinin dışında tut.",
      },
    },
  },

  try: {
    eyebrow: "Test ağında dene",
    title: "Hiçbir şey harcamadan <em>limitin çalıştığını gör</em>",
    lead: "Casper test ağı bir deneme ağıdır; oradaki token'ların değeri yoktur. Herkese açık test gateway'imiz (üç ücretli veri aracının önündeki bir ödeme kapısı) orada çalışır ve herkes deneyebilir.",
    stepsLabel: "Denemek için üç adım",
    steps: {
      key: { title: "Ajanın için bir anahtar oluştur.", body: "Kurulum sayfasında tek bir komut. Henüz bakiye gerekmez." },
      add: {
        title: "Köprüyü Claude Code'a ya da Cursor'a ekle.",
        body: "Kurulum sayfası test gateway'ini senin için doldurur. Tek bir satırı ya da bloğu kopyala.",
      },
      ask: {
        title: "Ajanına CSPR fiyatını sor.",
        body: "Araç {price} test WCSPR istiyor, senin limitin ise {limit}. Köprü ödemeyi reddeder ve hiçbir şey imzalanmaz. Sonra test token'ı iste, çağrı başına limiti {enough} yap, yeni satırı kopyala ve tekrar sor. Bu sefer ödeme yapılır ve ödemeyi <link>testnet.cspr.live</link> üzerinde görürsün.",
      },
    },
    openSetup: "Kurulumu aç",
    card: {
      title: "CasCet herkese açık test gateway'i",
      network: "Casper test ağı",
      subtitle: "{network} · değeri olmayan test token'larıyla ödenir",
      notListed: "Şu an sunulmuyor",
      noPrice: "Şu an fiyat yok",
      unread: "Fiyatlar şu an okunamadı. <link>Ücretli araçlar</link> sayfası onları canlı kontrollerle birlikte gösterir.",
      seeChecks: "Canlı kontrollerine bak",
      asOf: "Çağrı başına fiyatlar, {date} itibarıyla. Kaynak: gateway'in <link>x402.json</link> ve <link2>/pricing</link2> dosyaları.",
      pricesSr: "Çağrı başına fiyat",
    },
  },

  sellers: {
    eyebrow: "Veri ya da yapay zekâ aracı olan ekipler için",
    title: "Araçlarını <em>bütçesi belli</em> ajanlara sat",
    lead: "İnsanlar, harcamaya bir üst sınır koyabildiğinde ajanlarının ödeme yapmasına gönül rahatlığıyla izin verir. MCP sunucundaki her araca bir fiyat koy; kodunu değiştirmeden, çağrı başına ve doğrudan Casper hesabına ödeme al.",
    feats: {
      wrap: { title: "Gateway'i önüne koy", body: "Tek bir komut, MCP sunucunun önüne ücretli bir gateway koyar. Kodun olduğu gibi kalır." },
      price: { title: "Her araca fiyat koy", body: "Çağrı başına, ABD doları cinsinden. Alıcılar karşılık gelen token tutarını öder." },
      paid: { title: "Çağrı başına ödeme al", body: "Her ödeme alıcıdan doğrudan senin hesabına gider. CasCet parayı hiçbir zaman tutmaz." },
    },
    offer: {
      title: "Tasarım ortakları: Ocak–Mart 2027",
      body: "Ajanların tekrar tekrar çağırdığı veri ya da yapay zekâ araçları olan üç ekip arıyoruz. CasCet'in geliştiricisinden kurulum desteği, fiyatlandırmada yardım, <link>Ücretli araçlar</link> sayfasında yer ve iki haftada bir geri bildirim görüşmesi alırsın.",
      howSelling: "Satış nasıl işler",
    },
  },

  faq: {
    eyebrow: "SSS",
    title: "Ajanın ödemeye başlamadan önce",
    items: {
      mcpX402: {
        q: "MCP ve x402 nedir?",
        a: "MCP, Claude Code ve Cursor gibi yapay zekâ uygulamalarının dış araçları kullanma yoludur. x402 ise web üzerinden ödeme için açık bir standarttır: ücretli bir araç fiyatıyla birlikte “ödeme gerekli” yanıtı verir, senin tarafın öder ve isteği yeniden gönderir. CasCet, Casper üzerinde bu ikisinin arasına senin limitlerini koyar.",
      },
      spendMore: {
        q: "Ajanım izin verdiğimden fazlasını harcayabilir mi?",
        a: "Köprü üzerinden hayır: kurallarının dışındaki hiçbir şeyi imzalamaz. Limitler bir sözleşmede değil, bilgisayarında çalışır; bu yüzden anahtarı yalnızca köprüde tut. Asıl tavan da anahtardaki bakiyedir: ona yalnızca harcamayı göze aldığın kadarını yükle.",
      },
      agents: {
        q: "Hangi yapay zekâ ajanlarıyla çalışır?",
        a: "Yerel bir komut çalıştırabilen her MCP uygulamasıyla: Claude Code, Claude Desktop ve Cursor gibi. Kurulum sayfası her biri için gereken satırı ya da ayarı yazar.",
      },
      payWith: {
        q: "Ajanım neyle ödeme yapar?",
        a: "Şimdilik Casper test ağında test token'larıyla. Ana ağa geçiş Ocak 2027'de planlanıyor; ödemeler orada resmî Wrapped CSPR ile yapılacak (CSPR'ın bire bir sarılmış hâli). Ajanının anahtarında ağ ücretleri için CSPR gerekmez. Henüz dolar stablecoin seçeneği yok: {csprUsd}",
      },
      fee: { q: "CasCet paramı tutuyor mu? Bir ücret var mı?", a: "CasCet paranı hiçbir zaman tutmaz. {fee}" },
      audit: {
        q: "CasCet'in bağımsız bir güvenlik denetimi var mı?",
        a: "{security}. Ödeme yolunda parayı tutan bir CasCet sözleşmesi yok: her ödeme, alıcıdan satıcıya tek bir token transferidir.",
      },
    },
  },

  closing: {
    title: "Ajanına <em>cüzdanını değil,</em> bir bütçe ver.",
    body: "Kime, hangi token'la ve ne kadar ödeyebileceğini seç. Sonra ihtiyaç duyduğu araçları çağrı başına kendisi alsın.",
    readCode: "Kodu incele",
    follow: "Gelişmeleri takip et",
    xLabel: "X'te CasCet",
    githubLabel: "GitHub'da CasCet",
    partnerLine: "Araç mı satıyorsun? <link>Tasarım ortağımız ol.</link>",
  },
};
