export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
  inviteHost: process.env.EXPO_PUBLIC_INVITE_HOST || null,
};

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseKey);
