// Supabase ab apne domain ke raaste (/sb) se jata hai (India me *.supabase.co ISP block se bachne ke liye).
// Project host public/_worker.js me hai. Anon (publishable) key public hoti hai, yahan rakhna safe hai.
window.SN_CONFIG = {
  SUPABASE_URL: location.origin + '/sb',
  SUPABASE_ANON_KEY: 'sb_publishable_CQX1MCr8Mn9NJmQxexpMqw_bLctfUuI'
};
