import type { ConnectDictionary } from "../en/connect";

/** /connect metinleri (Türkçe). Kopya destesi §3, design-v5.md §9 /connect. */
export const connect: ConnectDictionary = {
  meta: {
    title: "Ajanının harcama limitlerini belirle",
    description:
      "Yapay zekâ ajanının kime, hangi token'la ve ne kadar ödeyebileceğini seç; sonra tek bir satırı Claude Code'a, Cursor'a ya da başka bir MCP uygulamasına kopyala.",
  },
  heading: "Yapay zekâ ajanının harcama limitlerini belirle",

  header: {
    lead: "Ajanının kime, hangi token'la ve ne kadar ödeyebileceğini seç. Sonra tek bir satırı Claude Code'a ya da Cursor'a kopyala.",
    privacy: "Her şey tarayıcında çalışır. Hiçbir yere bir şey gönderilmez.",
    start: "Kuruluma geç",
    loading: "Form yükleniyor…",
  },

  preflight: {
    title: "Başlamadan önce",
    lead: "Bir kez yapman gereken üç şey.",
    why: "Neden?",
    whyLabel: "Neden: {title}",
    key: {
      title: "Ajanına özel bir anahtar oluştur",
      line: "Tek bir komut yeni bir anahtar oluşturur ve onu yalnızca senin okuyabileceğin <code>{path}</code> dosyasına kaydeder.",
      why: "Var olan bir anahtarın üzerine asla yazmaz ve anahtarın açık anahtarını (public key) ekrana yazar. Node.js gerekir; macOS ve Linux'ta çalışır, Windows'ta WSL kullan.",
      copyLabel: "anahtar komutu",
    },
    fund: {
      title: "Ona yalnızca harcamayı göze aldığın kadarını yükle",
      line: "Test ağında, komutun yazdığı açık anahtar için test token'ı iste.",
      why: "İlk reddi görmek için hiç gerekmez; anahtarın ağ ücretleri için CSPR'a da ihtiyacı yok. Casper ana ağı henüz açılmadı; orada ödemeler resmî Wrapped CSPR ile yapılacak.",
    },
    keep: {
      title: "Anahtarı ajanından uzak tut",
      line: "Anahtar dosyasını, <code>{dir}</code> gibi, tüm proje klasörlerinin dışında tut.",
      why: "Anahtarı köprü okur; ajanının okumasına hiç gerek yok.",
      alert: "Köprü, ajanının okuyabildiği bir anahtarı koruyamaz.",
    },
  },

  steps: {
    title: "Beş adım, <em>kopyalanacak tek satır</em>",
    lead: "Her adım, herkese açık test gateway'i için doldurulmuş olarak başlar. Bir şeyi değiştir; kurulumun sen yazarken güncellenir.",
    navLabel: "Kurulum adımları",
    count: "Adım {n} / {total}",
    next: "Sonraki: {step}",
    back: "Geri",
    finish: "Kurulumuna geç",
    states: {
      ready: "hazır",
      warning: "notu oku",
      pending: "anahtar dönüştürülüyor",
      missing: "eksik bilgi var",
    },
    notSet: "girilmedi",
    gateway: {
      label: "Gateway seçimi",
      title: "Gateway (ödeme kapısı)",
      lead: "Ajanının çağırdığı ücretli araç sunucusu ve ödeme yaptığı ağ.",
    },
    key: {
      label: "Anahtar",
      title: "Ajanının anahtarı",
      lead: "Köprünün ödemeleri imzaladığı anahtar dosyası.",
    },
    limits: {
      label: "Limitler",
      title: "Limitler",
      lead: "Köprü her ödeme isteğini bu limitlerle karşılaştırır. Biri bile tutmazsa hiçbir şey imzalamaz; ajanın ücret yerine bir hata alır.",
      summary: "çağrı başına {perCall} · oturumda {session}",
    },
    tokens: {
      label: "Token'lar",
      title: "Token'lar",
      lead: "Ajanının ödeme yapabileceği token'lar.",
      summaryMany: "{count} token",
    },
    client: {
      label: "Uygulama",
      title: "Köprü nerede çalışacak",
      lead: "MCP uygulamanı seç. Yandaki kurulumun da ona göre değişir.",
    },
  },

  names: {
    testnet: "Casper test ağı",
    mainnet: "Casper ana ağı",
    wcsprTestnet: "Wrapped CSPR (resmî, test ağı)",
    wcsprMainnet: "Wrapped CSPR (resmî)",
    cx402: "CX402 (CasCet test token'ı)",
    publicTestName: "CasCet herkese açık test gateway'i",
    publicTestTab: "Herkese açık test gateway'i",
  },

  gateway: {
    tabsLabel: "Gateway seç",
    tabOther: "Başka bir gateway",
    otherLine: "MCP adresiyle herhangi bir gateway.",
    listed: {
      runBy: "İşleten: {operator}. Ağ: {network}.",
      runByTestnet: "İşleten: {operator}. Ağ: {network}. Ödemeler değeri olmayan test token'larıyla yapılır.",
      prices: "{summary} ({date} itibarıyla).",
      summary: "{count} ücretli araç, çağrı başına {min}–{max} {symbol}",
      pricesUnread: "Fiyatları şu an okunamadı.",
      seeTools: "Araçlarına ve canlı kontrollerine bak",
      filled: "Her adım bu gateway için doldurulmuş durumda.",
      skip: "Doğrudan kurulumuna geç",
    },
    url: {
      label: "Gateway adresi (URL)",
      hint: "Gateway'in MCP adresi: uzak bir gateway için https://…, düz http yalnızca bu bilgisayarda (localhost).",
    },
    network: {
      label: "Ağ",
      testnet: "Test ağı",
      mainnet: "Ana ağ",
      mainnetBody:
        "{network} üzerindeki token'ların değeri var; limitleri küçük tut. <link>Ücretli araçlar</link> sayfasında listelenen ya da güvendiğin bir gateway'in adresini gir.",
      planned: "Casper ana ağı henüz açılmadı. Ana ağ gateway'leri açıldığında <link>Ücretli araçlar</link> sayfasında listelenecek.",
      note: "<code>{env}</code>. Köprü başka bir ağdaki ödemeyi reddeder.",
    },
    prefill: {
      title: "Açtığın bağlantı bazı alanları doldurdu",
      body: "Bağlantı, Başka bir gateway seçeneğinde şu alanları doldurdu: {fields}. Bir şey kopyalamadan önce her satıcıyı, token'ı ve limiti kontrol et: ajanının ödemelerinin nereye gidebileceğini bu bağlantı belirliyor.",
      mainnetUnlisted: "Bağlantı ana ağı da istedi; bu sayfa, bir ana ağ gateway'i listelenene kadar ana ağ kurulumu yapmaz.",
      mainnetListed: "Bağlantı ana ağı da istedi. Bu sayfa her zaman test ağında başlar; ana ağa yalnızca emin olduğunda kendin geç.",
      confirm: "Hepsini kontrol ettim",
      fields: {
        gatewayUrl: "gateway adresi",
        seller: "satıcı",
        sellers: "satıcılar",
        token: "token paketi",
        tokens: "token paketleri",
        decimals: "token ondalık basamağı",
        perCall: "çağrı başına limit",
        session: "oturum limiti",
      },
    },
  },

  list: { and: "{a} ve {b}" },

  errors: {
    required: "zorunlu",
    oneLine: "yalnızca tek satır",
    decimals: "0 ile 18 arasında bir tam sayı",
  },

  limits: {
    sellers: {
      label: "Satıcı hesapları",
      hint: "Her satıra bir tane: satıcının hesap hash'i (<code>00…</code> ya da <code>account-hash-…</code>) veya açık anahtarı (<code>01…</code> ya da <code>02…</code>; burada dönüştürülür). Bir sözleşme paketine (<code>hash-…</code>) ödeme yapılamaz.",
      unnamed: "Satıcı hesabı",
      converted: "dönüştürüldü: {key}",
      converting: "dönüştürülüyor…",
      retry: "Tekrar dene",
      contractPackage:
        "sözleşme paketlerine ödeme yapılamaz: cascet connect yalnızca hesap hash'lerine izin verir (casper-x402 1.0.0 ödemeleri hesap hash'lerine yapar); satıcının hesap hash'ini gir",
    },
    tokens: {
      label: "Token'lar",
      hint: "Her satıra bir token paketi: <code>hash-…</code> ya da 64 onaltılık karakter. Tek bir token'a izin ver; böylece oturum limiti tek bir toplam olur.",
      unlisted: "Listede olmayan token",
      otherNetwork: "bu bir {tokenNetwork} token'ı; {network} üzerindeki hiçbir ödemede kullanılamaz",
      suggest: "{network} üzerindeki resmî token: <strong>{label}</strong>.",
      suggestWithNote: "{network} üzerindeki resmî token: <strong>{label}</strong>, {note}.",
      mainnetNote: "yalnızca pilot için, henüz kanıtlanmadı",
      add: "Ekle",
      addAria: "Ekle: {label}",
    },
    perCall: { label: "Çağrı başına en fazla" },
    perSession: { label: "Oturum başına en fazla" },
    unitSr: ", birim: {unit}",
    unitTokens: "token",
    writtenAs: "kurulumda: {raw}",
    example: "Birim: {unit}. Örnek: {example}.",
    sessionLine: "Oturum, köprü çalıştığı sürece sürer; köprüyü yeniden başlatınca yeni bir toplam başlar.",
    hints: {
      belowAllTestnet:
        "{cap}, bu gateway'deki tüm fiyatların altında; bu yüzden ilk çağrın reddedilir. Limit tam da böyle çalışır. Test token'ın var mı? Limiti {enough} yap, kurulumunu yeni satırla değiştir ve tekrar sor.",
      belowAllMainnet:
        "{cap}, bu gateway'deki tüm fiyatların altında; bu yüzden ilk çağrın reddedilir. Limit tam da böyle çalışır. Limiti {enough} yap, kurulumunu yeni satırla değiştir ve tekrar sor.",
      allPass: "Bu gateway'deki her araç en fazla {max} tutuyor; bu limit her çağrıya izin verir.",
      someAboveOne: "Bu gateway'deki {total} aracın {above} tanesi {cap} tutarından pahalı; ona yapılan çağrılar reddedilir.",
      someAboveMany: "Bu gateway'deki {total} aracın {above} tanesi {cap} tutarından pahalı; onlara yapılan çağrılar reddedilir.",
      tokensNone: "Bu gateway bu token'ların hiçbirini kabul etmiyor; bu yüzden her ücretli çağrı reddedilir.",
      decimals:
        "{token} için ondalık basamak sayısı {tokenDecimals}, ama limitler {decimals} ile çevriliyor. Gelişmiş bölümünde Token ondalık basamağı ayarını {tokenDecimals} yap.",
      rate: "Dolar tutarları satıcının kuruyla hesaplanır: ABD doları başına {rate} {symbol} ({date} itibarıyla).",
      rateNoDate: "Dolar tutarları satıcının kuruyla hesaplanır: ABD doları başına {rate} {symbol}.",
    },
    amountErrors: {
      decimalsRange: "token ondalık basamağı 0-18 arasında olmalı",
      notNumber: "0.5 gibi pozitif bir sayı gir (nokta ile)",
      tooManyDecimals: "bu token'ın ondalık basamak sayısı {decimals}; noktadan sonra en fazla {decimals} basamak kullan",
      notPositive: "sıfırdan büyük olmalı",
      tooLarge: "çok büyük",
    },
    ruler: {
      title: "Limitin, canlı fiyatlara karşı",
      sliderLabel: "Çağrı başına en fazla, birim: {unit}",
      passes: "geçer",
      refused: "reddedilir",
      toolsLabel: "Bu gateway'deki araçlar",
      sessionRange: "Oturum başına {session}, {low} ile {high} arası çağrıya yeter.",
      sessionCalls: "Oturum başına {session}, {count} çağrıya yeter.",
      sessionOne: "Oturum başına {session}, tek bir çağrıya yeter.",
      sessionNone: "Oturum başına {session}, bir çağrının ödeyebileceği her fiyatın altında; bu yüzden ilk ücretli çağrı reddedilir.",
    },
  },

  setup: {
    title: "Kurulumun",
    keyPath: {
      label: "Anahtar dosyası",
      hint: "Anahtar komutunun anahtarı kaydettiği yer. İki komut ~ işaretini $HOME olarak yazar; JSON ise tam yolu ister.",
    },
    fill: {
      title: "Kurulumunu almak için formu doldur",
      stillNeeded: "Eksik olanlar:",
      cannotStart:
        "cascet connect bunlar olmadan başlamaz. Birini bilerek dışarıda bırakmak için Limitler adımında, Gelişmiş bölümündeki Kapatma seçenekleri'ni kullan.",
      fields: {
        gatewayUrl: "gateway adresi",
        sellers: "satıcı hesapları",
        sellersConverting: "satıcı hesapları (dönüştürülüyor)",
        tokens: "token'lar",
        decimals: "token ondalık basamağı (Gelişmiş)",
        perCall: "çağrı başına en fazla",
        perSession: "oturum başına en fazla",
        pins: "araç sabitleme dosyası (Gelişmiş)",
        keyFile: "anahtar dosyası",
      },
    },
    ready: {
      title: "Limitlerin hazır",
      body: "Köprü yalnızca bu satıcılara, bu token'larla ve bu tutarlara kadar öder.",
    },
    tabs: {
      label: "Köprüyü nereye ekleyeceksin",
      json: "Cursor ve diğer uygulamalar",
      shell: "Terminal",
    },
    claude: {
      copyLabel: "Claude Code komutu",
      run: "Bir terminalde çalıştır. Köprüyü, komutu çalıştırdığın klasör için Claude Code'a ekler. Her projede kullanmak için <code>{addCmd}</code> kısmından sonra <code>{scopeFlag}</code> ekle.",
      change:
        "Bir limiti sonra değiştirmek için <code>{removeCmd}</code> komutunu çalıştır (kullandıysan <code>{scopeFlag}</code> ekle), yeni satırı çalıştır ve yeni bir Claude Code oturumu başlat.",
    },
    json: {
      keyTitle: "Anahtar dosyanın tam yolunu gir",
      keyNoteHome:
        "Cursor, Claude Desktop ve diğer MCP uygulamaları ~ işaretini açmaz; bu yüzden JSON tam yolu ister. Bir terminalde <code>{command}</code> komutunu çalıştır ve çıktısını Anahtar dosyası alanına yapıştır.",
      keyNoteOther:
        "Cursor, Claude Desktop ve diğer MCP uygulamaları köprüyü kendi klasörlerinde başlatır; bu yüzden JSON, anahtar dosyasının / ile başlayan tam yolunu ister. Onu Anahtar dosyası alanına gir.",
      copyLabel: "MCP ayarı",
      pathCopyLabel: "tam yolu yazdıran komut",
      where:
        "Cursor: <code>{cursorGlobal}</code> dosyasına ya da bir projedeki <code>{cursorProject}</code> dosyasına ekle. Claude Desktop: <code>{desktop}</code>. Claude Code da bir projedeki <code>{mcpJson}</code> dosyasını okur. Diğer MCP uygulamaları aynı <code>{shape}</code> yapısını kullanır; dosyanda zaten varsa bu girdiyi onun içine ekle.",
      change: "Bir limiti sonra değiştirmek için bu girdiyi yenisiyle değiştir ve uygulamayı yeniden başlat.",
    },
    shell: {
      copyLabel: "terminal komutu",
      note: "Köprüyü bir terminalde başlatır: kurulumunu denemek ya da komut satırı alan bir uygulama için.",
    },
    tryIt:
      "Sonra ajanına sor: “CSPR fiyatı ne?” Fiyat çağrı başına limitinin üstündeyse köprü çağrıyı reddeder ve hiçbir şey imzalamaz: limit tam da böyle çalışır.",
    pinNote: "0.1.0 npm'de kullanımdan kaldırıldı ve bu limitleri yok sayar; buradaki her komut {version} sürümüne sabitlenmiştir.",
    honest: {
      title: "Bu limitler neyi yapar, neyi yapmaz",
      items: {
        bridge: "Limitleri bir sözleşme değil, bilgisayarındaki köprü uygular.",
        session: "Köprü yeniden başlayınca oturum toplamı sıfırlanır.",
        ceiling: "Asıl tavan anahtardaki bakiyedir; ona yalnızca harcamayı göze aldığın kadarını yükle.",
      },
    },
  },

  preview: {
    copy: "Kopyala",
    copied: "Kopyalandı",
    expand: "Kurulumun tamamını göster",
    collapse: "Daha az göster",
    empty: "Eksik bir şey kalmadığında kurulumun burada görünür.",
    goTo: "Şu adıma git: {step}",
  },

  warnings: {
    noSellers:
      "Satıcı hesabı yok: cascet connect, CASCET_ALLOWED_PAYTO olmadan başlamaz. Satıcının hesap hash'ini ekle ya da Gelişmiş bölümünden bu limiti kapat.",
    noSellersOptedOut:
      "Satıcı hesabı yok: CASCET_ALLOW_ANY_SELLER=1 açıkken köprü, bir gateway'in ya da aradaki herhangi birinin ödeme isteğinde yazdığı her satıcıya öder.",
    noTokens:
      "Token yok: cascet connect, CASCET_ALLOWED_ASSETS olmadan başlamaz. Token'ın paket hash'ini ekle ya da Gelişmiş bölümünden bu limiti kapat.",
    noTokensOptedOut: "Token yok: kötü niyetli bir gateway, bu anahtarda bulunan daha değerli bir token'la ödeme isteyebilir ve köprü bunu imzalar.",
    noLimit:
      "Eksik limit ({which}): cascet connect, CASCET_MAX_PER_CALL ve CASCET_MAX_SESSION olmadan başlamaz. İkisini de gir ya da Gelişmiş bölümünden kapat.",
    noLimitOptedOut: "Eksik limit ({which}): CASCET_ALLOW_UNLIMITED_BUDGET=1 açıkken köprü, anahtardaki bakiye bitene kadar ödemeye devam eder.",
    which: { perCall: "çağrı başına", session: "oturum" },
    perCallOverSession: "Çağrı başına en fazla tutar, oturum başına en fazla tutardan büyük; bu yüzden önce oturum limiti devreye girer.",
    sessionPerToken:
      "Oturum limiti her token için ayrı ayrı, {raw} ham birim olarak geçerli: izin listesinde {count} token varken çalışan tek bir köprü, bir oturumda her birinden bu kadar ödeyebilir; ondalık basamağı daha az olan bir token'da bu, daha fazla tam token demektir. Toplamı limit içinde tutmak için tek bir token'a izin ver.",
    sessionAnyToken:
      "Oturum limiti her token için ayrı geçerli; listede token yokken köprü her token'la öder, yani limit hiçbir toplamı sınırlamaz.",
    mainnet:
      "Ana ağ: her ücretli çağrı bu anahtardan değeri olan token harcar. Küçük limitlerle ve yalnızca harcamayı göze aldığın kadarını tutan bir anahtarla başla.",
    localHttp: "Yerel gateway: düz http yalnızca bu bilgisayarda kabul edilir. Uzak bir gateway https kullanmalı.",
    keyPathRelative: "Anahtar dosyasının yolu göreli; yani köprünün başladığı klasöre göre değişir. / ile başlayan tam yolu kullan.",
    pinPathRelative:
      "Araç sabitleme dosyasının yolu göreli; yani MCP uygulamasının köprüyü başlattığı klasöre göre değişir. Tam yol ya da ~/… kullan veya varsayılan için ({default}) boş bırak.",
  },

  advanced: {
    title: "Gelişmiş",
    values: { none: "yok", countOn: "{count} açık" },
    keyType: {
      trigger: "Anahtar türü",
      ed25519: "01 ile başlayan açık anahtarlar; yukarıdaki komutun oluşturduğu anahtar da böyle. Varsayılan budur.",
      secp256k1: "02 ile başlayan açık anahtarlar. Kuruluma <code>{env}</code> ekler.",
    },
    decimals: {
      trigger: "Token ondalık basamağı",
      label: "Ondalık basamak",
      hint: "Wrapped CSPR ve CX402 için 9. Limitler bu sayıyla token'ın en küçük birimine çevrilir.",
    },
    pins: {
      trigger: "Araç sabitleme dosyası",
      hint: "Varsayılan <code>{default}</code> için boş bırak. Köprü her ücretli aracı orada hatırlar. Bir araç değişirse, sen inceleyip köprünün kayda yazdığı özetle <code>{flag}</code> seçeneğini verene kadar reddedilir.",
    },
    serverName: {
      trigger: "MCP uygulamandaki adı",
      hint: "Claude Code, Cursor ya da MCP uygulamanın köprüye verdiği ad. Kurulumda şöyle yazılır: {name}",
    },
    optOuts: {
      trigger: "Kapatma seçenekleri",
      intro:
        "cascet connect; satıcı hesapları, token'lar ve iki limit olmadan başlamaz. Bunları yalnızca emin olduğunda kapat; kapatma, kurulumuna görünür şekilde yazılır.",
      anySeller: {
        label: "Her satıcıya ve token'a izin ver",
        warning: "Köprü bu durumda bir gateway'in ödeme isteğinde yazan her satıcıya, her token'la öder.",
        notNeeded: "Gerek yok: satıcı hesapları ve token'lar dolu.",
      },
      unlimited: {
        label: "Sınırsız bütçeye izin ver",
        warning: "Köprü bu durumda anahtardaki bakiye bitene kadar ödemeye devam eder.",
        notNeeded: "Gerek yok: iki limit de dolu.",
      },
    },
  },
};
