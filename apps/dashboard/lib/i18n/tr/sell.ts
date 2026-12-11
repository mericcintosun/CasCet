import type { SellDictionary } from "../en/sell";

/** /sell metinleri (Türkçe). Kaynak: copy-deck-final.md, bölüm 5. */
export const sell: SellDictionary = {
  meta: {
    title: "Araçlarını yapay zekâ ajanlarına sat",
    description:
      "MCP sunucundaki her araca çağrı başına bir fiyat koy; kodunu değiştirmeden, ödemeni doğrudan Casper hesabına al.",
  },
  heading: "Araçlarını yapay zekâ ajanlarına sat",

  header: {
    eyebrow: "Veri ya da yapay zekâ aracı olan ekipler için",
    title: "Araçlarını yapay zekâ ajanlarına sat",
    lead: "CasCet kullanan ajanlar bir bütçeyle gelir; bu yüzden sahipleri ödeme yapmalarına izin verir. MCP sunucundaki her araca fiyat koy, ödemeni çağrı başına ve doğrudan Casper hesabına al.",
    applyButton: "Ortaklık teklifine bak",
    diyButton: "Test ağında kendin kur",
  },

  steps: {
    eyebrow: "Satış nasıl işler",
    title: "Üç adım, <em>kodunda hiçbir değişiklik yok</em>",
    lead: "CasCet'in gateway'i, MCP sunucunun önünde çalıştırdığın küçük bir ödeme kapısıdır. Her çağırandan ödeme ister ve çağrıyı senin sunucuna iletir.",
    railLabel: "Üç adım",
    stepOf: "Adım {n} / {total}",
    copyLabel: "gateway komutu",
    wrap: {
      title: "Bağla",
      body: "MCP sunucunun önüne tek bir komut: yerel (stdio) ya da uzak (Streamable HTTP). Fiyat vermediğin ve ücret alınmayanlar listesine eklemediğin araçlar gizli kalır.",
      codeCaption: "Ücretli gateway'i çalıştır",
    },
    price: {
      title: "Fiyatla",
      body: "Her araç için, ABD doları cinsinden. Gateway her fiyatı, senin belirlediğin kurla bir token tutarına çevirir.",
      codeCaption: "cascet.config.json, kısa bir bölüm",
    },
    paid: {
      title: "Ödemeni al",
      body: "Her ödeme, alıcının anahtarından doğrudan Casper hesabına gider. CasCet onu hiçbir zaman tutmaz.",
    },
    priceLimitNote:
      "CasCet alıcıları çağrı başına en fazla ne ödeyeceklerini belirler. Bunun üstündeki bir fiyat, daha hiçbir şey imzalanmadan reddedilir; bu yüzden fiyatlarını sabit tut, değişiklikleri önceden duyur.",
  },

  apply: {
    eyebrow: "Tasarım ortakları",
    title: "<em>Üç tasarım ortağımızdan</em> biri ol",
    when: "Ocak–Mart 2027",
    lead: "Araçlarını ajanlara satmaya başlayacak üç ekibe destek oluyor, onlardan öğreniyoruz.",
    offer: {
      for: { term: "Kimler için", detail: "Ajanların tekrar tekrar çağırdığı veri ya da yapay zekâ araçlarına sahip ekipler." },
      get: {
        term: "Ne alırsın",
        detail:
          "CasCet'in geliştiricisinden kurulum desteği, fiyat seçiminde yardım, <link>Ücretli araçlar</link> sayfasında yer, kendi dokümanların için bir alıcı bağlantısı ve iki haftada bir geri bildirim görüşmesi.",
      },
      ask: {
        term: "Senden istediklerimiz",
        detail:
          "Bir MCP sunucusu (ya da onun planı), ödemeleri alacağın bir Casper hesabı, dürüst geri bildirim ve sonuçları birlikte yayımlamadan önce onayın.",
      },
      goal: {
        term: "İlk görüşmenin hedefi",
        detail: "Sunucunun test ağında çağrı başına ödeme alması ve ilk ödemenin Casper'da kesinleşmesi.",
      },
    },
  },

  faq: {
    eyebrow: "SSS",
    title: "Karar vermeden önce",
    items: {
      payWith: {
        q: "Alıcılar neyle öder?",
        a: "Bugün Casper test ağında, değeri olmayan test token'larıyla öderler. Ocak 2027'de planlanan ana ağda ise resmî Wrapped CSPR ile, doğrudan senin hesabına öderler. Fiyatları ABD doları cinsinden sen belirlersin; gateway bunları, senin belirleyip güncel tuttuğun kurla çevirir. {csprUsd}",
      },
      cost: {
        q: "Maliyeti ne?",
        a: "{fee} Wrapped CSPR ile yapılan her ödemenin ayrıca yaklaşık 1,1 ile 1,5 CSPR arası bir Casper ağ ücreti vardır. Bunu alıcı değil, ödemeyi kesinleştiren servis (facilitator) öder: CSPR.cloud'un barındırdığı facilitator ya da kendi çalıştırdığın facilitator.",
      },
      speed: {
        q: "Ücretli bir çağrı ne kadar hızlı?",
        a: "Milisaniyeler değil, saniyeler: test ağındaki 27 ödememizde 4 ile 14 saniye arası, ortanca 11 saniye. Alıcı, sonucu ödeme Casper'da kesinleşince alır.",
      },
      charged: {
        q: "Bir çağrı ne zaman ücretlendirilir?",
        a: "Varsayılan olarak önce araç çalışır; alıcı yalnızca çağrı başarılı olursa öder. Önce ödeme alacak şekilde ayarladığın bir araçta (<code>{flag}</code>) ödeme, araç çalışmadan kesinleşir; bundan sonra başarısız olan bir çağrının ücreti iade edilmez.",
      },
      changes: {
        q: "Bir fiyatı ya da aracı değiştirirsem ne olur?",
        a: "Şu an her alıcının CasCet köprüsü, yeni ya da değişmiş bir aracı (yeni bir fiyat da dahil) alıcı onaylayana kadar bekletir. Bu yüzden değişikliklerini toplu yap ve öncesinde alıcılarına haber ver.",
      },
      apiKey: {
        q: "API anahtarı isteyen uzak bir sunucuyu bağlayabilir miyim?",
        a: "Henüz HTTP üzerinden olmaz: gateway, bağladığı sunucuya istek başlığı göndermiyor. Bunun yerine sunucuyu yerel bir süreç olarak çalıştır ve anahtarı ortam değişkenlerine koy (ayarındaki <code>{envKey}</code>).",
      },
      sales: {
        q: "Satışlarımı kim görebilir?",
        a: "Her ödeme herkese açık bir Casper işlemidir; yani hesabına gelen ödemeleri herkes görebilir. Gateway'in ayrıca ücretli çağrıların kaydını tutar: alıcı hesabı, araç, tutar, zaman ve işlem. {cli} ile gateway'ine erişebilen herkes bu kaydı <code>{path}</code> adresinden okuyabilir; henüz giriş (login) yok. <link>Bu kaydı sunan koda</link> bak.",
      },
      continuity: {
        q: "CasCet durursa ne olur?",
        a: "Kod açık kaynak (Apache-2.0) ve CasCet paranı hiçbir zaman tutmaz. Ödemeler CSPR.cloud'un barındırdığı facilitator ya da kendi çalıştırdığın bir facilitator üzerinden kesinleşir; yani çalıştırdığın gateway çalışmaya devam eder.",
      },
      audit: {
        q: "CasCet'in bağımsız bir güvenlik denetimi var mı?",
        a: "{security}. Ödeme yolunda parayı tutan bir CasCet sözleşmesi yok: her ödeme, alıcıdan sana tek bir token transferidir. Ayrıntılar <link>güvenlik politikasında</link> (İngilizce).",
      },
    },
  },

  diy: {
    eyebrow: "Kendin yap",
    title: "Tek başına mı başlamak istiyorsun?",
    lead: "Bu form, Casper test ağı için gateway'in kendi kurallarına göre kontrol edilmiş bir <code>{file}</code> dosyası ve onu çalıştıran komutları yazar. Araçlarının kodu olduğu gibi kalır.",
    note: "Kendi facilitator'ını çalıştırmak için CasCet kaynak kodunun bir kopyası, barındırılan facilitator ve resmî test Wrapped CSPR için de bir CSPR.cloud erişim anahtarı gerekir.",
    trigger: "Kendin kur (test ağı)",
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
        "x402, açık anahtara değil, bir <strong>hesap hash'ine</strong> öder: <code>00</code> + 64 onaltılık karakter ya da <code>account-hash-…</code>. Bir açık anahtar (<code>01…</code> / <code>02…</code>) yapıştırırsan burada dönüştürülür; istersen <code>{command}</code> komutunu da çalıştırabilirsin. Bir sözleşme paketine (<code>hash-…</code>) ödeme yapılamaz.",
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
      title: "Token ve facilitator",
      lead: "Facilitator, her ödemeyi kontrol edip kesinleştiren servistir. Token'ını kesinleştirebilecek bir kurulum seç.",
      tabsLabel: "Ödeme kesinleştirme kurulumu",
      selfHostedTab: "Kendi sunucunda · {token}",
      hostedTab: "Barındırılan · {token}",
      wcsprTestnet: "Wrapped CSPR (resmî, test ağı)",
      selfHosted1:
        "{token}, <code>transfer_with_authorization</code> içinde bir <code>amount</code> argümanı alır; bu yüzden onu yalnızca CasCet'in kendi facilitator'ı kesinleştirir. Bu facilitator'ı gateway'inin yanında, CasCet kaynak kodunun bir kopyasından çalıştırırsın: komutlar Çalıştır kartında.",
      selfHosted2:
        "{url} adresini dinler, her kesinleştirmenin ağ ücretini test ağı CSPR'ı yüklediğin bir anahtardan öder ve yalnızca <code>{env}</code> içindeki hesaba ödeme yapar (bkz. <link>docs/onchain.md</link>, İngilizce).",
      hosted1:
        "Barındırılan facilitator (<code>{host}</code>) için CSPR.cloud erişim anahtarın gerekir. Yalnızca <code>transfer_with_authorization</code> fonksiyonu <code>value</code> alan CEP-3009 token'larını kesinleştirir; aşağıda doldurulan {token} gibi. {otherToken} orada kesinleşemez: her kesinleştirme geri alınır.",
      hosted2:
        "Ayar ayrıca herkese açık bir Casper test ağı düğümü de belirtir (<code>{key}</code>); böylece gateway, barındırılan facilitator doğrulamadan önce her ödemeyi zincir üzerinde kontrol eder.",
      assetHash: "Token paket hash'i",
      assetHashHint: "transfer_with_authorization içeren CEP-18 token",
      assetName: "Token adı",
      assetNameHint: "token'ın zincirdeki adıyla aynı olmalı (ödeme izninde imzalanır)",
      symbol: "Sembol",
      decimals: "Ondalık basamak",
      rate: "ABD doları başına token (tokensPerUsd)",
      rateHint: "Bir ABD dolarının kaç tam token ettiği. Gateway her dolar fiyatını bu kurla çevirir; bu yüzden kuru güncel tut.",
      rateLive: "Herkese açık test gateway'i bu token için <strong>{rate}</strong> kullanıyor ({date} fiyatları).",
      rateUnread: "Herkese açık test gateway'inin fiyatları şu an okunamadı; bu yüzden kur doldurulmadı.",
      rateExample: "örn. {rate}",
      facilitatorUrl: "Facilitator adresi (URL)",
      facilitatorToken: "Facilitator erişim anahtarı",
      facilitatorTokenHostedHint: "CSPR.cloud erişim anahtarın",
      facilitatorTokenOtherHint: "yalnızca facilitator'ın istiyorsa",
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
      assetEmpty: "CEP-18 token'ının paket hash'ini gir",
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
      getCasCet: "CasCet'i indir ve facilitator'ın ağ ücretini ödeyecek bir anahtar oluştur:",
      getCasCetLabel: "indirme ve anahtar komutları",
      fund: "Ekrana yazılan açık anahtara test ağı CSPR'ı yükle: her kesinleştirmenin ağ ücreti buradan ödenir. Sonra facilitator'ı indirdiğin klasörden başlat:",
      facilitatorLabel: "facilitator komutu",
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
