/* DripWriter Supabase Cloud Sync
 *
 * Syncs draft text and settings between the extension, PWA, and phone-only PWA
 * using Supabase as the backend. All data is end-to-end associated with a
 * per-device anonymous user so nothing is shared across accounts.
 *
 * Setup:
 *   1. Create a Supabase project at https://supabase.com
 *   2. Run the SQL in supabase-schema.sql in your project's SQL editor
 *   3. Enter your Project URL and anon key in the extension/PWA settings
 *   4. Click "Connect" — sync happens automatically after that
 */

(function () {
  "use strict";

  let supabaseClient = null;
  let userId = null;
  let isConnected = false;
  let syncEnabled = false;
  let lastSyncAt = 0;

  const SYNC_KEYS = ["draft", "settings"];

  // ---- Supabase client ----

  async function initSupabase(url, anonKey) {
    if (!url || !anonKey) return false;
    try {
      const { createClient } = supabase;
      supabaseClient = createClient(url, anonKey);
      // Anonymous sign-in so each device has its own user row
      const { data, error } = await supabaseClient.auth.signInAnonymously();
      if (error) throw error;
      userId = data.user.id;
      isConnected = true;
      return true;
    } catch (e) {
      console.error("[DripWriter] Supabase init failed:", e.message);
      supabaseClient = null;
      isConnected = false;
      return false;
    }
  }

  function disconnect() {
    supabaseClient = null;
    userId = null;
    isConnected = false;
    syncEnabled = false;
  }

  // ---- Table row shape ----
  // profiles: id (uuid, PK, references auth.users), settings (jsonb), draft (text), updated_at (timestamptz)

  async function pushDraft(draftText) {
    if (!supabaseClient || !userId || !syncEnabled) return;
    try {
      await supabaseClient
        .from("profiles")
        .upsert({ id: userId, draft: draftText, updated_at: new Date().toISOString() }, { onConflict: "id" });
      lastSyncAt = Date.now();
    } catch (e) {
      console.error("[DripWriter] pushDraft failed:", e.message);
    }
  }

  async function pushSettings(settingsObj) {
    if (!supabaseClient || !userId || !syncEnabled) return;
    try {
      await supabaseClient
        .from("profiles")
        .upsert({ id: userId, settings: settingsObj, updated_at: new Date().toISOString() }, { onConflict: "id" });
      lastSyncAt = Date.now();
    } catch (e) {
      console.error("[DripWriter] pushSettings failed:", e.message);
    }
  }

  async function pullDraft() {
    if (!supabaseClient || !userId || !syncEnabled) return null;
    try {
      const { data, error } = await supabaseClient
        .from("profiles")
        .select("draft, updated_at")
        .eq("id", userId)
        .single();
      if (error || !data) return null;
      return { draft: data.draft || "", updatedAt: data.updated_at };
    } catch (e) {
      console.error("[DripWriter] pullDraft failed:", e.message);
      return null;
    }
  }

  async function pullSettings() {
    if (!supabaseClient || !userId || !syncEnabled) return null;
    try {
      const { data, error } = await supabaseClient
        .from("profiles")
        .select("settings, updated_at")
        .eq("id", userId)
        .single();
      if (error || !data) return null;
      return { settings: data.settings || {}, updatedAt: data.updated_at };
    } catch (e) {
      console.error("[DripWriter] pullSettings failed:", e.message);
      return null;
    }
  }

  // ---- Public API ----

  window.DripSync = {
    init: initSupabase,
    disconnect,
    isConnected: () => isConnected,
    setSyncEnabled: (v) => { syncEnabled = !!v; },
    getSyncEnabled: () => syncEnabled,
    getLastSyncAt: () => lastSyncAt,
    pushDraft,
    pushSettings,
    pullDraft,
    pullSettings,
  };
})();
