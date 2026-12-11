import type { SellDictionary } from "../en/sell";

/** /sell metinleri (Türkçe): ilk kez gelen biri için sade bir dil; geliştirici kurulum formu (`wizard`) tek bir açılır bölümde. */
export const sell: SellDictionary = {
  meta: {
    title: "Araçlarını yapay zekâ ajanlarına sat",
    description: "Yapay zekâ araçlarının her birine bir fiyat koy. Ajanlar her çağrı için doğrudan senin hesabına öder.",
  },

  header: {
    title: "Araçlarını yapay zekâ ajanlarına sat, <em>çağrı başına ödeme al</em>",
    lead: "Her araca bir fiyat koy. Yapay zekâ ajanları bir aracı her kullandığında doğrudan senin hesabına öder.",
    applyButton: "Ortaklık teklifine bak",
    diyButton: "Kendin kur",
  },

  estimator: {
    title: "Tek bir araç ne kazandırabilir?",
    badge: "Tahmin",
    price: "Çağrı başına fiyat",
    calls: "Günlük çağrı",
    callsInput: "Günlük çağrı sayısı",
    callsInvalid: "0 ile {max} arasında bir tam sayı gir.",
    perMonth: "Aylık",
    formula: "Günde {calls} çağrı × {price} × {days} gün",
    caption: "Bu bir tahmin, söz değil. CasCet bugün Casper test ağında çalışıyor; oradaki ödemelerin gerçek bir değeri yok.",
  },

  steps: {
    title: "Üç adım, <em>kodunda hiçbir değişiklik yok</em>",
    lead: "CasCet sunucunun önünde durur. Ödemeyi ister, ödenen çağrıları sunucuna iletir.",
    tabsLabel: "Satış nasıl işler",
    connect: {
      title: "Bağla",
      body: "CasCet'i sunucunun önüne koy. Kodun olduğu gibi kalır.",
      sceneLabel: "Yapay zekâ ajanı CasCet'e öder, CasCet de çağrıyı sunucuna iletir.",
      nodes: {
        agent: { label: "Yapay zekâ ajanı", note: "Sahibi ona harcama limitleri vermiş; bu yüzden kendi başına ödeme yapabilir." },
        cascet: { note: "Önce ödemeyi ister, sonra çağrıyı iletir." },
        server: { label: "Sunucun", note: "Olduğu gibi kalır; ona yalnızca ödenmiş çağrılar ulaşır." },
      },
      hops: { pay: "öder", forward: "çağrıyı iletir" },
      note: "Sunucun hiçbir ödemeyle uğraşmaz.",
    },
    price: {
      title: "Fiyat koy",
      body: "Her araca dolar cinsinden bir fiyat ver. İstediğin araçlardan ücret almayabilirsin.",
      sceneLabel: "Üç örnek araç ve fiyatları",
      tools: { search: "Web araması", summary: "Sayfa özeti", topics: "Konu listesi" },
      perCall: "çağrı başına",
      free: "Ücret yok",
      note: "Ajanlar fiyatı önceden görür ve sahibinin izin verdiğinden fazlasını asla ödemez.",
    },
    paid: {
      title: "Ödemeni al",
      body: "Her ödeme doğrudan senin hesabına gelir. CasCet paranı hiçbir zaman tutmaz.",
      sceneLabel: "Ödeme, alıcıdan doğrudan senin hesabına gider.",
      nodes: { buyer: "Alıcı", seller: "Hesabın", cascetNote: "paranı hiçbir zaman tutmaz" },
      transfer: "doğrudan sana öder",
      note: "Ödemeler saniyeler içinde gelir.",
    },
  },

  apply: {
    title: "Üç tasarım ortağımızdan biri ol. <em>Başlarken yanındayız.</em>",
    lead: "Yapay zekâ ajanlarına satmaya başlayacak üç ekibe destek oluyor, onlardan öğreniyoruz.",
    seats: "{count} ekiplik kontenjan",
    offerLabel: "Teklif",
    offer: {
      for: { term: "Kimler için", detail: "Ajanların sık kullandığı veri ya da yapay zekâ araçlarına sahip ekipler." },
      get: { term: "Ne alırsın", detail: "Birebir kurulum desteği, fiyat seçiminde yardım ve <link>Ücretli araçlar</link> sayfasında bir yer." },
      ask: { term: "Senden istediğimiz", detail: "Dürüst geri bildirim ve sonuçları paylaşmadan önce onayın." },
    },
  },

  faq: {
    title: "Sorular",
    items: {
      code: {
        q: "Kodumu değiştirmem gerekiyor mu?",
        a: "Hayır. CasCet sunucunun önünde durur; kodun olduğu gibi kalır.",
      },
      payWith: {
        q: "Alıcılar nasıl öder?",
        a: "Yapay zekâ ajanları, sahiplerinin belirlediği limitler içinde çağrı başına öder. Bugün Casper test ağında, değeri olmayan test token'larıyla çalışıyor; ana ağ henüz açılmadı.",
      },
      cost: {
        q: "Maliyeti ne?",
        a: "{fee} Yani pilot süresince her çağrının fiyatının tamamı sende kalır.",
      },
      tryFirst: {
        q: "Önce deneyebilir miyim?",
        a: "Evet. Aşağıdaki kurulum ayrıntılarını aç ve Casper test ağında dene; oradaki ödemelerin değeri yok.",
      },
      continuity: {
        q: "CasCet durursa ne olur?",
        a: "Kod açık kaynak ve paran hiçbir zaman bizden geçmez; yani kurulumun çalışmaya devam eder.",
      },
    },
  },

  diy: {
    title: "Kendin mi kurmak istersin?",
    lead: "Kısa bir form, kurulum dosyanı ve onu Casper test ağında çalıştıracak komutları yazar.",
    trigger: "Kurulum ayrıntılarını göster",
    loading: "Form yükleniyor…",
  },

  wizard: {
    server: {
      title: "Sunucu",
      lead: "Satmak istediğin MCP sunucusu. Kodu değişmeden kalır.",
      name: "Ad",
      transportLabel: "Gateway'in MCP sunucuna nasıl ulaşacağı",
      stdio: "stdio (yerel süreç)",
      http: "http (uzak)",
      command: "Komut",
      args: "Argümanlar",
      argsHint: "boşlukla ayrılmış",
      url: "Sunucu adresi (upstream URL)",
    },
    address: {
      title: "Gateway adresi",
      lead: "Ücretli gateway'in dinlediği port ve alıcıların ona ulaştığı https adresi.",
      port: "Gateway portu",
      publicUrl: "Herkese açık adres (publicUrl)",
      publicUrlHint:
        "Gateway'inin yol içermeyen https adresi. Alıcıların köprüleri uzak bir gateway'e yalnızca https ile ulaşır; bu yüzden gateway'ini bir HTTPS ters vekil sunucunun (reverse proxy) arkasında çalıştır. Ayara <code>{key}</code> olarak yazılır ve alıcı bağlantısında kullanılır.",
      errors: {
        empty: "alıcıların gateway'ine ulaşacağı https adresini ekle",
        notOrigin: "yol içermeyen bir https adresi gir; örneğin https://mcp.example.com",
        notHttps: "alıcılar uzak bir gateway'e yalnızca https ile ulaşır",
      },
    },
    payment: {
      title: "Ödeme",
      lead: "Kazancının gideceği hesap (Casper test ağında).",
      payTo: "Satıcı hesap hash'i (payTo)",
      payToHint:
        "Ödemeler açık anahtara değil, bir <strong>hesap hash'ine</strong> gider: <code>00</code> + 64 onaltılık karakter ya da <code>account-hash-…</code>. Bir açık anahtar (<code>01…</code> / <code>02…</code>) yapıştırırsan burada dönüştürülür; istersen <code>{command}</code> komutunu da çalıştırabilirsin. Bir sözleşme paketine (<code>hash-…</code>) ödeme yapılamaz.",
      payToPlaceholder: "00… hesap hash'i ya da 01… / 02… açık anahtar",
      converted: "Açık anahtar, hesap hash'ine dönüştürüldü",
      converterFailed: "Anahtar dönüştürücü yüklenemedi",
      convertFailed: "Bu açık anahtar dönüştürülemedi",
      converting: "Açık anahtar dönüştürülüyor…",
      publicKeyResult: "açık anahtar ({algorithm}):",
      payToResult: "payTo (hesap hash'i):",
      retry: "Tekrar dene",
    },
    settle: {
      title: "Token ve ödeme servisi",
      lead: "Ödeme servisi, her ödemeyi kontrol edip kesinleştirir. Token'ını kesinleştirebilecek bir kurulum seç.",
      tabsLabel: "Ödeme kesinleştirme kurulumu",
      selfHostedTab: "Kendi sunucunda · {token}",
      hostedTab: "Barındırılan · {token}",
      wcsprTestnet: "Wrapped CSPR (resmî, test ağı)",
      selfHosted1:
        "{token}, <code>transfer_with_authorization</code> içinde bir <code>amount</code> argümanı alır; bu yüzden onu yalnızca CasCet'in kendi ödeme servisi kesinleştirir. Bu servisi gateway'inin yanında, CasCet kaynak kodunun bir kopyasından çalıştırırsın: komutlar Çalıştır kartında.",
      selfHosted2:
        "{url} adresini dinler, her kesinleştirmenin ağ ücretini test ağı CSPR'ı yüklediğin bir anahtardan öder ve yalnızca <code>{env}</code> içindeki hesaba ödeme yapar (bkz. <link>docs/onchain.md</link>, İngilizce).",
      hosted1:
        "Barındırılan ödeme servisi (<code>{host}</code>) için CSPR.cloud erişim anahtarın gerekir. Yalnızca <code>transfer_with_authorization</code> fonksiyonu <code>value</code> alan token'ları kesinleştirir; aşağıda doldurulan {token} gibi. {otherToken} orada kesinleşemez: her kesinleştirme geri alınır.",
      hosted2:
        "Ayar ayrıca herkese açık bir Casper test ağı düğümü de belirtir (<code>{key}</code>); böylece gateway, barındırılan ödeme servisi doğrulamadan önce her ödemeyi zincir üzerinde kontrol eder.",
      assetHash: "Token paket hash'i",
      assetHashHint: "transfer_with_authorization içeren Casper token'ı",
      assetName: "Token adı",
      assetNameHint: "token'ın zincirdeki adıyla aynı olmalı (ödeme izninde imzalanır)",
      symbol: "Sembol",
      decimals: "Ondalık basamak",
      rate: "ABD doları başına token (tokensPerUsd)",
      rateHint: "Bir ABD dolarının kaç tam token ettiği. Gateway her dolar fiyatını bu kurla çevirir; bu yüzden kuru güncel tut.",
      rateLive: "Herkese açık test gateway'i bu token için <strong>{rate}</strong> kullanıyor ({date} fiyatları).",
      rateUnread: "Herkese açık test gateway'inin fiyatları şu an okunamadı; bu yüzden kur doldurulmadı.",
      rateExample: "örn. {rate}",
      facilitatorUrl: "Ödeme servisi adresi (URL)",
      facilitatorToken: "Ödeme servisi erişim anahtarı",
      facilitatorTokenHostedHint: "CSPR.cloud erişim anahtarın",
      facilitatorTokenOtherHint: "yalnızca ödeme servisin istiyorsa",
      optional: "isteğe bağlı",
    },
    tools: {
      title: "Araçlar ve fiyatlar",
      lead: "Her araca çağrı başına, ABD doları cinsinden fiyat ver. Fiyatı olmayan ve ücret alınmayanlar listesinde de bulunmayan bir araç, varsayılan bir fiyat belirlemedikçe alıcılardan gizlenir.",
      add: "Araç ekle",
      group: "Araç {n}",
      fallbackName: "araç {n}",
      name: "Araç adı",
      price: "Çağrı başına fiyat",
      description: "Açıklama",
      remove: "Kaldır: {name}",
      free: "Ücret alınmayan araçlar",
      freeHint: "virgülle ayrılmış; görünür ve ödeme yapmadan çağrılabilir",
      default: "Varsayılan fiyat",
      defaultHint: "diğer tüm araçlar için alınır; boş bırakırsan gizli kalırlar",
      examplePrefix: "örn. {value}",
      exampleDescription: "örnek ücretli araç",
      units: "= çağrı başına {amount} {symbol} ({raw} ham birim)",
      tokensFallback: "token",
    },
    issues: {
      assetEmpty: "token'ın paket hash'ini gir",
      rateInvalid: "pozitif bir sayı gir; örneğin {example}",
      rateEmpty: "bir ABD dolarının kaç tam token ettiğini gir",
      port: "{min} ile {max} arasında bir port gir",
      decimals: "{min} ile {max} arasında bir tam sayı gir",
      duplicate: "bu araç iki kez yazılmış",
      pricedAndFree: "\"{name}\" hem fiyatlı hem de ücret alınmayanlar listesinde",
    },
    config: {
      valid: "geçerli",
      issuesOne: "{n} sorun",
      issuesMany: "{n} sorun var",
      copyLabel: "cascet.config.json dosyası",
      fixPayTo: "önce payTo alanını düzelt",
      downloadBlocked: "cascet.config.json dosyasını indir: şu an olmaz, önce payTo alanını düzelt",
      download: "cascet.config.json dosyasını indir",
      paysTo: "Ödemelerin gideceği hesap: {account}.",
    },
    run: {
      title: "Çalıştır",
      getCasCet: "CasCet'i indir ve ödeme servisinin ağ ücretini ödeyecek bir anahtar oluştur:",
      getCasCetLabel: "indirme ve anahtar komutları",
      fund: "Ekrana yazılan açık anahtara test ağı CSPR'ı yükle: her kesinleştirmenin ağ ücreti buradan ödenir. Sonra ödeme servisini indirdiğin klasörden başlat:",
      facilitatorLabel: "ödeme servisi komutu",
      save: "Yukarıdaki ayarı sunucunun yanına <code>{file}</code> adıyla kaydet.",
      startSecond: "İkinci bir terminalde, o klasörden ücretli gateway'i başlat:",
      start: "O klasörden ücretli gateway'i başlat:",
      gatewayLabel: "gateway komutu",
      pinNote:
        "Bu komutlar, ödeme yolundaki güvenlik düzeltmelerini içeren ilk sürüm olan {version} sürümüne sabitlenmiştir. 0.1.0 npm'de kullanımdan kaldırıldı ve izin listelerini ve limitleri yok sayar.",
      buyerLink: "Bu gateway için bir alıcı kur",
      buyerLinkMissing:
        "Alıcı kurulum bağlantısı almak için yukarıya gateway'inin herkese açık https adresini ekle. Bağlantı, alıcı kurulumunu satıcı hesabın, token'ın, çağrı başına limit olarak en yüksek fiyatın ve oturum limiti olarak bu fiyattan on çağrı doldurulmuş şekilde açar.",
    },
  },
};
