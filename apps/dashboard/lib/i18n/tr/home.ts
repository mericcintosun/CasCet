import type { HomeDictionary } from "../en/home";

/** Ana sayfa metinleri (Türkçe, "sen" diliyle). Kurallar için lib/i18n/en/home.ts dosyasına bak. */
export const home: HomeDictionary = {
  meta: {
    title: "CasCet · Ajan ödemeleri, kontrol altında",
    description:
      "Yapay zekâ ajanın kullandığı araçların ücretini çağrı başına kendisi ödesin, limitleri sen belirle. Bugün Casper test ağında çalışıyor; ana ağ henüz açılmadı.",
  },
  heading: "Yapay zekâ ajanın ödeme yapsın, <em>kontrol sende kalsın.</em>",

  hero: {
    lead: "CasCet, yapay zekâ ajanın için bir harcama limiti: ajanın ihtiyaç duyduğu araçlar için çağrı başına öder ve asla izin verdiğinden fazlasını harcamaz.",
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
    lead: "Ajanın ücretli bir <term>mcp</term> aracını çağırır, araç fiyatını <term>x402</term> ile bildirir, kararı da bilgisayarındaki <term>bridge|köprü</term> verir.",
    tagYou: "Sen",
    tagAgent: "Ajanın",
    steps: {
      limits: {
        title: "Limitleri belirle",
        body: "Ajanının kime, hangi token'la, çağrı başına ve oturum başına ne kadar ödeyebileceğini seç. Kurulum sayfası bunu kopyalayacağın tek bir satıra çevirir.",
      },
      ask: {
        title: "Ajanın ücretli bir araç bulur",
        body: "Bazı MCP araçları her çağrıda küçük bir ücret alır. Araç, fiyatını x402 ile bildirir: web üzerinden ödeme için açık bir standart.",
      },
      check: {
        title: "CasCet kontrol eder, sonra öder",
        body: "Bilgisayarındaki köprü, fiyatı limitlerinle karşılaştırır. Uygunsa ödeme doğrudan satıcıya gider. Değilse hiçbir şey ödenmez.",
      },
    },
  },

  limits: {
    title: "Dört limit, <em>her ödemeden önce</em> kontrol edilir",
    lead: "Bir araç para istediğinde <term>bridge|köprü</term> önce dört kuralına bakar. Biri bile tutmazsa <strong>hiçbir şey imzalamaz</strong>; ajanın fatura yerine bir hata alır.",
    items: {
      payTo: { title: "Kime ödeyebilir", body: "Yalnızca listendeki satıcı hesaplarına. Başka herkes reddedilir." },
      assets: { title: "Hangi token'la", body: "Yalnızca listendeki token'larla. Başka bir token reddedilir." },
      perCall: { title: "Çağrı başına ne kadar", body: "Tek bir araç çağrısının en fazla tutarı. Daha yüksek bir fiyat reddedilir." },
      perSession: {
        title: "Oturum başına ne kadar",
        body: "Köprü çalıştığı sürece ajanının harcayabileceği toplam. Bu tutar dolunca sonraki her ödeme reddedilir.",
      },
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
    title: "Hiçbir şey harcamadan <em>limitin çalıştığını gör</em>",
    lead: "<term>testnet|Casper test ağı</term> bir deneme ağıdır; oradaki token'ların değeri yoktur. Herkese açık test <term>gateway|gateway'imiz</term> orada üç ücretli veri aracını herkesin denemesine açar.",
    stepsLabel: "Denemek için üç adım",
    steps: {
      key: { title: "Ajanın için bir anahtar oluştur", body: "Kurulum sayfasında tek bir komut. Henüz bakiye gerekmez." },
      add: { title: "Köprüyü ajanına ekle", body: "Kurulum sayfası test gateway'ini Claude Code ya da Cursor için doldurur." },
      ask: { title: "CSPR fiyatını sor", body: "Limitin {limit} iken reddedilir. Limiti {enough} yap, yeniden sor: bu kez öder." },
    },
    session: {
      title: "ajan oturumu",
      keyNote: "# yalnızca senin okuyabildiğin yeni bir anahtar",
      limitNote: "# limitin: çağrı başına {limit} test WCSPR",
      ask: "CSPR'ın şu anki fiyatı ne?",
      refusedNote: "# hiçbir şey imzalanmadı. Limiti {enough} yap ve yeniden sor",
      paid: "✓ {price} test WCSPR ödendi, doğrudan satıcıya",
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
      explorer: "Ücretli çağrılar <link>testnet.cspr.live</link> üzerinde görünür.",
      tools: {
        get_cspr_market_data: "CSPR fiyatı, hacmi ve 24 saatlik değişimi",
        get_rwa_price: "Token'laştırılmış altın ya da ABD hazine tahvilleri",
        get_defi_yields: "Casper'daki staking getirileri",
      },
    },
  },

  sellers: {
    title: "Araçlarını <em>bütçesi belli</em> ajanlara sat",
    lead: "İnsanlar, faturaya bir üst sınır koyabildiklerinde ajanlarının ödeme yapmasına izin verir. <term>mcp|MCP</term> sunucundaki her araca bir fiyat koy; kodunu değiştirmeden, çağrı başına ve doğrudan Casper hesabına ödeme al.",
    howSelling: "Satış nasıl işler",
    wrap: {
      title: "Gateway'i önüne koy",
      body: "Tek bir komut, MCP sunucunun önüne ücretli bir <term>gateway</term> koyar. Kodun olduğu gibi kalır.",
      command: "gateway komutunu",
      diagram: "Ücretli bir çağrı, MCP sunucuna giderken gateway'den geçer.",
      agent: "Ajan",
      gateway: "Ödeme kapısı",
      server: "MCP sunucun",
      perCall: "çağrı başına {price}",
    },
    price: {
      title: "Her araca fiyat koy",
      body: "Çağrı başına, ABD doları cinsinden. Alıcılar karşılık gelen token tutarını öder.",
      toolsLabel: "Herkese açık test gateway'inin bir aracından başla",
      priceLabel: "Çağrı başına fiyat",
      lower: "Bir sent azalt",
      raise: "Bir sent artır",
      pays: "Alıcı öder",
      rate: "Test gateway'inin kuruyla: dolar başına {rate} {token}. Test token'larının değeri yoktur.",
      noRate: "Alıcılar, senin belirlediğin kurla karşılık gelen tutarı öder.",
      live: "canlı fiyat",
    },
    paid: {
      title: "Saniyeler içinde, doğrudan sana",
      body: "Her ödeme alıcıdan doğrudan senin hesabına gider. CasCet parayı hiçbir zaman tutmaz.",
      stat: "Test ağındaki {count} ödememizde {min} ile {max} sn arası, ortanca {median} sn.",
      median: "ortanca",
      unit: "sn",
      axis: "Ücretli bir çağrıdan ödemenin Casper'da kesinleşmesine kadar geçen saniyeler",
    },
    partners: {
      title: "Üç tasarım ortağı arıyoruz.",
      body: "Ajanların tekrar tekrar çağırdığı veri ya da yapay zekâ araçları olan ekipler. CasCet'in geliştiricisinden kurulum desteği, fiyatlandırmada yardım, <link>Ücretli araçlar</link> sayfasında yer ve iki haftada bir geri bildirim görüşmesi alırsın.",
    },
  },

  faq: {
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
        a: "Şimdilik Casper test ağında test token'larıyla. Ana ağda ödemeler resmî Wrapped CSPR ile yapılacak (CSPR'ın bire bir sarılmış hâli); ana ağ henüz açılmadı. Ajanının anahtarında ağ ücretleri için CSPR gerekmez. Henüz dolar stablecoin seçeneği yok: {csprUsd}",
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
