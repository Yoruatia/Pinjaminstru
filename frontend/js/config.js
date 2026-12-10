/* ==========================================================
   KONFIGURASI SUPABASE
   Isi dua nilai di bawah dari dashboard Supabase:
   Project Settings > API Keys (atau API).

   - SUPABASE_URL      : alamat proyek (bukan rahasia)
   - SUPABASE_ANON_KEY : kunci "anon" / "publishable". BOLEH ditaruh di
                         sini karena keamanan dijaga oleh aturan RLS.

   JANGAN PERNAH menaruh kunci "service_role" atau "secret" di file ini.

   Jika SUPABASE_ANON_KEY dikosongkan, web memakai data contoh dari
   js/mock-data.js (berguna untuk mencoba tampilan tanpa database).
   ========================================================== */

const SUPABASE_URL = "https://qpekoqcngshzxzhppmqm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Cinj6Dn2xTWQaG6-vDfzAA_3i2CKLNz";

/* Selama data pengamatan AWS di database masih contoh, biarkan true.
   Ubah ke false setelah data asli masuk. */
const OBSERVATION_IS_DUMMY = false;
