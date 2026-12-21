import 'dotenv/config';
import path from 'node:path';

export const HIGH_VALUE_THRESHOLD = 2000;
export const DELIVERY_FEE_FLAT = 35;
export const FREE_DELIVERY_ABOVE = 499;
export const GST_RATE = 0.05;

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dbPath: path.resolve(process.env.DB_PATH || './data/twiggy.sqlite'),
  databaseUrl: process.env.DATABASE_URL || '',
  supabase: {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },
  datasetDir: path.resolve(process.env.DATASET_DIR || './data/twiggy_genie_v1'),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
  orderSimIntervalMs: Number(process.env.ORDER_SIM_INTERVAL_MS || 6000),
  confirmationTtlSeconds: Number(process.env.CONFIRMATION_TTL_SECONDS || 300),
  corsOrigins: process.env.CORS_ORIGINS || '*',
  weatherEnabled: (process.env.WEATHER_ENABLED || 'true').toLowerCase() !== 'false',
  llm: {
    provider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(),
    fallbackToDeterministic:
      (process.env.LLM_FALLBACK_TO_DETERMINISTIC || 'true').toLowerCase() !== 'false',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    groqApiKey: process.env.GROQ_API_KEY || '',
    groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
    openrouterModel: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
  },
};

export function resolveActiveLlmProvider(): {
  provider: 'gemini' | 'openai' | 'groq' | 'openrouter' | 'deterministic';
  model: string;
  isFreeTier: boolean;
} {
  const pref = config.llm.provider;
  if (pref === 'deterministic') {
    return { provider: 'deterministic', model: 'twiggy-mcp-planner-v1', isFreeTier: true };
  }
  if ((pref === 'groq' || pref === 'auto') && config.llm.groqApiKey) {
    return { provider: 'groq', model: config.llm.groqModel, isFreeTier: true };
  }
  if ((pref === 'gemini' || pref === 'auto') && config.llm.geminiApiKey) {
    return { provider: 'gemini', model: config.llm.geminiModel, isFreeTier: true };
  }
  if ((pref === 'openrouter' || pref === 'auto') && config.llm.openrouterApiKey) {
    return {
      provider: 'openrouter',
      model: config.llm.openrouterModel,
      isFreeTier: config.llm.openrouterModel.includes(':free'),
    };
  }
  if ((pref === 'openai' || pref === 'auto') && config.llm.openaiApiKey) {
    return { provider: 'openai', model: config.llm.openaiModel, isFreeTier: false };
  }
  return { provider: 'deterministic', model: 'twiggy-mcp-planner-v1', isFreeTier: true };
}
