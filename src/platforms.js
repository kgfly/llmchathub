// Built-in AI chat platforms, grouped by the country where the company is based.
// Keep this list as the single source of truth for both the hub UI and the
// background service worker (content-script registration + embedding rules).

export const COUNTRIES = [
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
];

export const PLATFORMS = [
  // ── China ────────────────────────────────────────────────────────────────
  { id: 'chatglm', name: 'ChatGLM', vendor: 'Zhipu AI', country: 'CN', url: 'https://chatglm.cn/', color: '#3859ff' },
  { id: 'deepseek', name: 'DeepSeek', vendor: 'DeepSeek', country: 'CN', url: 'https://chat.deepseek.com/', color: '#4d6bfe' },
  { id: 'diandian', name: 'DianDian', vendor: 'Xiaohongshu', country: 'CN', url: 'https://dots.ai/', color: '#ff2442' },
  { id: 'dola', name: 'Dola', vendor: 'ByteDance', country: 'CN', url: 'https://www.dola.ai/', color: '#ff5c5c' },
  { id: 'doubao', name: 'DouBao', vendor: 'ByteDance', country: 'CN', url: 'https://www.doubao.com/chat/', color: '#3370ff' },
  { id: 'ernie', name: 'Ernie', vendor: 'Baidu', country: 'CN', url: 'https://wenxin.baidu.com/', color: '#2932e1' },
  { id: 'kimi', name: 'Kimi', vendor: 'Moonshot AI', country: 'CN', url: 'https://www.kimi.com/', color: '#16191e' },
  { id: 'kimi-intl', name: 'Kimi.ai', vendor: 'Moonshot AI', country: 'CN', url: 'https://www.kimi.ai/', color: '#3d5afe' },
  { id: 'lingguang', name: 'LingGuang', vendor: 'Ant Group', country: 'CN', url: 'https://www.lingguang.com/', color: '#1677ff' },
  { id: 'longcat', name: 'LongCat', vendor: 'Meituan', country: 'CN', url: 'https://longcat.ai/', color: '#e8a200' },
  { id: 'metaso', name: 'Metaso', vendor: 'MetaSota', country: 'CN', url: 'https://metaso.cn/', color: '#1a73e8' },
  { id: 'mimo', name: 'MiMo', vendor: 'Xiaomi', country: 'CN', url: 'https://mimo.xiaomi.com/', color: '#ff6900' },
  { id: 'minimax', name: 'MiniMax AI', vendor: 'MiniMax', country: 'CN', url: 'https://hailuoai.com/', color: '#7c3aed' },
  { id: 'minimax-agent', name: 'MiniMax Agent', vendor: 'MiniMax', country: 'CN', url: 'https://agent.minimax.io/', color: '#8b5cf6' },
  { id: 'nami', name: 'NaMi AI Search', vendor: '360', country: 'CN', url: 'https://www.n.cn/', color: '#00a862' },
  { id: 'qwen', name: 'Qwen', vendor: 'Alibaba', country: 'CN', url: 'https://www.qianwen.com/', color: '#615ced' },
  { id: 'qwen-intl', name: 'Qwen.ai', vendor: 'Alibaba', country: 'CN', url: 'https://qwen.ai/', color: '#7c6cff' },
  { id: 'sensechat', name: 'SenseChat', vendor: 'SenseTime', country: 'CN', url: 'https://chat.sensetime.com/', color: '#00b3a4' },
  { id: 'stepfun', name: 'StepFun AI', vendor: 'StepFun', country: 'CN', url: 'https://yuewen.cn/', color: '#2f6bff' },
  { id: 'yuanbao', name: 'YuanBao', vendor: 'Tencent', country: 'CN', url: 'https://yuanbao.tencent.com/', color: '#0052d9' },
  { id: 'z-ai', name: 'Z.ai', vendor: 'Zhipu AI', country: 'CN', url: 'https://chat.z.ai/', color: '#1f6feb' },
  { id: 'zai-cn', name: 'Z.ai (CN)', vendor: 'Zhipu AI', country: 'CN', url: 'https://chatglm.cn/', color: '#4a6cf7' },
  { id: 'zhihu-zhida', name: 'Zhihu Zhida', vendor: 'Zhihu', country: 'CN', url: 'https://zhida.zhihu.com/', color: '#0084ff' },

  // ── France ───────────────────────────────────────────────────────────────
  { id: 'mistral', name: 'Mistral (Le Chat)', vendor: 'Mistral AI', country: 'FR', url: 'https://chat.mistral.ai/', color: '#fa520f' },

  // ── Japan ────────────────────────────────────────────────────────────────
  { id: 'felo', name: 'Felo', vendor: 'Sparticle', country: 'JP', url: 'https://felo.ai/', color: '#00b4d8' },

  // ── South Korea ──────────────────────────────────────────────────────────
  { id: 'liner', name: 'Liner', vendor: 'Liner', country: 'KR', url: 'https://liner.com/', color: '#00c471' },

  // ── United States ────────────────────────────────────────────────────────
  { id: 'chatgpt', name: 'ChatGPT', vendor: 'OpenAI', country: 'US', url: 'https://chatgpt.com/', color: '#10a37f' },
  { id: 'claude', name: 'Claude', vendor: 'Anthropic', country: 'US', url: 'https://claude.ai/new', color: '#d97757' },
  { id: 'copilot', name: 'Copilot', vendor: 'Microsoft', country: 'US', url: 'https://copilot.microsoft.com/', color: '#0078d4' },
  { id: 'copilot-github', name: 'Copilot (GitHub)', vendor: 'GitHub', country: 'US', url: 'https://github.com/copilot', color: '#24292f' },
  { id: 'copilot-legacy', name: 'Copilot (Legacy)', vendor: 'Microsoft', country: 'US', url: 'https://www.bing.com/chat', color: '#008373' },
  { id: 'gemini', name: 'Gemini', vendor: 'Google', country: 'US', url: 'https://gemini.google.com/app', color: '#4285f4' },
  { id: 'genspark', name: 'Genspark', vendor: 'Genspark', country: 'US', url: 'https://www.genspark.ai/', color: '#ff6b35' },
  { id: 'grok', name: 'Grok', vendor: 'xAI', country: 'US', url: 'https://grok.com/', color: '#111827' },
  { id: 'meta-ai', name: 'Meta AI', vendor: 'Meta', country: 'US', url: 'https://www.meta.ai/', color: '#0866ff' },
  { id: 'perplexity', name: 'Perplexity', vendor: 'Perplexity AI', country: 'US', url: 'https://www.perplexity.ai/', color: '#20808d' },
  { id: 'poe', name: 'Poe', vendor: 'Quora', country: 'US', url: 'https://poe.com/', color: '#5d3fd3' },
];

export const COUNTRY_NAME = Object.fromEntries(COUNTRIES.map((c) => [c.code, c.name]));
