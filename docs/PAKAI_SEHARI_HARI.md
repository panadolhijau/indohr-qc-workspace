# Pakai sehari-hari, API key, dan kalau template Nokia berubah

Ditulis buat pemula. Ikuti urutannya.

## 1. Apa yang "hilang" kalau VS Code ditutup?

VS Code cuma **editor** (kayak Word buat kode). Aplikasinya sendiri baru hidup kalau lo menjalankannya, dan mati kalau jendela terminalnya ditutup. Tapi data lo aman:

| Hal | Setelah VS Code / aplikasi ditutup |
|---|---|
| File proyek (kode, template, `.env.local` berisi API key) | **Tetap ada** di folder lo |
| Progress review (foto yang lo confirm, isi field ATP) | **Tetap ada**, disimpan di browser lo. Muncul tombol "Restore saved review" kalau lo upload ZIP yang SAMA lagi |
| Hasil analisis AI | Tetap ada di browser (nggak ditagih ulang untuk foto yang sama) |
| File Word hasil generate | Ada di folder Downloads |
| Aplikasi yang berjalan di `localhost:5173` | **Mati**. Tinggal dijalankan lagi |

Progress hilang HANYA kalau: lo hapus data browsing (cookies/site data), pindah ke browser lain atau ke komputer lain, atau pakai jendela incognito. Kalau mau aman, pakai Recovery, lalu Export review file.

## 2. Cara menjalankan lagi besok (pilih satu)

### Cara A: klik dua kali (paling gampang, tanpa VS Code)
1. Buka folder proyek di File Explorer.
2. Klik dua kali **START_QC.bat**.
3. Jendela hitam terbuka, browser terbuka sendiri. **Jangan tutup jendela hitamnya** selama kerja.
4. Selesai kerja: tutup jendela hitam itu. Aplikasi berhenti.

### Cara B: lewat VS Code
1. Buka VS Code (biasanya langsung membuka proyek terakhir; kalau nggak: File, Open Recent).
2. Menu **Terminal, New Terminal**.
3. Ketik `npm.cmd run dev` lalu Enter.
4. Buka http://localhost:5173 di browser.
5. Selesai: klik terminal, tekan Ctrl+C.

Yang cuma sekali dulu (jangan diulang): `npm.cmd install`, bikin `.env.local`. Itu sudah selesai.

## 3. API key, step by step

**Claude Pro/Max itu TIDAK ada hubungannya.** Itu langganan buat chat. Aplikasi ini butuh **API**, yang ditagih terpisah per pemakaian (per token). Jadi lo nggak perlu langganan Pro.

Dan AI itu **opsional**. Tanpa API key, aplikasi tetap jalan: upload ZIP, lihat semua foto, pilih manual, isi field, generate Word. Yang hilang cuma saran otomatis.

Kalau mau pakai AI:
1. **Tanya atasan dulu** siapa yang bayar dan apakah boleh. Pakai akun perusahaan, bukan kartu pribadi, karena foto-foto proyek Nokia dikirim ke penyedia AI.
2. Buka konsol developer Anthropic (cari "Anthropic Console"; alamatnya bisa `console.anthropic.com` atau `platform.claude.com`, nanti dialihkan sendiri). Daftar/login.
3. Di bagian **Billing**, isi kredit kecil (prepaid). Cukup kecil: estimasi sekitar $0,08 sampai $0,17 per 300 foto, jadi $5 kira-kira cukup untuk puluhan arsip. Itu estimasi, bukan jaminan.
4. Di bagian billing/limits, **pasang batas pengeluaran bulanan** (spend limit).
5. Di bagian **API keys**, buat key baru. **Salin saat muncul** (biasanya cuma tampil sekali).
6. Di folder proyek, buka file `.env.local` (kalau belum ada: PowerShell, `Copy-Item .env.example .env.local`). Isi: `ANTHROPIC_API_KEY=` lalu tempel key-nya (tanpa kutip, tanpa spasi). Simpan (Ctrl+S).
7. Jalankan ulang aplikasinya (tutup lalu START_QC.bat lagi).
8. Di tab **Overview**, klik **Test connection**. Kalau tulisannya "Connection works", beres.

Key itu rahasia: jangan dikirim lewat chat atau WA, jangan di-screenshot. Nama menu di konsol bisa beda dari tulisan di sini.

## 4. Template Nokia berubah, terus gimana?

Aplikasi **sengaja menolak** template yang strukturnya beda. Kalau nggak, foto bisa masuk ke kolom yang salah tanpa lo sadari, atau foto contoh Nokia ikut nyangkut di dokumen lo. Jadi penolakan itu fitur pengaman, bukan error yang harus dilawan.

Pembagian tugasnya:

| Perubahan di template | Apa yang terjadi |
|---|---|
| Teks/format/logo berubah tapi tabel dan labelnya sama | Tetap jalan |
| Foto contoh diganti foto lain di sel yang sama | Tetap jalan |
| Label berubah, baris/kolom/tabel ditambah atau dihapus, urutan berubah | **Ditolak**, dengan daftar masalah |
| Ada sel foto BARU yang belum dikenal | **Ditolak** (supaya foto contohnya nggak bocor ke hasil) |

Yang harus lo lakukan kalau ditolak:
1. Di tab **Finalize**, pilih template baru. Akan muncul kotak merah berisi daftar masalah.
2. Klik **Copy problem report**. Isinya cuma posisi tabel/baris dan nama label. Nggak ada foto atau data pribadi.
3. Kirim ke orang yang merawat aplikasi ini (misalnya lewat chat dengan Claude): **laporan itu + file template .docx baru** (file .docx bisa di-upload, beda dengan .zip).
4. Lo akan dapat **satu file** `atp-template-map.v1.json` yang diperbarui. Taruh di folder `config` (timpa yang lama), tutup lalu jalankan lagi aplikasinya. Nggak perlu install ulang.
5. Pilih template baru lagi di Finalize. Harus muncul "Template structure matches the mapping".

Catatan jujur:
- Satu mapping cocok untuk **satu versi** template. Setelah diperbarui, template versi lama akan ditolak. Kalau lo perlu dua versi sekaligus, bilang, itu bisa ditambahkan.
- Memperbarui mapping itu kerja manual yang perlu dicek, bukan otomatis. Kalau Nokia sering mengubah template, tanyakan ke atasan apakah ada versi resmi yang dikunci per proyek.
- Jangan edit file mapping sendiri kalau belum paham. Salah satu angka bisa menaruh foto di tempat yang salah (walau pengaman label akan menahan sebagian besar kasus).

## 5. Kalau capek jalanin lokal terus

Alternatifnya di-deploy ke Vercel supaya selalu hidup dan bisa dibuka tim lewat link. Tapi ada langkah setup (GitHub, Vercel, access code) dan risiko keamanan yang harus dipasang dengan benar. Lihat `DEPLOY_VERCEL.md`. Saran gue: pakai cara lokal dulu sampai alurnya mantap.
