import type { ConnectDictionary } from "../en/connect";

/** /connect metinleri (Türkçe), "sen" diliyle ve sade: kısa bir kurulum, ayrıntılar tek bir açılır bölümde. */
export const connect: ConnectDictionary = {
  meta: {
    title: "Ajanının harcama limitlerini belirle",
    description: "Yapay zekâ ajanının nereye ve ne kadar ödeyebileceğini seç; sonra tek bir kurulumu Claude Code'a, Cursor'a ya da başka bir yapay zekâ uygulamasına kopyala.",
  },
  heading: "Yapay zekâ ajanının harcama limitlerini belirle",

  header: {
    lead: "Ajanının nereye ve ne kadar ödeyebileceğini seç. Sonra tek bir kurulumu yapay zekâ uygulamana kopyala.",
    privacy: "Her şey tarayıcında kalır.",
    start: "Kuruluma başla",
    loading: "Kurulum yükleniyor…",
  },

  preflight: {
    title: "Başlamadan önce",
    key: {
      title: "Ajanına kendi anahtarını ver",
      line: "Anahtar komutunu kopyala ve bir terminalde bir kez çalıştır.",
      copy: "Anahtar komutunu kopyala",
      copyLabel: "anahtar komutu",
    },
    fund: {
      title: "Test token'ı al",
      line: "Hiçbir değerleri yok. Engellenen bir çağrıyı token'sız da görebilirsin.",
    },
    keep: "Anahtar dosyasını ajanının klasörlerinden uzak tut ve ona yalnızca harcamayı göze aldığın kadarını yükle.",
  },

  steps: {
    title: "Üç seçim, <em>kopyalanacak tek kutu</em>",
    where: {
      title: "Ajanın nereye ödeyebilir",
      choiceLabel: "Ajanının nereye ödeyebileceğini seç",
    },
    amounts: {
      title: "Ne kadar harcayabilir",
    },
    copy: {
      title: "Kurulumunu kopyala",
    },
  },

  names: {
    testnet: "Casper test ağı",
    mainnet: "Casper ana ağı",
    wcsprTestnet: "Wrapped CSPR (test ağı)",
    wcsprMainnet: "Wrapped CSPR (resmî)",
    cx402: "CX402 (CasCet test token'ı)",
    publicTestName: "CasCet'in test araçları",
    publicTestTab: "CasCet'in test araçları",
  },

  gateway: {
    tabOther: "Başka bir satıcı",
    listedLine: "Test ağında denemeye hazır",
    otherLine: "Bir satıcı sana bilgilerini verdi",
    listed: {
      about: "Test token'larının değeri yoktur; gerçek bir şey harcanmaz. Casper ana ağı henüz açılmadı.",
      seeTools: "Araçlarını gör",
    },
    url: {
      label: "Satıcının web adresi",
      hint: "Bu adresi sana satıcı verir.",
    },
    prefill: {
      title: "Bir bağlantı bazı alanları doldurdu",
      body: "Doldurduğu alanlar: {fields}. Bir şey kopyalamadan önce bunları kontrol et: ajanının parasının nereye gidebileceğine bu bağlantı karar veriyor.",
      mainnet: "Ana ağı da istedi; bu sayfa ana ağ kurulumu yapmaz.",
      confirm: "Kontrol ettim",
      fields: {
        gatewayUrl: "web adresi",
        seller: "satıcı",
        sellers: "satıcılar",
        token: "ödeme token'ı",
        tokens: "ödeme token'ları",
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
      label: "Kime ödeyebilir",
      hint: "Satıcının hesabı, her satıra bir tane. Satıcıdan iste.",
      unnamed: "Satıcı hesabı",
      converting: "kontrol ediliyor…",
      retry: "Tekrar dene",
      contractPackage: "Bu bir satıcı hesabı değil, bir sözleşme. Satıcıdan hesabını iste.",
    },
    tokens: {
      label: "Hangi token",
      hint: "Her satıra bir token. Satıcıya hangi token'ı kabul ettiğini sor.",
      unlisted: "Başka bir token",
      otherNetwork: "Bu token başka bir ağa ait; buradaki hiçbir ödeme onu kullanamaz.",
      add: "{label} ekle",
    },
    perCall: { label: "Çağrı başına en fazla" },
    perSession: { label: "Oturum başına en fazla" },
    unitSr: ", birim: {unit}",
    unitTokens: "token",
    usd: "yaklaşık {usd} $",
    example: "Örneğin {example}",
    sessionLine: "Bir oturum, yapay zekâ uygulamanı yeniden başlatana kadar sürer.",
    coverage: {
      none: "Her test aracı bundan pahalı, bu yüzden ajanının ilk çağrısı engellenir. Limitin tam da böyle çalışır.",
      some: "Ajanın {total} test aracından {pass} tanesini kullanabilir. Daha pahalı çağrılar engellenir.",
      all: "Bu limitle ajanın {total} test aracının hepsini kullanabilir.",
      raise: "Limiti {amount} yap",
    },
    amountErrors: {
      decimalsRange: "token ondalık basamağı 0-18 olmalı",
      notNumber: "0,5 gibi bir sayı gir",
      tooManyDecimals: "virgülden sonra en fazla {decimals} basamak kullan",
      notPositive: "sıfırdan büyük olmalı",
      tooLarge: "çok büyük",
    },
  },

  box: {
    appLabel: "Yapay zekâ uygulaman",
    apps: { json: "Diğerleri", shell: "Komut satırı" },
    summaryLabel: "Limitlerin",
    anyone: "Herkes",
    anyToken: "Her token",
    noLimit: "Limit yok",
    copy: "Kurulumu kopyala",
    copied: "Kopyalandı",
    copyLabels: { claude: "Claude Code kurulumu", json: "uygulama kurulumu", shell: "terminal kurulumu" },
    then: {
      claude: "Bir terminale yapıştır, sonra yeni bir Claude Code oturumu başlat.",
      json: "Cursor, Claude Desktop ve benzeri uygulamalar için: uygulamanın araç ayarlarına ekle, sonra uygulamayı yeniden başlat.",
      shell: "Kurulumunu denemek için bir terminale yapıştır.",
    },
    tryIt: "Sonra ajanına sor: “CSPR'ın fiyatı ne?”",
    needed: "Eksik olanlar",
    missing: "henüz belirlenmedi",
    fields: {
      gatewayUrl: "Satıcının web adresi",
      sellers: "Kime ödeyebilir",
      sellersConverting: "Kime ödeyebilir (kontrol ediliyor)",
      tokens: "Hangi token",
      decimals: "Token ondalık basamağı",
      perCall: "Çağrı başına en fazla",
      perSession: "Oturum başına en fazla",
      pins: "Araç sabitleme dosyası",
      keyFile: "Anahtar dosyası",
    },
    jsonKey: {
      title: "Uygulaman anahtar dosyasının tam yolunu istiyor.",
      hint: "/ ile başlar. Kurulum ayrıntılarında onu yazdıran bir komut var.",
    },
  },

  details: {
    show: "Kurulum ayrıntılarını göster",
    hide: "Kurulum ayrıntılarını gizle",
    lead: "Geliştiriciler için: kurulumun tam hâli ve tüm seçenekler.",
    textTitle: "Metin olarak kurulumun",
    copy: "Kopyala",
    claude: {
      run: "Bir terminalde çalıştır. Köprüyü, çalıştırdığın klasör için Claude Code'a ekler; tüm projelerde kullanmak için <code>{addCmd}</code> komutunun ardına <code>{scopeFlag}</code> ekle.",
      change: "Bir limiti sonradan değiştirmek için <code>{removeCmd}</code> komutunu çalıştır, yeni kurulumu çalıştır, sonra yeni bir oturum başlat.",
    },
    json: {
      where: "Cursor: <code>{cursorGlobal}</code> ya da bir projede <code>{cursorProject}</code>. Claude Desktop: <code>{desktop}</code>. Diğer uygulamalar da aynı <code>{shape}</code> yapısını kullanır.",
      change: "Bir limiti sonradan değiştirmek için bu girdiyi değiştir ve uygulamayı yeniden başlat.",
    },
    shell: "Köprüyü bir terminalde başlatır; kurulumunu denemek için.",
    empty: "Eksik bir şey kalmadığında kurulumun burada görünür.",
    keyCommand: {
      title: "Anahtar komutu",
      line: "Yeni bir anahtarı, yalnızca senin okuyabileceğin <code>{path}</code> dosyasına kaydeder. Var olan bir anahtarın üzerine asla yazmaz. Node.js {node} veya üstü gerekir; Windows'ta WSL kullan.",
      fullPath: "Anahtar dosyasının tam yolunu yazdırır:",
      fullPathLabel: "tam yolu yazdıran komut",
    },
    settingsTitle: "Seçenekler",
    network: {
      label: "Ağ",
      testnet: "Test ağı",
      mainnet: "Ana ağ",
      mainnetBody: "Casper ana ağındaki token'ların değeri var; limitleri küçük tut. <link>Ücretli araçlar</link> sayfasında listelenen ya da güvendiğin bir satıcıyı kullan.",
      planned: "Casper ana ağı henüz açılmadı. Ana ağ araçları açıldığında <link>Ücretli araçlar</link> sayfasında listelenecek.",
    },
    keyPath: {
      label: "Anahtar dosyası",
      hint: "Anahtar komutunun anahtarı kaydettiği yer.",
    },
    keyType: {
      label: "Anahtar türü",
      ed25519: "01 ile başlayan anahtarlar için; anahtar komutunun oluşturduğu gibi.",
      secp256k1: "02 ile başlayan anahtarlar için.",
    },
    decimals: {
      label: "Token ondalık basamağı",
      hint: "Wrapped CSPR ve CX402 için 9.",
    },
    pins: {
      label: "Araç sabitleme dosyası",
      hint: "Varsayılan <code>{default}</code> için boş bırak. Ücretli bir araç değişirse köprü, sen inceleyene kadar onu engeller.",
    },
    serverName: {
      label: "Uygulamandaki adı",
      hint: "{name} olarak yazılır.",
    },
    optOuts: {
      title: "Bir kontrolü kapat",
      intro: "Köprü; satıcılar, token'lar ve iki limit olmadan başlamaz. Bir kontrolü yalnızca gerçekten istiyorsan kapat.",
      anySeller: {
        label: "Her satıcıya, her token'la öde",
        warning: "Ajanın bu durumda isteyen herkese, istediği token'la öder.",
        notNeeded: "Gerek yok: satıcılar ve token'lar dolu.",
      },
      unlimited: {
        label: "Harcama limiti yok",
        warning: "Ajanın bu durumda anahtar boşalana kadar ödemeye devam eder.",
        notNeeded: "Gerek yok: iki limit de dolu.",
      },
    },
    honest: {
      title: "Limitler ne yapar, ne yapmaz",
      items: {
        bridge: "Limitleri köprü, yani bilgisayarında çalışan küçük CasCet programı kontrol eder; bir sözleşme değil.",
        session: "Köprü yeniden başlayınca oturum toplamı sıfırlanır.",
        ceiling: "Asıl tavan anahtardaki bakiyedir; ona yalnızca harcamayı göze aldığın kadarını yükle.",
      },
    },
    pinNote: "Buradaki her komut {version} sürümünü kullanır; 0.1.0 sürümü bu limitleri yok sayar.",
    docs: "GitHub'daki kurulum rehberini oku",
  },

  warnings: {
    noSellers: "Ajanının kime ödeyebileceğini ekle ya da kurulum ayrıntılarında bu kontrolü kapat.",
    noSellersOptedOut: "Her satıcı: ajanın isteyen herkese öder.",
    noTokens: "Ajanının hangi token'la ödeyeceğini ekle ya da kurulum ayrıntılarında bu kontrolü kapat.",
    noTokensOptedOut: "Her token: bir satıcı, bu anahtardaki daha değerli bir token'ı isteyebilir ve o ödenir.",
    noLimit: "Eksik limit: {which}. Onu belirle ya da kurulum ayrıntılarında bu kontrolü kapat.",
    noLimitOptedOut: "Limit yok ({which}): ajanın anahtar boşalana kadar ödemeye devam eder.",
    which: { perCall: "çağrı başına", session: "oturum" },
    perCallOverSession: "Çağrı başına en fazla tutar, oturum başına en fazla tutardan büyük; bu yüzden önce oturum limiti devreye girer.",
    sessionPerToken: "Oturum limiti her token'ı ayrı sayar. Tek bir toplam için tek bir token'a izin ver.",
    sessionAnyToken: "Her token'a izin verilince oturum limiti genel bir toplam belirlemez.",
    mainnet: "Ana ağdaki token'ların gerçek değeri var. Küçük limitlerle ve az bakiyeli bir anahtarla başla.",
    localHttp: "Bu adres kendi bilgisayarında; kurulum yalnızca burada çalışır.",
    keyPathRelative: "Anahtar dosyasının / ile başlayan tam yolunu kullan.",
    pinPathRelative: "Araç sabitleme dosyası için tam bir yol kullan ya da varsayılan {default} için boş bırak.",
  },
};
