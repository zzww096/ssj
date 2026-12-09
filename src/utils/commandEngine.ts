export interface DiagnoseRequest {
  brand: string;
  androidVersion: number;
  bootloaderUnlocked: boolean;
  hasPc: boolean;
  goal: 'root' | 'freeze';
}

export interface DiagnoseResponse {
  recommendedPath: string;
  difficulty: string;
  estimatedMinutes: number;
  partitionTarget: string;
  warnings: string[];
  checklist: string[];
  edgeRuntime: {
    provider: string;
    colo: string;
    country: string;
  };
  sourceMode: 'edge-function' | 'local-preview';
}

export interface CommandRequest {
  pkg: string;
  mode: 'adb-disable' | 'adb-suspend' | 'dhizuku' | 'fastboot-root';
  androidVersion: number;
}

export interface CommandResponse {
  packageName: string;
  mode: string;
  androidVersion: number;
  commands: string[];
  note: string;
  colo: string;
  sourceMode: 'edge-function' | 'local-preview';
}

function localDiagnoseFallback(input: DiagnoseRequest): DiagnoseResponse {
  const isGki2 = input.androidVersion >= 13;
  const partitionTarget = isGki2 ? 'init_boot.img' : 'boot.img';

  if (input.goal === 'root') {
    const warnings: string[] = [
      '解锁 Bootloader 将自动清除设备所有用户数据，请务必提前完成完整备份。',
    ];
    let recommendedPath = 'Magisk (Zygisk + Shamiko)';
    let difficulty = '中等';
    let estimatedMinutes = 25;

    if (input.brand === 'xiaomi') {
      warnings.push('小米 / Redmi 澎湃 OS 需社区 5 级且通过解锁答题才可申请 BL 解锁资格。');
      recommendedPath = isGki2 ? 'KernelSU (LKM 模式) 或 APatch' : 'Magisk Alpha + Shamiko';
      difficulty = '较高';
      estimatedMinutes = 40;
    } else if (input.brand === 'huawei') {
      warnings.push('华为 / 荣耀（近五年机型）官方已关闭 Bootloader 解锁通道，无法直接获取常规 Root。');
      recommendedPath = '仅建议采用免 Root 冻结方案（ADB / Shizuku）';
      difficulty = '不可解锁';
      estimatedMinutes = 10;
    } else if (input.brand === 'samsung') {
      warnings.push('三星解锁 BL 将永久熔断 Knox (0x1)，Samsung Pay 与安全文件夹不可恢复。');
      recommendedPath = 'Magisk (AP 固件完整修补模式)';
      difficulty = '较高';
      estimatedMinutes = 35;
    } else if (input.brand === 'pixel' || input.brand === 'oneplus') {
      recommendedPath = isGki2 ? 'KernelSU (GKI 2.0 内核级权限)' : 'Magisk 稳定版';
      difficulty = '标准';
      estimatedMinutes = 20;
    }

    const checklist =
      input.brand === 'huawei'
        ? [
            '确认设备无法解锁 Bootloader，切换至“免 Root 冻结”方案',
            '开启开发者选项中的 USB 调试与无线调试',
            '使用 Shizuku + 雹 (Hail) 或 ADB 命令停用冗余后台应用',
          ]
        : [
            '在开发者选项开启 OEM 解锁与 USB 调试，完成账号绑定与等待期',
            `从官方线刷包提取对应版本的 ${partitionTarget} 原厂镜像`,
            input.hasPc
              ? '连接电脑执行 fastboot flashing unlock 完成 Bootloader 解锁'
              : '准备一台 PC 或第二台支持 OTG 的 Android 设备运行 Fastboot 工具',
            `使用管理器修补 ${partitionTarget} 并通过 fastboot flash 刷入`,
          ];

    return {
      recommendedPath,
      difficulty,
      estimatedMinutes,
      partitionTarget,
      warnings,
      checklist,
      edgeRuntime: {
        provider: '本地预览模拟 (部署至 Cloudflare Pages 后由 /api/diagnose 接管)',
        colo: 'LOCAL',
        country: 'CN',
      },
      sourceMode: 'local-preview',
    };
  }

  const freezeWarnings: string[] = [];
  let freezePath = 'Shizuku (无线调试) + 雹 (Hail)';
  const freezeDifficulty = '简单';
  let freezeMinutes = 8;

  if (input.androidVersion < 11) {
    freezeWarnings.push('Android 10 及以下系统无原生“无线调试”开关，激活 Shizuku 需连接电脑执行 ADB。');
    freezePath = input.hasPc
      ? '电脑 ADB 激活 Shizuku + 雹 / 小黑屋'
      : 'Dhizuku 设备所有者模式（需 PC 初始化一次）';
    freezeMinutes = 12;
  }

  if (input.brand === 'xiaomi') {
    freezeWarnings.push('小米 / 澎湃 OS 激活无线调试或授予权限前，需在开发者选项开启“USB调试（安全设置）”。');
  } else if (input.brand === 'oneplus') {
    freezeWarnings.push('ColorOS / OxygenOS 请在开发者选项底部开启“禁止权限监控”，否则 Shizuku 冻结可能报错。');
  }

  if (input.hasPc) {
    freezePath = 'Dhizuku (Device Owner) 或 ADB 永久停用命令';
    freezeWarnings.push('配置 Dhizuku Device Owner 前，需在系统设置中暂时退出所有云账号与 Google 账号。');
  }

  return {
    recommendedPath: freezePath,
    difficulty: freezeDifficulty,
    estimatedMinutes: freezeMinutes,
    partitionTarget: '无需刷机 / 无需修改分区',
    warnings: freezeWarnings,
    checklist: [
      '连续点击系统版本号 7 次开启“开发者选项”',
      input.androidVersion >= 11
        ? '在无线调试界面点击“使用配对码配对设备”，完成 Shizuku 配对并启动服务'
        : '通过 USB 连接电脑，运行 adb tcpip 5555 或 Shizuku 激活脚本',
      '打开 雹 (Hail)，将工作模式设为“Shizuku - 停用”或“Shizuku - 暂停”',
      '仅勾选第三方低频毒瘤应用加入冻结列表，切勿冻结系统核心服务',
    ],
    edgeRuntime: {
      provider: '本地预览模拟 (部署至 Cloudflare Pages 后由 /api/diagnose 接管)',
      colo: 'LOCAL',
      country: 'CN',
    },
    sourceMode: 'local-preview',
  };
}

function localCommandFallback(req: CommandRequest): CommandResponse {
  const pkg = req.pkg.replace(/[^a-zA-Z0-9._-]/g, '') || 'com.example.app';
  const partition = req.androidVersion >= 13 ? 'init_boot' : 'boot';

  if (req.mode === 'adb-disable') {
    return {
      packageName: pkg,
      mode: req.mode,
      androidVersion: req.androidVersion,
      commands: [
        '# 1. 验证设备已连接',
        'adb devices',
        '# 2. 免 Root 冻结（停用）指定应用，桌面图标将隐藏，随时可解冻',
        `adb shell pm disable-user --user 0 ${pkg}`,
        '# 3. 如需恢复（解冻）应用，执行以下命令',
        `adb shell pm enable ${pkg}`,
      ],
      note: '适用于所有 Android 机型，无需 Root，重启手机后依然保持冻结状态。',
      colo: 'LOCAL',
      sourceMode: 'local-preview',
    };
  }

  if (req.mode === 'adb-suspend') {
    return {
      packageName: pkg,
      mode: req.mode,
      androidVersion: req.androidVersion,
      commands: [
        '# 1. 仅暂停应用运行（桌面图标变灰，保留桌面位置，不清除数据）',
        `adb shell cmd package suspend --user 0 ${pkg}`,
        '# 2. 解除暂停（恢复使用）',
        `adb shell cmd package unsuspend --user 0 ${pkg}`,
      ],
      note: 'Android 9+ 支持，适合高频但耗电的社交或购物应用。',
      colo: 'LOCAL',
      sourceMode: 'local-preview',
    };
  }

  if (req.mode === 'dhizuku') {
    return {
      packageName: pkg,
      mode: req.mode,
      androidVersion: req.androidVersion,
      commands: [
        '# 前置：系统设置中先退出所有账号，确保无多开分身',
        '# 1. 授予 Dhizuku 设备所有者 (Device Owner) 权限',
        'adb shell dpm set-device-owner com.rosan.dhizuku/.server.DhizukuDAReceiver',
        '# 2. 授权成功后即可在 雹 (Hail) 中选择 Dhizuku 冻结',
        `adb shell pm disable-user --user 0 ${pkg}`,
      ],
      note: '一次性授权后无需无线调试即可永久后台冻结，卸载 Dhizuku 前需在 App 内取消激活。',
      colo: 'LOCAL',
      sourceMode: 'local-preview',
    };
  }

  return {
    packageName: pkg,
    mode: req.mode,
    androidVersion: req.androidVersion,
    commands: [
      '# 1. 确认进入 Fastboot 模式',
      'adb reboot bootloader',
      '# 2. 验证 Fastboot 连接状态',
      'fastboot devices',
      `# 3. 刷入修补后的 ${partition}.img 镜像（A/B 分区示例）`,
      `fastboot flash ${partition} patched_${partition}.img`,
      '# 4. 重启系统完成 Root 注入',
      'fastboot reboot',
    ],
    note: `Android ${req.androidVersion} 对应目标分区通常为 ${partition}，刷入前请核对当前槽位 (fastboot getvar current-slot)。`,
    colo: 'LOCAL',
    sourceMode: 'local-preview',
  };
}

export async function runDeviceDiagnosis(
  input: DiagnoseRequest
): Promise<DiagnoseResponse> {
  try {
    const res = await fetch('/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      return { ...data, sourceMode: 'edge-function' };
    }
  } catch {
    // Fallback cleanly when served statically without Wrangler Pages dev
  }
  return localDiagnoseFallback(input);
}

export async function generateEdgeCommands(
  req: CommandRequest
): Promise<CommandResponse> {
  try {
    const params = new URLSearchParams({
      pkg: req.pkg,
      mode: req.mode,
      androidVersion: String(req.androidVersion),
    });
    const res = await fetch(`/api/commands?${params.toString()}`);
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      return { ...data, sourceMode: 'edge-function' };
    }
  } catch {
    // Fallback cleanly when served statically without Wrangler Pages dev
  }
  return localCommandFallback(req);
}

export interface BookingSubmitPayload {
  phoneModel: string;
  systemVersion: string;
  serviceType: 'root' | 'freeze' | 'unbrick';
  bootloaderUnlocked: boolean;
  hasPc: boolean;
  contact: string;
  notes?: string;
}

export interface BookingSubmitResult {
  ok: boolean;
  configured?: boolean;
  sentToTelegram?: boolean;
  bookingId?: string;
  querySecret?: string;
  aiReply?: string;
  summaryText?: string;
  message?: string;
  error?: string;
}

export interface BookingProgressMessage {
  id: string;
  sender: 'admin' | 'customer';
  text: string;
  timestamp: string;
}

export interface BookingProgressRecord {
  bookingId: string;
  phoneModel: string;
  systemVersion: string;
  serviceType: 'root' | 'freeze' | 'unbrick';
  status: 'pending' | 'accepted' | 'need_info' | 'rejected';
  statusLabel: string;
  aiReply: string;
  messages: BookingProgressMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedLocalBooking {
  bookingId: string;
  secret: string;
  phoneModel: string;
  createdAt: string;
}

const SAVED_BOOKINGS_KEY = 'rf_saved_bookings_v1';

export function loadSavedBookings(): SavedLocalBooking[] {
  try {
    const raw = window.localStorage.getItem(SAVED_BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedLocalBooking[];
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function saveLocalBooking(entry: SavedLocalBooking): SavedLocalBooking[] {
  const existing = loadSavedBookings().filter(
    (item) => item.bookingId !== entry.bookingId
  );
  const next = [entry, ...existing].slice(0, 10);
  try {
    window.localStorage.setItem(SAVED_BOOKINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
  return next;
}

export async function submitRemoteBooking(
  payload: BookingSubmitPayload
): Promise<BookingSubmitResult> {
  try {
    const res = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as BookingSubmitResult;
  } catch {
    return {
      ok: false,
      sentToTelegram: false,
      error: '网络请求失败，请检查服务器连接后重试。',
    };
  }
}

export async function fetchBookingStatus(
  bookingId: string,
  secret: string
): Promise<{ ok: boolean; booking?: BookingProgressRecord; error?: string }> {
  try {
    const params = new URLSearchParams({
      bookingId: bookingId.trim().toUpperCase(),
      secret: secret.trim().toUpperCase(),
    });
    const res = await fetch(`/api/booking-status?${params.toString()}`);
    return (await res.json()) as {
      ok: boolean;
      booking?: BookingProgressRecord;
      error?: string;
    };
  } catch {
    return { ok: false, error: '查询预约进度失败，请稍后重试。' };
  }
}

export async function sendCustomerBookingReply(
  bookingId: string,
  secret: string,
  message: string
): Promise<{ ok: boolean; booking?: BookingProgressRecord; error?: string }> {
  try {
    const res = await fetch('/api/booking-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId: bookingId.trim().toUpperCase(),
        secret: secret.trim().toUpperCase(),
        message,
      }),
    });
    return (await res.json()) as {
      ok: boolean;
      booking?: BookingProgressRecord;
      error?: string;
    };
  } catch {
    return { ok: false, error: '发送留言失败，请稍后重试。' };
  }
}

export async function sendAiSupportChat(payload: {
  phoneModel?: string;
  systemVersion?: string;
  serviceType?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ ok: boolean; reply?: string; error?: string }> {
  try {
    const res = await fetch('/api/ai-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as { ok: boolean; reply?: string; error?: string };
  } catch {
    return { ok: false, error: 'AI 客服请求失败，请稍后重试。' };
  }
}

export type ToolOs = 'Windows' | 'macOS' | 'Linux' | 'Android' | '通用';

export interface PlatformToolLink {
  os: ToolOs;
  url: string;
}

export interface ToolDownloadItem {
  id: string;
  name: string;
  /** Legacy single download URL; may be absent for platform-only tools. */
  url?: string;
  platforms?: PlatformToolLink[];
  description?: string;
  updatedAt: string;
}

/** All usable download links for a tool: platform links first, then the legacy single URL. */
export function getToolLinks(tool: ToolDownloadItem): PlatformToolLink[] {
  const links: PlatformToolLink[] = [];
  if (Array.isArray(tool.platforms)) {
    for (const platform of tool.platforms) {
      if (platform && typeof platform.url === 'string' && platform.url) {
        links.push(platform);
      }
    }
  }
  if (links.length === 0 && typeof tool.url === 'string' && tool.url) {
    links.push({ os: '通用', url: tool.url });
  }
  return links;
}

export async function fetchToolDownloads(): Promise<{
  ok: boolean;
  tools: ToolDownloadItem[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/tools', { cache: 'no-store' });
    const data = (await res.json()) as {
      ok?: boolean;
      tools?: ToolDownloadItem[];
      error?: string;
    };
    if (!res.ok || !data.ok || !Array.isArray(data.tools)) {
      return {
        ok: false,
        tools: [],
        error: data.error ?? '获取工具下载列表失败，请稍后重试。',
      };
    }
    return { ok: true, tools: data.tools };
  } catch {
    return {
      ok: false,
      tools: [],
      error: '网络连接异常，暂时无法加载工具下载列表。',
    };
  }
}
