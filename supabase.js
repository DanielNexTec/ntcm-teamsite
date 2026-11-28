import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://uspapldmwiqnppihawnu.supabase.co";

// Keep your existing Supabase publishable key here.
const SUPABASE_KEY = "sb_publishable__0wCS2ptpW5jBL6qgpC4bg_qHLXv1mO";

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);