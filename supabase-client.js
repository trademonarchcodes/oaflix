import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = "https://ucmjkynbsuwvaqtfzrcq.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_M-YFR6WlHVbmPQiq6GY3Yg_-6ec8GOP";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: "implicit"
  }
});
