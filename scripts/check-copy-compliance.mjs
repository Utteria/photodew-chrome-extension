#!/usr/bin/env node
// Hard Lock #2: Copy Compliance Redline Scanner (English + 35-locale forbidden words,
// permanent 100% free-forever paid/Pro blocklist, and immutable KYB/legal truths).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Allowlist ONLY the 3 real open-source font names + exact verbatim free-forever legal negation phrases.
const PAID_PRO_ALLOWLIST_PATTERNS = [
  /\bBe Vietnam Pro\b/g,
  /\bCrimson Pro\b/g,
  /\bSource Code Pro\b/g,
  /Both the PhotoDew Chrome Extension and photodew\.com are permanently 100% free forever — with no paid plans, no Pro tier, no subscriptions, and no account required\./g,
  /PhotoDew Chrome 扩展与 photodew\.com 永久 100% 免费使用——无付费计划、无 Pro 付费档位、无订阅收费，也无需注册账号。/g,
];

const PAID_PRO_FORBIDDEN_RULES = [
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])PhotoDew\s+Pro(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])Pro\s+(?:mode|tier|plan|version|edition)(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])(?:switch\s+to|open|in|upgrade\s+to)\s+Pro(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])subscriptions?(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])pricing(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])paid\s+(?:plans?|tiers?|upgrades?)(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])entitlements?(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])license\s+keys?(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])free\s+trials?(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])freemium(?![\p{L}\p{N}_])/giu },
  { id: 'REDLINE_PAID_PRO', re: /(?<![\p{L}\p{N}_])paywalls?(?![\p{L}\p{N}_])/giu },
  // 35-locale native paid/Pro/subscription/entitlement equivalents
  {
    id: 'REDLINE_PAID_PRO_I18N',
    re: /专业版|專業版|付费版|付費版|付费计划|付費方案|付费档位|付費檔位|订阅|訂閱|授权令牌|授權權杖|授权码|授權碼|付费墙|付費牆|免费试用|免費試用|升级到\s*Pro|升級至\s*Pro|Pro\s*で|Pro版|有料プラン|サブスクリプション|ライセンスキー|無料トライアル|ペイウォール|Pro에서|프로\s*버전|유료\s*플랜|구독|라이선스\s*키|무료\s*체험|페이월|\babonnement\w*|\bsuscripci[oó]n\w*|\bassinatura\w*|\babbonament\w*|подписк\w*|підписк\w*|\bsubskrypcj\w*|\bpředplatn\w*|\bpredplatn\w*|\belőfizetés\w*|συνδρομ\w*|מנוי\s*בתשלום|اشتراک\s*پولی|اشتراك\s*مدفوع|абонамент\w*|\bpretplat\w*|\bsubscripci[oó]\w*|\babonelik\w*|\blangganan\w*|gói\s*trả\s*phí|สมัครสมาชิกแบบเสียเงิน|платн\w*\s*(?:план|верси|тариф)|\bplan\s+de\s+pago|\bforfait\s+payant|\bkostenpflichtig\w*\s+(?:plan|abo|tarif)|\bpiano\s+a\s+pagamento|\bplano\s+pago|\bclé\s+de\s+licence|\bclave\s+de\s+licencia|\blizenzschlüssel|ключ\s+лицензии/giu,
  },
];

const GLOBAL_FORBIDDEN_RULES = [
  // Redlines 1 & 2: No anti-AI / generative-AI / deterministic claims
  { id: 'REDLINE_AI_CLAIM', re: /zero[\s-]*generative[\s-]*ai/gi },
  { id: 'REDLINE_AI_CLAIM', re: /\bzero[\s-]*ai\b/gi },
  { id: 'REDLINE_AI_CLAIM', re: /\bno[\s-]*generative[\s-]*ai\b/gi },
  { id: 'REDLINE_DETERMINISTIC', re: /\bdeterministic\b/gi },
  { id: 'REDLINE_AI_CLAIM_I18N', re: /(?:零|无|無|ゼロ|무)\s*(?:生成式\s*)?(?:AI|人工智能)/gi },
  { id: 'REDLINE_AI_CLAIM_I18N', re: /生成式\s*AI|生成AI|생성형\s*AI/gi },
  { id: 'REDLINE_DETERMINISTIC_I18N', re: /确定性|確定性|決定論的|결정적|\b(?:deterministisch\w*|déterminist\w*|determinist\w*|детерминир\w*)\b/giu },

  // Redline 4: No login-gated / private / intranet / session-preservation claims or fixtures
  { id: 'REDLINE_LOGIN_GATED', re: /\blogin[\s-]*gated\b/gi },
  { id: 'REDLINE_INTRANET', re: /\bintranet\b/gi },
  { id: 'REDLINE_PRIVATE_IMAGES', re: /\bprivate\s*(?:\/|or)\s*(?:intranet|login[\s-]*gated)\b/gi },
  { id: 'REDLINE_PRIVATE_IMAGES', re: /\bprivate\s+images?\b/gi },
  { id: 'REDLINE_LOGIN_GATED_ZH', re: /支持需登录或内网图片|需登录|内网图片|內網圖片/gi },
  { id: 'REDLINE_SESSION_PRESERVE', re: /preserving\s+your\s+(?:login|existing|local\s+cache\s+and\s+login)\s+session/gi },
  { id: 'REDLINE_LOGIN_SESSION', re: /\blogin\s+session\b/gi },
  { id: 'REDLINE_SENSITIVE_FIXTURE', re: /\b(?:cookie-img|private-photo|pd_local_auth)\b/gi },

  // Redline 4 / 6 / 7: No CORS / cross-origin claims or jargon (EN + 35 locales)
  { id: 'REDLINE_CORS', re: /\bcors\b/gi },
  { id: 'REDLINE_CROSS_ORIGIN', re: /\bcross[\s-]*origin\b/gi },
  {
    id: 'REDLINE_CROSS_ORIGIN_I18N',
    re: /跨域|跨來源|クロスオリジン|교차\s*출처|origen\s+cruzado|origine\s+croisée|origem\s+cruzada|междоменн\w*|межсайт\w*|міждоменн\w*|liên\s+nguồn|ข้ามต้นทาง|عبر\s+المصادر|المصادر\s+المتعددة|lintas\s+asal|çapraz\s+kaynak|między\s+źródłami|mezi\s+doménami|medzi\s+doménami|מקור(?:ות)?[\s-]*(?:צולב|שונים)|مبدا\s+متقاطع|क्रॉस[\s-]*ओरिजिन|ক্রস[\s-]*অরিজিন|rentas\s+asal|krydsoprindelse|kryssopprinnelse|кръстосан\w*\s+произход|unakrsn\w*\s+izvor|origen\s+creuat/giu,
  },

  // Redline 8: Obsolete GitHub PRIVACY.md URL must not be used as Store Privacy Policy URL
  { id: 'REDLINE_STALE_PRIVACY_URL', re: /github\.com\/Utteria\/photodew-chrome-extension\/blob\/main\/PRIVACY\.md/gi },

  // Immutable KYB/Legal Truth: Only the unified role email support@utteria.com is allowed
  { id: 'non-role-utteria-email', re: /\b(?!support@)[a-z0-9._%+-]+@utteria\.com\b/i, label: 'non-role @utteria.com email (use support@utteria.com)' },
];

// Additional rules enforced on user-facing UI, runtime scripts, store listing, and all 36 locale files
// (excludes README.md developer-mode chrome://extensions instructions).
const UI_AND_LISTING_FORBIDDEN_RULES = [
  {
    id: 'REDLINE_ZERO_BYTE_JARGON',
    re: /\b0\s*B\s*(?:upload\w*|上传|上傳|アップロード|업로드|hochgeladen|enviado|de\s+envio|subida|téléversé|caricamento|tải\s+lên|อัปโหลด|yükleme|wysyłania|geüpload|nahráno|nahraté|uppladdning|încărcat|feltöltés|μεταφόρτωση|העלאה|качване|overført|pujats|opplastet|ladattu|prijenos)/giu,
  },
  {
    id: 'REDLINE_ZERO_BYTE_JARGON',
    re: /\b0\s*(?:o|байт|баيت|بایت)\s*(?:téléversé|загрузки|رفع|بارگذاری)/giu,
  },
  {
    id: 'REDLINE_ZERO_BYTE_JARGON',
    re: /(?:アップロード|업로드|อัปโหลด|tải\s+lên|загрузка)\s*0\s*B/giu,
  },
  { id: 'REDLINE_CHROME_SCHEME_JARGON', re: /chrome:\/\//gi },
  {
    id: 'REDLINE_HANDOFF_LIMIT_JARGON',
    re: /local\s+handoff\s+limit|本地交接(?:上限)?|本地傳輸(?:上限)?|ローカル受け渡し|로컬\s*전달|übergabelimit|bildübergabe/giu,
  },
  { id: 'REDLINE_MIT_PILL_JARGON', re: /\bOpen\s+Source\s*·\s*MIT\b/gi },
  { id: 'REDLINE_ENV_JARGON', re: /\bTarget\s+environment\b|目标环境|目標環境/giu },
];

const KYB_REQUIRED_DOCS = [
  'store-assets/LISTING_COPY.md',
  'README.md',
  'PRIVACY.md',
];

const FREE_FOREVER_REQUIRED_DOCS = [
  'store-assets/LISTING_COPY.md',
  'PRIVACY.md',
];

const FREE_FOREVER_REQUIRED_PHRASE =
  'Both the PhotoDew Chrome Extension and photodew.com are permanently 100% free forever — with no paid plans, no Pro tier, no subscriptions, and no account required.';

const KYB_REQUIRED_TRUTHS = [
  { label: 'Legal Entity', value: 'Beijing Chaoshuang Technology Co., Ltd.' },
  {
    label: 'Registered Address',
    value: 'Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China',
  },
  { label: 'Support Email', value: 'support@utteria.com' },
  { label: 'Terms URL', value: 'https://photodew.com/terms' },
  { label: 'Privacy URL', value: 'https://photodew.com/privacy' },
];

function walkJsFiles(dir, relPrefix = '') {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(abs, rel));
    } else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) {
      results.push(rel);
    }
  }
  return results.sort();
}

export function collectTargetFiles(repoRoot) {
  const staticTargets = [
    'store-assets/LISTING_COPY.md',
    'README.md',
    'PRIVACY.md',
    'popup.html',
    'options.html',
    'background.js',
    'content-handoff.js',
    'popup.js',
    'options.js',
  ].filter((rel) => fs.existsSync(path.join(repoRoot, rel)));

  const localesRoot = path.join(repoRoot, '_locales');
  const localeFiles = [];
  if (fs.existsSync(localesRoot)) {
    for (const loc of fs.readdirSync(localesRoot).sort()) {
      const rel = `_locales/${loc}/messages.json`;
      if (fs.existsSync(path.join(repoRoot, rel))) {
        localeFiles.push(rel);
      }
    }
  }

  const testFiles = walkJsFiles(path.join(repoRoot, 'test'), 'test');

  return [...staticTargets, ...localeFiles, ...testFiles];
}

function isUiOrListingFile(relPath) {
  if (relPath === 'README.md' || relPath === 'PRIVACY.md' || relPath.startsWith('test/')) {
    return false;
  }
  return true;
}

function findLineNumber(content, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

// Mask allowlisted font names and exact verbatim free-forever legal negation with spaces
// of identical length so line numbers remain 100% exact.
function maskPaidProAllowlist(content) {
  let masked = content;
  for (const re of PAID_PRO_ALLOWLIST_PATTERNS) {
    masked = masked.replace(re, (m) => m.replace(/[^\n]/g, ' '));
  }
  return masked;
}

export function checkCopyCompliance({ repoRoot = ROOT, checkKybDocs = true } = {}) {
  const files = collectTargetFiles(repoRoot);
  const violations = [];

  for (const relPath of files) {
    const absPath = path.join(repoRoot, relPath);
    const content = fs.readFileSync(absPath, 'utf8');
    const rules = isUiOrListingFile(relPath)
      ? [...GLOBAL_FORBIDDEN_RULES, ...UI_AND_LISTING_FORBIDDEN_RULES]
      : GLOBAL_FORBIDDEN_RULES;

    for (const rule of rules) {
      const re = rule.re.global ? rule.re : new RegExp(rule.re.source, `${rule.re.flags}g`);
      re.lastIndex = 0;
      const labelSuffix = rule.label ? ` (${rule.label})` : '';
      let match;
      while ((match = re.exec(content)) !== null) {
        const line = findLineNumber(content, match.index);
        violations.push(`${relPath}:${line} [${rule.id}]${labelSuffix} forbidden match ${JSON.stringify(match[0])}`);
        if (match[0].length === 0) re.lastIndex += 1;
      }
    }

    const maskedForPaidPro = maskPaidProAllowlist(content);
    for (const rule of PAID_PRO_FORBIDDEN_RULES) {
      rule.re.lastIndex = 0;
      let match;
      while ((match = rule.re.exec(maskedForPaidPro)) !== null) {
        const line = findLineNumber(maskedForPaidPro, match.index);
        violations.push(`${relPath}:${line} [${rule.id}] forbidden match ${JSON.stringify(match[0])}`);
        if (match[0].length === 0) rule.re.lastIndex += 1;
      }
    }
  }

  if (checkKybDocs) {
    for (const docRel of KYB_REQUIRED_DOCS) {
      const absDoc = path.join(repoRoot, docRel);
      if (!fs.existsSync(absDoc)) continue;
      const content = fs.readFileSync(absDoc, 'utf8');
      for (const truth of KYB_REQUIRED_TRUTHS) {
        if (!content.includes(truth.value)) {
          violations.push(`${docRel} [KYB_MISSING] missing required ${truth.label}: ${truth.value}`);
        }
      }
    }

    for (const docRel of FREE_FOREVER_REQUIRED_DOCS) {
      const absDoc = path.join(repoRoot, docRel);
      if (!fs.existsSync(absDoc)) continue;
      const content = fs.readFileSync(absDoc, 'utf8');
      if (!content.includes(FREE_FOREVER_REQUIRED_PHRASE)) {
        violations.push(`${docRel} [FREE_FOREVER_MISSING] missing explicit permanent 100% free-forever disclosure`);
      }
    }
  }

  return {
    ok: violations.length === 0,
    filesScanned: files.length,
    violations,
  };
}

function parseCliArgs(argv) {
  let repoRoot = ROOT;
  let checkKybDocs = true;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) {
      repoRoot = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--skip-kyb') {
      checkKybDocs = false;
    }
  }
  return { repoRoot, checkKybDocs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  const result = checkCopyCompliance(opts);
  if (!result.ok) {
    console.error(
      `Copy compliance check FAILED (${result.violations.length} violations across ${result.filesScanned} files):\n` +
        result.violations.join('\n'),
    );
    process.exit(1);
  }
  console.log(
    `Copy compliance OK: 0 violations across ${result.filesScanned} scanned files (EN + 35 locales + paid/Pro lock + KYB/free-forever truths).`,
  );
}
