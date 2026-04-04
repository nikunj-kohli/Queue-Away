import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://lgpxdmaqcedrjlwsvolb.supabase.co';
const supabaseAnonKey =
	import.meta.env.VITE_SUPABASE_ANON_KEY ||
	'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxncHhkbWFxY2Vkcmpsd3N2b2xiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxNzc2OTUsImV4cCI6MjA5MDc1MzY5NX0.icFGFS2jygTVWLIz-h-l1jSeekmOaPCl6beZmnZP5sQ';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);