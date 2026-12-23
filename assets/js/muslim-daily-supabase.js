
/* MUSLIM DAILY - SUPABASE AUTH & CLOUD SYNC */
(() => {
  'use strict';

  const SUPABASE_URL = 'https://jgodqpskvvppvcyqqodv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mV_7kxifKKUitoOcPfGIzg_WGZ2QHum';
  const STORAGE_KEY = 'muslim_daily_pro_v1';

  let db = null;
  let user = null;
  let syncTimer = null;
  let loadingCloud = false;
  let cloudChannel = null;

  const $ = id => document.getElementById(id);

  function localState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  function message(text, error = false) {
    const el = $('md-auth-message');
    if (el) {
      el.textContent = text;
      el.className = 'text-xs mt-3 ' +
        (error ? 'text-rose-600' : 'text-slate-500');
    }
  }

  function credentials() {
    const email = ($('md-auth-email')?.value || '')
      .trim().toLowerCase();
    const password = $('md-auth-password')?.value || '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Masukkan email yang valid.');
    }
    if (password.length < 8) {
      throw new Error('Kata sandi minimal 8 karakter.');
    }
    return { email, password };
  }

  function createPanel() {
    const profile = $('view-profil');
    if (!profile || $('md-account-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'md-account-panel';
    panel.className =
      'glass-card rounded-3xl border border-emerald-200 ' +
      'dark:border-emerald-900 p-5 shadow-sm mb-5';

    panel.innerHTML = `
      <div class="flex flex-wrap justify-between gap-3 mb-4">
        <div>
          <h3 class="font-bold text-lg">Akun & Sinkronisasi</h3>
          <p id="md-auth-status" class="text-xs text-slate-500 mt-1">
            Menghubungkan...
          </p>
        </div>
        <span class="text-xs font-bold text-emerald-700">
          SUPABASE CLOUD
        </span>
      </div>

      <div id="md-auth-forms"
           class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label class="text-xs font-semibold">
          Email
          <input id="md-auth-email" type="email"
            autocomplete="email"
            placeholder="nama@email.com"
            class="w-full mt-1 px-3 py-2.5 rounded-xl
            bg-slate-100 dark:bg-slate-800
            border border-slate-200 dark:border-slate-700">
        </label>

        <label class="text-xs font-semibold">
          Kata sandi
          <input id="md-auth-password" type="password"
            autocomplete="current-password"
            minlength="8" placeholder="Minimal 8 karakter"
            class="w-full mt-1 px-3 py-2.5 rounded-xl
            bg-slate-100 dark:bg-slate-800
            border border-slate-200 dark:border-slate-700">
        </label>

        <div class="md:col-span-2 flex flex-wrap gap-2">
          <button id="md-signin"
            class="px-4 py-2.5 rounded-xl bg-emerald-700
            text-white text-xs font-bold">Masuk</button>

          <button id="md-signup"
            class="px-4 py-2.5 rounded-xl bg-amber-100
            text-amber-900 text-xs font-bold">Buat Akun</button>

          <button id="md-signout"
            class="hidden px-4 py-2.5 rounded-xl bg-rose-100
            text-rose-700 text-xs font-bold">Keluar</button>
        </div>
      </div>

      <p id="md-auth-message" role="status"
        class="text-xs mt-3 text-slate-500">
        Masuk atau buat akun untuk menyimpan data di cloud.
      </p>
    `;

    profile.insertBefore(panel, profile.firstChild);

    $('md-signin').onclick = signIn;
    $('md-signup').onclick = signUp;
    $('md-signout').onclick = signOut;
  }

  function updateUI() {
    const status = $('md-auth-status');
    if (status) {
      status.textContent = user
        ? 'Terhubung: ' + user.email
        : 'Belum masuk — data tersimpan secara lokal';
    }

    $('md-signin')?.classList.toggle('hidden', !!user);
    $('md-signup')?.classList.toggle('hidden', !!user);
    $('md-signout')?.classList.toggle('hidden', !user);

    $('md-auth-email') && ($('md-auth-email').disabled = !!user);
    $('md-auth-password') && ($('md-auth-password').disabled = !!user);
  }

  async function signUp() {
    try {
      const { email, password } = credentials();
      const displayName =
        $('profile-name-input')?.value.trim() || email.split('@')[0];

      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo: location.origin + location.pathname
        }
      });

      if (error) throw error;

      if (data.session) {
        await activateUser(data.session.user);
        message('Registrasi berhasil. Akun sudah aktif.');
      } else {
        message('Akun dibuat. Periksa email untuk konfirmasi, lalu masuk.');
      }
    } catch (e) {
      message(e.message || 'Registrasi gagal.', true);
    }
  }

  async function signIn() {
    try {
      const { email, password } = credentials();
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      await activateUser(data.user);
      message('Berhasil masuk dan terhubung ke cloud.');
    } catch (e) {
      message(e.message || 'Login gagal.', true);
    }
  }

  async function signOut() {
    const { error } = await db.auth.signOut();
    if (error) return message(error.message, true);

    user = null;
    updateUI();
    message('Anda sudah keluar. Data lokal tidak dihapus.');
  }

  async function activateUser(authUser) {
    user = authUser;
    updateUI();

    const state = localState();
    const { error: profileError } = await db
      .from('profiles')
      .upsert({
        id: user.id,
        display_name:
          state.user?.name ||
          user.user_metadata?.display_name ||
          user.email.split('@')[0],
        bio: state.user?.bio || '',
        avatar_color:
          state.user?.avatarColor ||
          'from-emerald-700 to-emerald-900'
      }, { onConflict: 'id' });

    if (profileError) throw profileError;

await pullCloudState();
subscribeRealtime();

  async function pullCloudState() {
    if (!user || loadingCloud) return;

    loadingCloud = true;
    try {
      const { data, error } = await db
        .from('user_app_state')
        .select('app_state')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data?.app_state &&
          Object.keys(data.app_state).length > 0) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(data.app_state)
        );
const reloadKey = 'md_cloud_state_applied';

if (sessionStorage.getItem(reloadKey) !== user.id) {
  sessionStorage.setItem(reloadKey, user.id);
  location.reload();
  return;
}

sessionStorage.removeItem(reloadKey);
return;
      }

      await pushCloudState();
    } finally {
      loadingCloud = false;
    }
  }

  async function pushCloudState() {
if (!db || !user) return;

    const { error } = await db
      .from('user_app_state')
      .upsert({
        user_id: user.id,
        app_state: localState()
      }, { onConflict: 'user_id' });

    if (error) {
      console.error('Supabase sync:', error);
      message('Sinkronisasi gagal: ' + error.message, true);
    } else {
      message('Data berhasil disinkronkan ke cloud.');
    }
  }

  function scheduleSync() {
    if (!user || loadingCloud) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushCloudState, 1000);
  }

  function hookSaveState() {
    if (typeof window.saveState !== 'function') return;
    if (window.saveState.__mdCloudWrapped) return;

    const original = window.saveState;
    const wrapped = function (...args) {
      const result = original.apply(this, args);
      scheduleSync();
      return result;
    };

    wrapped.__mdCloudWrapped = true;
    window.saveState = wrapped;
  }

  async function init() {
    createPanel();

    if (!window.supabase?.createClient) {
      message('Library Supabase tidak termuat. Periksa koneksi internet.', true);
      return;
    }

    db = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );

    hookSaveState();

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session?.user) {
      await activateUser(data.session.user);
    } else {
      user = null;
      updateUI();
    }

    db.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        user = null;
        updateUI();
      }
    });
  }

window.MuslimDailyCloud = {
  get user() { return user; },
  syncNow: pushCloudState,
  scheduleSync: scheduleSync,
  getClient: () => db
};

  window.addEventListener('DOMContentLoaded', () => {
    init().catch(error => {
      console.error('Muslim Daily Supabase:', error);
      message(error.message || 'Gagal menghubungkan Supabase.', true);
    });
  });
})();
