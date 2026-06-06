# Panduan Integrasi Odoo 18 x Midtrans (Point of Sale)

Dokumen ini berisi langkah-langkah lengkap untuk mengintegrasikan Odoo 18 dengan Midtrans sebagai penyedia pembayaran di Point of Sale (POS).

---

## 1. Persiapan Lingkungan (Docker)

Modul ini membutuhkan library `midtrans-client` versi Python. Pastikan Docker kamu sudah menginstal library ini.

### Dockerfile
Pastikan `Dockerfile` kamu memiliki baris berikut:
```dockerfile
FROM odoo:18
USER root
RUN apt-get update && apt-get install -y python3-pip
RUN pip3 install --break-system-packages midtransclient
USER odoo
```

### Jalankan Build:
```bash
sudo docker compose up --build -d
```

---

## 2. Instalasi Modul di Odoo

1.  **Izin Akses Folder**: Pastikan folder `extra-addons` dapat dibaca oleh Odoo.
    ```bash
    sudo chown -R $USER:$USER .
    sudo chmod -R 755 extra-addons/
    ```
2.  **Aktifkan Developer Mode**: Pergi ke **Settings** > Scroll ke bawah > **Activate Developer Mode**.
3.  **Update Apps List**: Pergi ke menu **Apps** > Klik **Update Apps List** di bar atas.
4.  **Cari & Instal**: Hapus filter "Apps" di kolom pencarian, cari `Midtrans`, lalu klik **Activate**.

---

## 3. Konfigurasi Midtrans (Sandbox/Production)

1.  Dapatkan API Key dari [Dashboard Midtrans](https://dashboard.midtrans.com/).
2.  Di Odoo, buka **Accounting** > **Configuration** > **Payment Providers**.
3.  Pilih **Midtrans**.
4.  Atur **State**:
    *   **Test Mode**: Untuk pengujian (Sandbox).
    *   **Enabled**: Untuk transaksi asli (Production).
5.  Masukkan **Server Key** dan **Client Key**.
6.  Pastikan opsi **Production Environment** dicentang hanya jika menggunakan akun Production.

---

## 4. Konfigurasi Point of Sale (POS)

1.  Buka **Point of Sale** > **Configuration** > **Payment Methods**.
2.  Buat metode pembayaran baru (Contoh nama: `Midtrans Payment`).
3.  Centang opsi **Enable Midtrans Payment**.
4.  Buka **Point of Sale** > **Configuration** > **Settings**.
5.  Pilih POS kamu (Shop), lalu tambahkan `Midtrans Payment` ke daftar **Payment Methods**.
6.  Klik **Save**.

---

## 5. Cara Penggunaan di Kasir

1.  Buka sesi POS baru.
2.  Pilih produk dan klik **Payment**.
3.  Klik tombol **Midtrans Payment**.
4.  Akan muncul popup pilihan metode (QRIS, GoPay, Bank Transfer, dll).
5.  Pilih metode, selesaikan pembayaran di jendela *Snap* yang muncul.
6.  Setelah sukses, saldo pembayaran di Odoo akan terisi otomatis.
7.  Klik **Validate** untuk menyelesaikan transaksi.

---

## Troubleshooting
*   **Layar Putih/Error JS**: Lakukan Hard Refresh browser (`Ctrl + F5`).
*   **Error 401**: API Key salah atau tertukar antara Sandbox dan Production.
*   **Internal Server Error**: Cek log docker dengan `docker compose logs -f odoo`.
