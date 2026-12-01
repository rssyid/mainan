# Folder Model 3D Permanen (`public/models/`)

Semua file `.glb` dan `manifest.json` di folder ini akan otomatis ikut ter-deploy secara permanen ke **GitHub & Vercel**, sehingga langsung tampil untuk semua penonton tanpa perlu mengunggah ulang.

## Cara Menyimpan Model .GLB & Rig Secara Permanen:
1. Buka aplikasi -> **Kotak Mainan** -> **Studio Model .GLB** (masukkan kata sandi admin).
2. Unggah file `.glb` dan atur sendi 3D (rig) hingga gerakannya pas.
3. Buka tab **Publish Permanen** di dalam Studio.
4. Unduh semua file `.glb` (nama file otomatis rapi) dan file `manifest.json`.
5. Salin semua file tersebut ke folder `public/models/` ini.
6. Di Vercel -> **Project Settings -> Environment Variables**, tambahkan `STUDIO_ADMIN_PASSWORD` sesuai kata sandi admin Anda.
7. `git commit` dan `git push` ke GitHub — Vercel akan langsung memperbarui aplikasi secara permanen!
