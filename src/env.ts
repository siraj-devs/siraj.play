import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

const env = createEnv({
  server: {
    APP_URL: z.url(),
    BASE_APP_URL: z.url(),

    DATABASE_URL: z.url(),
    DATABASE_DIRECT_URL: z.url(),

    PLAY_APP_SHARED_SECRET: z.string().min(32),
    SESSION_SECRET: z.string().min(32),
    CRON_SECRET: z.string().min(16),

    OAUTH_42_CLIENT_ID: z.string().min(1),
    OAUTH_42_CLIENT_SECRET: z.string().min(1),
    OAUTH_DISCORD_CLIENT_ID: z.string().min(1),
    OAUTH_DISCORD_CLIENT_SECRET: z.string().min(1),

    NODE_ENV: z.enum(['development', 'test', 'production']),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === '1',
});

export default env;
