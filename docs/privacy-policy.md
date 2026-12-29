# [UYGULAMA ADI / APP NAME]: Gizlilik Politikası / Privacy Policy

_Son güncelleme / Last updated: [YAYIN TARİHİ / RELEASE DATE]_

[Türkçe](#türkçe) · [English](#english)

## Türkçe

[UYGULAMA ADI], iki kişinin birlikte izleyecekleri filmi seçmesine yardım eden bir uygulamadır. Hesap açmanız gerekmez; reklam, analiz veya izleme aracı kullanmayız. Uygulamanın geliştiricisi ve verilerinizin sorumlusu: [GELİŞTİRİCİ ADI], [İLETİŞİM E-POSTASI].

### Topladığımız veriler

| Veri | Nerede tutulur | Neden |
|------|----------------|-------|
| Anonim kullanıcı kimliği (rastgele bir kimlik, adınız veya e-postanız değil) | Firebase Authentication (Google) | Odada kimin hangi oyu verdiğini ayırt etmek |
| Oda bilgileri: oda kodu, katılımcıların anonim kimlikleri, seçtiğiniz mod ve platformlar, telefonunuzun ayarlarından anlaşılan ülke | Cloud Firestore (Google) | İki telefonu aynı odada eşzamanlı tutmak |
| "Bize Seç" cevaplarınız: ruh hali, film zevkiniz, sevdiğiniz bir film, istemediğiniz temalar ve yazdığınız serbest metin | Cloud Firestore; öneri üretmek için Cloudflare Workers AI'a gönderilir | Size ve partnerinize film önermek |
| Film oylarınız (beğendim / geçtim) ve telefonunuzun film listesini en son ne zaman gösterdiği | Cloud Firestore | Karşılıklı beğenileri bulmak ve size ulaşılamadığında partnerinize bildirmek |
| Dil tercihiniz, "Bize Seç" için verdiğiniz onay ve girdiğiniz odaların kimlikleri | Yalnızca cihazınızda | Uygulamayı seçtiğiniz dilde göstermek, onayı yeniden sormamak ve istediğinizde odalardaki verilerinizi silebilmek |

Girdiğiniz ad yalnızca cihazınızda kullanılır, sunucularımıza gönderilmez.

Uygulama film bilgileri ve afişler için TMDB'ye, öneriler için Cloudflare'e bağlanır. Sevdiğiniz film sorusunda yazdığınız metin, film aramak için TMDB'ye gönderilir. Film listesi için ülke ve seçtiğiniz platformlar da TMDB'ye, "Bize Seç"te platform seçtiyseniz ikisi Cloudflare'e de gönderilir. Bu hizmetler, her internet isteğinde olduğu gibi, IP adresinizi görebilir. Cloudflare, kötüye kullanımı önlemek için IP adresini kısa süreli istek sınırı kontrolünde kullanır.

### Verilerinizi kim görür

Odadaki iki telefon, oda bilgilerini, oyları ve "Bize Seç" cevaplarını eşzamanlı alır. Uygulama partnerinize ortak beğendiğiniz filmleri, listeyi bitirip bitirmediğinizi ve size ulaşılıp ulaşılamadığını gösterir; tek tek oylarınızı ve cevaplarınızı göstermez. "Bize Seç" önerilerinin gerekçeleri cevaplarınızdan izler taşıyabilir.

### Saklama süresi

<!-- True while the Firestore TTL policy is off. Once it is on: "Odalar 24 saat sonra geçersiz olur ve genellikle sonraki 24 saat içinde otomatik olarak silinir." -->

Odalar oluşturulduktan 24 saat sonra geçersiz olur. Oda kayıtları otomatik olarak silinmez. Verilerinizi "Verilerimi sil" düğmesiyle istediğiniz zaman silebilirsiniz. Neyin silindiği ve neyin kaldığı [aşağıda](#verilerinizi-silme) yazıyor.

### Güvenlik

Veriler internette şifreli bağlantıyla (HTTPS) taşınır. "Bize Seç" cevaplarını ve oyları uygulamayı kullananlardan yalnızca aynı odadaki iki kişi okuyabilir.

### Paylaşım

Verilerinizi satmayız ve reklam amacıyla paylaşmayız. Veriler yalnızca uygulamanın çalışması için kullandığımız hizmet sağlayıcılarla işlenir: Google (Firebase), Cloudflare ve TMDB. Bu şirketler verileri yaşadığınız ülkenin dışında da işleyebilir.

### Çocuklar

[UYGULAMA ADI] 13 yaşın altındaki çocuklara yönelik değildir.

### Verilerinizi silme

Ana ekrandaki "Verilerimi sil" düğmesi şunları kalıcı olarak siler: bu telefonla girdiğiniz odalardaki "Bize Seç" cevaplarınız ve oylarınız, bu odalara önerilen filmler, anonim kullanıcı kaydınız ve telefondaki uygulama verileri. Açık odanız varsa kapanır. Partnerinizin cevapları ve oyları silinmez. Oda kaydında oda kodu, tarihler, ülke, mod, platformlar ve artık hiçbir kullanıcıya ait olmayan rastgele kimliğiniz kalır.

Uygulamayı kaldırıp yeniden kurarsanız veya anonim kullanıcı kaydınız başka bir nedenle kaybolursa düğme eski odalardaki verilerinizi silemez.

### Haklarınız ve iletişim

"Bize Seç" cevaplarınız yapay zekâya yalnızca siz kabul ederseniz gönderilir. Kabul etmezseniz diğer modları kullanabilirsiniz. Verileriniz hakkında bilgi almak, bir kopyasını, düzeltilmesini veya silinmesini istemek ya da soru sormak için: [İLETİŞİM E-POSTASI]. Adınızı ve e-postanızı kayıtlarda tutmadığımız için, bir kaydın size ait olduğunu bazen belirleyemeyebiliriz. Yaşadığınız ülkenin veri koruma kurumuna da şikâyette bulunabilirsiniz.

### Değişiklikler

Bu politika değişirse yeni metni bu sayfada yayımlar ve üstteki tarihi güncelleriz.

---

## English

[APP NAME] helps two people pick a film to watch together. You don't need an account, and we don't use advertising, analytics or tracking tools. The developer of the app, responsible for your data: [DEVELOPER NAME], [CONTACT EMAIL].

### Data we collect

| Data | Where it is stored | Why |
|------|--------------------|-----|
| Anonymous user ID (a random ID, not your name or email) | Firebase Authentication (Google) | To tell participants' votes apart |
| Room data: room code, participants' anonymous IDs, chosen mode and platforms, the country your phone's settings suggest | Cloud Firestore (Google) | To keep both phones in the room in sync |
| Your "Pick for Us" answers: mood, film taste, a film you love, themes to avoid and any free text you type | Cloud Firestore; sent to Cloudflare Workers AI to generate suggestions | To suggest films for you and your partner |
| Your votes (like / pass) and when your phone last showed the film list | Cloud Firestore | To find mutual likes, and to tell your partner when you cannot be reached |
| Your language preference, your consent for "Pick for Us" and the IDs of the rooms you used | On your device only | To show the app in your language, not to ask for consent again, and to be able to delete your data in those rooms |

The name you enter is used on your device only and is never sent to our servers.

The app connects to TMDB for film data and posters, and to Cloudflare for suggestions. The text you type for your favourite film is sent to TMDB to search for it. To list films, the country and any platforms you chose are also sent to TMDB, and in "Pick for Us" with platforms, both also go to Cloudflare. Like any internet request, these services can see your IP address. Cloudflare uses it briefly for rate limiting to prevent abuse.

### Who can see your data

Both phones in a room receive the room data, the votes and the "Pick for Us" answers to stay in sync. The app shows your partner the films you both like, whether you have finished the list and whether you can be reached, but not your individual votes or answers. The reasons given for "Pick for Us" films may reflect your answers.

### Retention

<!-- True while the Firestore TTL policy is off. Once it is on: "Rooms expire after 24 hours and are then deleted automatically, usually within the following 24 hours." -->

Rooms expire 24 hours after they are created. Room records are not deleted automatically. You can delete your data at any time with "Delete my data". What is deleted and what remains is described [below](#deleting-your-data).

### Security

Data travels over encrypted connections (HTTPS). Among the users of the app, only the two people in a room can read its "Pick for Us" answers and votes.

### Sharing

We don't sell your data or share it for advertising. It is processed only by the service providers the app needs to work: Google (Firebase), Cloudflare and TMDB. These companies may process data outside your country.

### Children

[APP NAME] is not directed at children under 13.

### Deleting your data

The "Delete my data" button on the home screen permanently deletes your "Pick for Us" answers and your votes in the rooms you used on this phone, the films suggested to those rooms, your anonymous user record and the app's data on the phone. A room that is still open ends. Your partner's answers and votes are not deleted. The room record keeps the room code, dates, country, mode, platforms and your random ID, which no longer belongs to any user.

If you uninstall the app and install it again, or your anonymous user record is lost for another reason, the button cannot delete your data in earlier rooms.

### Your rights and contact

Your "Pick for Us" answers are sent to the AI only if you agree. If you don't, you can use the other modes. To ask what data we hold, to get a copy, to have it corrected or deleted, or for any question: [CONTACT EMAIL]. Because we don't store your name or email, we may not always be able to tell which record is yours. You can also complain to the data protection authority where you live.

### Changes

If this policy changes, we publish the new text on this page and update the date at the top.
