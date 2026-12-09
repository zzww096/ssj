import type { PagesFunction } from '../types';

export interface DiagnoseInput {
  brand: string;
  androidVersion: number;
  bootloaderUnlocked: boolean;
  hasPc: boolean;
  goal: 'root' | 'freeze';
}

export interface DiagnoseResult {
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
}

function evaluateDevice(
  input: DiagnoseInput,
  colo: string,
  country: string
): DiagnoseResult {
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
              ? `连接电脑执行 fastboot flashing unlock 完成 Bootloader 解锁`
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
        provider: 'Cloudflare Pages Functions',
        colo,
        country,
      },
    };
  }

  // 免 Root 冻结路径
  const freezeWarnings: string[] = [];
  let freezePath = 'Shizuku (无线调试) + 雹 (Hail)';
  let freezeDifficulty = '简单';
  let freezeMinutes = 8;

  if (input.androidVersion < 11) {
    freezeWarnings.push('Android 10 及以下系统无原生“无线调试”开关，激活 Shizuku 需连接电脑执行 ADB。');
    freezePath = input.hasPc ? '电脑 ADB 激活 Shizuku + 雹 / 小黑屋' : 'Dhizuku 设备所有者模式（需 PC 初始化一次）';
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
      provider: 'Cloudflare Pages Functions',
      colo,
      country,
    },
  };
}

const KNOWN_BRANDS = new Set([
  'xiaomi',
  'huawei',
  'samsung',
  'pixel',
  'oneplus',
  'oppo',
  'vivo',
  'honor',
  'other',
]);

function normalizeBrand(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const brand = value.trim().toLowerCase();
  return KNOWN_BRANDS.has(brand) ? brand : 'other';
}

function normalizeAndroidVersion(value: unknown, fallback = 14): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : fallback;
}

export const onRequestPost: PagesFunction = async (context) => {
  try {
    const body = (await context.request.json()) as Partial<DiagnoseInput>;
    const input: DiagnoseInput = {
      brand: normalizeBrand(body.brand, 'pixel'),
      androidVersion: normalizeAndroidVersion(body.androidVersion),
      bootloaderUnlocked: Boolean(body.bootloaderUnlocked),
      hasPc: body.hasPc !== false,
      goal: body.goal === 'root' ? 'root' : 'freeze',
    };

    const cf = context.request.cf;
    const result = evaluateDevice(
      input,
      cf?.colo ?? 'EDGE',
      cf?.country ?? 'GLOBAL'
    );

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ error: '请求体 JSON 格式无效，请检查参数后重试。' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
};

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const brand = normalizeBrand(url.searchParams.get('brand'), 'xiaomi');
  const androidVersion = normalizeAndroidVersion(
    url.searchParams.get('androidVersion')
  );
  const goal = url.searchParams.get('goal') === 'root' ? 'root' : 'freeze';
  const hasPc = url.searchParams.get('hasPc') !== 'false';
  const bootloaderUnlocked = url.searchParams.get('unlocked') === 'true';

  const cf = context.request.cf;
  const result = evaluateDevice(
    { brand, androidVersion, bootloaderUnlocked, hasPc, goal },
    cf?.colo ?? 'EDGE',
    cf?.country ?? 'GLOBAL'
  );

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
