// Configuration for the Magpie extension.
// Fill these in before loading the unpacked extension into Chrome.
//
// SUPABASE_URL + SUPABASE_ANON_KEY are used for in-extension email/password
// login (the same Supabase project your web app uses). API_URL points at the
// FastAPI backend. Note there is NO user id here - it comes from the signed-in
// session - and NO Gemini key - that lives in the user's /settings in the web app.
window.MAGPIE_CONFIG = {
  API_URL: "http://localhost:8000",
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "eyJ...anon-key...",
};
