# FilmMatch Gizlilik Politikası / Privacy Policy

_Son güncelleme / Last updated: [YAYIN TARİHİ / RELEASE DATE]_

[English below](#english)

## Türkçe

FilmMatch, iki kişinin birlikte izleyecekleri filmi seçmesine yardım eden bir uygulamadır. Hesap açmanız gerekmez; reklam, analiz veya izleme aracı kullanmayız.

### Topladığımız veriler

| Veri | Nerede tutulur | Neden |
|------|----------------|-------|
| Anonim kullanıcı kimliği (rastgele bir kimlik, adınız veya e-postanız değil) | Firebase Authentication (Google) | Oturumda kimin hangi oyu verdiğini ayırt etmek |
| Oturum bilgileri: oda kodu, katılımcıların anonim kimlikleri, seçtiğiniz avatar, mod ve platformlar, telefonunuzun ayarlarından anlaşılan ülke | Cloud Firestore (Google) | İki telefonu aynı oturumda eşzamanlı tutmak |
| "Bize Seç" cevaplarınız: ruh hali, film zevkiniz, sevdiğiniz bir film, istemediğiniz temalar ve yazdığınız serbest metin | Cloud Firestore; öneri üretmek için Cloudflare Workers AI'a gönderilir | Size ve partnerinize film önermek |
| Film oylarınız (beğendim / geçtim) ve telefonunuzun film listesini en son ne zaman gösterdiği | Cloud Firestore | Karşılıklı beğenileri bulmak ve size ulaşılamadığında partnerinize bildirmek |
| Dil tercihiniz, "Bize Seç" için verdiğiniz onay ve girdiğiniz odaların kimlikleri | Yalnızca cihazınızda | Uygulamayı seçtiğiniz dilde göstermek, onayı yeniden sormamak ve istediğinizde odalardaki verilerinizi silebilmek |

Girdiğiniz ad yalnızca cihazınızda kullanılır, sunucularımıza gönderilmez.

Uygulama film bilgileri ve afişler için TMDB'ye, öneriler için Cloudflare'e bağlanır. Sevdiğiniz film sorusunda yazdığınız metin, film aramak için TMDB'ye gönderilir. Film listesi için ülke ve seçtiğiniz platformlar da TMDB'ye, "Bize Seç"te platform seçtiyseniz ikisi Cloudflare'e de gönderilir. Bu hizmetler, her internet isteğinde olduğu gibi, IP adresinizi görebilir. Cloudflare, kötüye kullanımı önlemek için IP adresini kısa süreli istek sınırı kontrolünde kullanır.

### Saklama süresi

Oturumlar oluşturulduktan 24 saat sonra geçersiz olur ve otomatik olarak silinir. Bu kaldırma işlemi Firestore tarafından genellikle sonraki 24 saat içinde yapılır.

### Paylaşım

Verilerinizi satmayız ve reklam amacıyla paylaşmayız. Veriler yalnızca uygulamanın çalışması için kullandığımız hizmet sağlayıcılarla işlenir: Google (Firebase), Cloudflare ve TMDB.

### Çocuklar

FilmMatch 13 yaşın altındaki çocuklara yönelik değildir.

### Haklarınız ve iletişim

Ana ekrandaki "Verilerimi sil" düğmesi şunları kalıcı olarak siler: bu telefonla girdiğiniz odalardaki "Bize Seç" cevaplarınız ve oylarınız, bu odalara önerilen filmler, anonim kullanıcı kaydınız ve telefondaki uygulama verileri. Açık odanız varsa kapanır. Partnerinizin cevapları ve oyları silinmez. Oda kaydında oda kodu, tarihler, ülke, mod, platformlar ve artık hiçbir kullanıcıya ait olmayan rastgele kimliğiniz kalır.

Uygulamayı kaldırıp yeniden kurarsanız veya anonim kullanıcı kaydınız başka bir nedenle kaybolursa düğme eski odalardaki verilerinizi silemez. Verilerinizin silinmesini istemek veya soru sormak için: [İLETİŞİM E-POSTASI]

---

## English

FilmMatch helps two people pick a film to watch together. You don't need an account, and we don't use advertising, analytics or tracking tools.

### Data we collect

| Data | Where it is stored | Why |
|------|--------------------|-----|
| Anonymous user ID (a random ID, not your name or email) | Firebase Authentication (Google) | To tell participants' votes apart |
| Session data: room code, participants' anonymous IDs, chosen avatar, mode and platforms, the country your phone's settings suggest | Cloud Firestore (Google) | To keep both phones in sync |
| Your "Pick for Us" answers: mood, film taste, a film you love, themes to avoid and any free text you type | Cloud Firestore; sent to Cloudflare Workers AI to generate suggestions | To suggest films for you and your partner |
| Your votes (like / pass) and when your phone last showed the film list | Cloud Firestore | To find mutual likes, and to tell your partner when you cannot be reached |
| Your language preference, your consent for "Pick for Us" and the IDs of the rooms you used | On your device only | To show the app in your language, not to ask for consent again, and to be able to delete your data in those rooms |

The name you enter is used on your device only and is never sent to our servers.

The app connects to TMDB for film data and posters, and to Cloudflare for suggestions. The text you type for your favourite film is sent to TMDB to search for it. To list films, the country and any platforms you chose are also sent to TMDB, and in "Pick for Us" with platforms, both also go to Cloudflare. Like any internet request, these services can see your IP address. Cloudflare uses it briefly for rate limiting to prevent abuse.

### Retention

Sessions expire 24 hours after they are created and are then deleted automatically, usually within the following 24 hours.

### Sharing

We don't sell your data or share it for advertising. It is processed only by the service providers the app needs to work: Google (Firebase), Cloudflare and TMDB.

### Children

FilmMatch is not directed at children under 13.

### Your rights and contact

The "Delete my data" button on the home screen permanently deletes your "Pick for Us" answers and your votes in the rooms you used on this phone, the films suggested to those rooms, your anonymous user record and the app's data on the phone. A room that is still open ends. Your partner's answers and votes are not deleted. The room record keeps the room code, dates, country, mode, platforms and your random ID, which no longer belongs to any user.

If you uninstall the app and install it again, or your anonymous user record is lost for another reason, the button cannot delete your data in earlier rooms. To ask for your data to be deleted, or for any question: [CONTACT EMAIL]
