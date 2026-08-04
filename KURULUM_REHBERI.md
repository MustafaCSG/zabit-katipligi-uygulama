# 💻 M58 BİLİŞİM - İnternetsiz Sınıf İçi Klavye Sınav Sistemi
## 📋 Diğer Bilgisayarlara Kurulum ve Kullanım Rehberi

Bu sistem, hiçbir **internet bağlantısına ihtiyaç duymadan**, bir sınıftaki 10-15 öğrenci ve 1 öğretmenin aynı Wi-Fi, Mobil Erişim Noktası (Hotspot) veya LAN kablosu üzerinden ortak klavye sınavı yapabilmesini sağlar.

---

### 📦 1. Başka Bir Bilgisayara Aktarma (Taşıma)

1. Masaüstünüzdeki `klavye2` klasörünü bir **USB Belleğe (Flash Bellek)** kopyalayın.
2. Klasörü sınavın yapılacağı **Ana Bilgisayara (Öğretmen Bilgisayarı)** yapıştırın.

---

### ⚙️ 2. Otomatik Node.js Kurulum Özelliği

`baslat.bat` dosyası geliştirilmiştir:
- **Node.js Yüklü İse**: Otomatik algılar ve doğrudan sınav sunucusunu başlatır.
- **Node.js Yüklü Değilse**: 
  1. Klasör içinde `node-installer.msi` paketi varsa onu sessizce kurar.
  2. Yoksa internet üzerinden otomatik Node.js paketini indirip arka planda kurar.

*(İsteğe bağlı: İnternetsiz ortamlarda tamamen 0 saniyede otomatik kurulum için Node.js kurulum dosyasını [nodejs.org](https://nodejs.org) adresinden indirip `klavye2` klasörünün içine `node-installer.msi` adıyla kaydedebilirsiniz).*

---

### 🌐 3. Sınıf İçi İnternetsiz Ağ Bağlantısı Yapma

Öğrencilerin öğretmen bilgisayarına bağlanabilmesi için tüm cihazların **aynı ağda** olması gerekir (İnternet paketi **olması gerekmez**):

- **Seçenek A (Wi-Fi Modem / Router)**: Tüm bilgisayarlar sınıftaki modeme Wi-Fi veya kablo ile bağlansın.
- **Seçenek B (Cep Telefonu Hotspot)**: Öğretmen telefonunun "Kişisel Erişim Noktası / Hotspot" özelliğini açsın (mobil veriyi kapatabilirsiniz). Öğrenciler bu Wi-Fi'ye bağlansın.

---

### 🚀 4. Sınavı Başlatma ve Kullanım

1. Öğretmen bilgisayarında `klavye2` klasörü içindeki **`baslat.bat`** dosyasına çift tıklayın.
2. Siyah pencere açılacak ve öğretmen ekranında tarayıcı otomatik açılacaktır.
3. Siyah pencerede çıkan yerel IP adresi öğrencilere duyurulur. Örneğin:
   `👉 http://192.168.1.37:3000`
4. Öğrenciler kendi bilgisayarlarındaki tarayıcıdan (Chrome, Edge vb.) bu adresi yazarak doğrudan sınıfa bağlanır, adını girer ve sınava katılır!

---

### 🏆 5. Sınav Sonu ve Excel İndirme
- Sınav süresi bittiğinde öğrencilerin ekranında kendi detaylı sonuçları görünür.
- Öğretmen ekranında hem kendi sonucu hem de altında **tüm sınıfın canlı sıralaması ve detayları** açılır.
- Mavi **"📥 Excel / CSV İndir"** butonuna basarak tüm sınıfın sınav sonuçlarını tek tıkla kaydedebilirsiniz.
