export interface CodeBlockItem {
  filename: string;
  language: string;
  code: string;
  caption?: string;
}

export interface TutorialStep {
  index: string;
  title: string;
  summary: string;
  details: string[];
  warning?: string;
  code?: CodeBlockItem;
}

export interface BrandBlRow {
  brand: string;
  unlockDifficulty: string;
  officialTool: string;
  keyRequirement: string;
  dataWipe: string;
}

export interface RootScheme {
  id: 'magisk' | 'kernelsu' | 'apatch';
  name: string;
  layer: string;
  targetPartition: string;
  stealthLevel: string;
  bestFor: string;
  pros: string[];
  cons: string[];
}

export interface FreezeMethod {
  id: 'shizuku' | 'dhizuku' | 'adb';
  name: string;
  mechanism: string;
  rebootPersistence: string;
  pcRequired: string;
  bestFor: string;
  steps: string[];
  pitfalls: string[];
}

export interface AppPackagePreset {
  label: string;
  packageName: string;
  category: string;
}

export const BRAND_BL_MATRIX: BrandBlRow[] = [
  {
    brand: 'Google Pixel',
    unlockDifficulty: '极易 · 原生支持',
    officialTool: 'fastboot flashing unlock',
    keyRequirement: '开发者选项开启 OEM 解锁即可秒解，无等待期',
    dataWipe: '强制清除全部用户数据',
  },
  {
    brand: '一加 / 真我 (部分)',
    unlockDifficulty: '中等 · 需深度测试',
    officialTool: 'Depth Testing APK + Fastboot',
    keyRequirement: '一加国行/海外版大多可直接解锁，真我需申请深度测试包',
    dataWipe: '强制清除全部用户数据',
  },
  {
    brand: '小米 / Redmi',
    unlockDifficulty: '严格 · 社区等级制',
    officialTool: '小米官方解锁工具 (Mi Unlock)',
    keyRequirement: '澎湃 OS 需社区 5 级 + 答题通过并绑定账号等待 72-168 小时',
    dataWipe: '强制清除全部用户数据',
  },
  {
    brand: '三星 Galaxy',
    unlockDifficulty: '中等 · 熔断风险',
    officialTool: 'Download 模式 + Odin',
    keyRequirement: '解锁后 Knox 永久熔断 (0x1)，部分银行/支付功能不可逆失效',
    dataWipe: '强制清除全部用户数据',
  },
  {
    brand: '华为 / 荣耀 / OPPO 主系',
    unlockDifficulty: '关闭 · 无法常规解锁',
    officialTool: '官方已关闭申请通道',
    keyRequirement: '近五年机型不支持官方解 BL，强烈建议直接使用免 Root 冻结方案',
    dataWipe: '不适用（免 Root 无需擦除）',
  },
];

export const ROOT_SCHEMES: RootScheme[] = [
  {
    id: 'magisk',
    name: 'Magisk (面具)',
    layer: 'Ramdisk / Init 用户空间注入',
    targetPartition: 'boot.img (≤A12) / init_boot.img (≥A13)',
    stealthLevel: '中上（需配合 Zygisk + Shamiko 模块隐藏）',
    bestFor: '全机型兼容性最广，模块生态极其丰富（LSPosed、字体、温控）',
    pros: [
      '兼容 Android 6 到 Android 15+ 绝大多数老旧与新款机型',
      '支持直接修补官方原厂 boot / init_boot 镜像，无需更换第三方内核',
      '遇到异常模块可在开机按音量减进入安全模式自动禁用全部模块',
    ],
    cons: [
      '挂载痕迹位于用户空间，银行/金融类风控 App 检测日益严格',
      '每次系统 OTA 升级后需按流程保留槽位重新安装',
    ],
  },
  {
    id: 'kernelsu',
    name: 'KernelSU (KSU)',
    layer: 'Linux 内核空间直接提权',
    targetPartition: 'GKI 2.0 内核 boot.img 或 LKM 挂载',
    stealthLevel: '极高（默认无感，仅向白名单应用授予 su）',
    bestFor: 'Android 12+ GKI 2.0 新机，对隐藏 Root（银行、游戏、政务 App）要求极高',
    pros: [
      '采用白名单机制：未授权应用在内核层完全感知不到任何 Root 痕迹',
      '支持 App Profile 精细隔离，可单应用控制挂载命名空间与权限边界',
      'LKM（可加载内核模块）模式现已支持像 Magisk 一样直接修补镜像',
    ],
    cons: [
      '老旧非 GKI 内核机型需自行编译内核源码，门槛较高',
      '部分依赖旧版 Magisk 脚本的模块需额外安装 ZygiskNext 兼容层',
    ],
  },
  {
    id: 'apatch',
    name: 'APatch',
    layer: 'KernelPatch 内核级修补',
    targetPartition: 'boot.img（直接修补原厂内核二进制）',
    stealthLevel: '高（支持超级密钥 SuperKey 与内核模块 KPModule）',
    bestFor: '非 GKI 内核或无法找到现成 KernelSU 内核包、但希望获得内核级隐蔽性的设备',
    pros: [
      '无需官方源码编译即可为任意 ARM64 内核注入 KernelPatch 内核级权限',
      '同时兼容 KPM 内核模块与常规 Android 用户空间模块',
      '修补流程与 Magisk 类似，提取官方 boot.img 即可完成注入',
    ],
    cons: [
      'Android 13+ 机型修补目标仍需为包含内核本体的 boot.img，而非 init_boot.img',
      '社区生态相对较新，部分冷门厂商特殊内核结构可能存在兼容性差异',
    ],
  },
];

export const ROOT_STEPS: TutorialStep[] = [
  {
    index: '01',
    title: '核对分区规范：boot.img 还是 init_boot.img？',
    summary:
      '这是 Android 13 以后刷机最容易变砖的分水岭。选错修补镜像会导致无限重启或 Root 失效。',
    details: [
      '出厂预装 Android 13 及以上（GKI 2.0 架构）的机型，Ramdisk 从 boot 分区剥离至独立的 init_boot 分区。',
      'Magisk 与 KernelSU LKM 模式需提取并修补 init_boot.img；若使用 APatch 或刷写完整 GKI 内核，则目标为 boot.img。',
      '务必下载与手机当前系统版本号（Build Number）完全一致的官方完整线刷包，使用 payload-dumper-go 提取镜像。',
    ],
    warning: '严禁跨版本或跨区域刷入他人提取的 boot/init_boot 镜像，极易引发基带丢失、Wi-Fi 失效或卡开机 Logo。',
    code: {
      filename: '从 payload.bin 提取原厂镜像',
      language: 'bash',
      code: `# 下载官方卡刷/线刷包解压得到 payload.bin 后，仅提取所需分区镜像
./payload-dumper-go -p init_boot,boot payload.bin

# 检查输出目录 extracted_* 下的文件大小
# init_boot.img 通常为 8MB，boot.img 通常为 64MB~192MB`,
    },
  },
  {
    index: '02',
    title: '解锁 Bootloader 与 Fastboot 通信校验',
    summary:
      '在获取 Root 前，设备必须处于 Bootloader Unlocked 状态，否则任何非官方签名的镜像均会被硬件安全启动拦截。',
    details: [
      '进入手机“设置 -> 关于手机”，连续点击版本号开启开发者选项，打开“OEM 解锁”与“USB 调试”。',
      '电脑安装 Google 官方 Platform-Tools，使用原装数据线连接手机并授权 USB 调试指纹。',
      '执行 adb reboot bootloader 进入 Fastboot 界面，确认设备序列号正常识别后再执行解锁。',
    ],
    code: {
      filename: 'Fastboot 解锁与状态检查',
      language: 'bash',
      code: `# 1. 重启至 Bootloader (Fastboot) 模式
adb reboot bootloader

# 2. 验证连接与当前活动槽位 (A/B 分区设备关键步骤)
fastboot devices
fastboot getvar current-slot

# 3. 执行解锁 (Pixel / 一加通用；小米请使用官方 Mi Unlock 工具)
fastboot flashing unlock`,
    },
  },
  {
    index: '03',
    title: '修补镜像并刷入设备（附救砖回退指令）',
    summary:
      '在手机端安装管理器完成镜像修补，传回电脑后通过 Fastboot 刷入对应分区，并保留原厂镜像作为随时回退的救砖底牌。',
    details: [
      '将原厂 init_boot.img（或 boot.img）拷入手机，在 Magisk / KernelSU / APatch 管理器中点击“安装 -> 选择并修补一个文件”。',
      '将生成的 patched_*.img 传回电脑，先使用 fastboot boot 临时启动测试（部分支持 ramdisk 的老机型适用）或直接 flash 刷入。',
      '如遇无法开机，立刻长按电源+音量减退回 Fastboot，刷回步骤 01 提取的原厂未修改镜像即可秒级救砖。',
    ],
    code: {
      filename: '刷入修补镜像与紧急救砖命令',
      language: 'bash',
      code: `# 刷入修补后的 init_boot (Android 13+ 示例)
fastboot flash init_boot magisk_patched-28000.img
fastboot reboot

# 若刷入后卡死在开机画面，强制重启进入 Fastboot 执行原厂恢复：
fastboot flash init_boot init_boot_stock.img
fastboot reboot`,
    },
  },
  {
    index: '04',
    title: '隐藏 Root 环境与配置冻结协同',
    summary:
      '成功 Root 后，建议立即部署隐藏模块并配合冻结工具管理流氓软件自启链，同时保护金融与常用应用正常运行。',
    details: [
      'KernelSU 用户直接在管理器为目标 App 勾选“卸载模块（默认取消挂载）”即可屏蔽绝大多数检测；仅对 Scene、雹 (Hail) 等工具赋予超级用户权限。',
      'Magisk 用户请在设置中开启 Zygisk，刷入 Shamiko 与 Play Integrity Fix 模块，并将检测应用加入“遵守排除列表”列表（勿开启“强制执行排除列表”）。',
      '结合 雹 (Hail) 的 Root 模式或 Thanox 乖巧模式，可将高耗电应用的唤醒链彻底切断。',
    ],
  },
];

export const FREEZE_METHODS: FreezeMethod[] = [
  {
    id: 'shizuku',
    name: 'Shizuku + 雹 (Hail)',
    mechanism: '通过无线调试获得 ADB 级别系统接口 (UID 2000)，免 Root 调用 pm disable-user / suspend',
    rebootPersistence: '已冻结的应用重启依然保持冻结；仅 Shizuku 服务本身在重启后需无线调试一键激活',
    pcRequired: 'Android 11+ 无需电脑，手机端“无线调试” 1 分钟激活',
    bestFor: '95% 普通用户与未解 BL 旗舰机的日常省电与防自启首选方案',
    steps: [
      '下载安装 Shizuku（开源）与 雹 (Hail) 两款极简工具。',
      '开启手机“开发者选项 -> 无线调试”，点击“使用配对码配对设备”，在通知栏输入 6 位配对码完成 Shizuku 配对。',
      '小米/澎湃OS 务必同时打开“USB调试（安全设置）”；ColorOS/一加务必开启底部“禁止权限监控”。',
      '启动 Shizuku 服务后，在 雹 (Hail) 设置中将工作模式设为“Shizuku - 停用”或“Shizuku - 暂停”，即可一键冻结应用并生成桌面快捷解冻图标。',
    ],
    pitfalls: [
      '连接 Wi-Fi 才可开启无线调试；激活完成后可随时关闭无线调试开关，不影响已冻结应用继续保持隔离。',
      '切勿冻结系统桌面、输入法、电话、短信或权限管理组件，否则可能导致黑屏或无法输入密码。',
    ],
  },
  {
    id: 'dhizuku',
    name: 'Dhizuku (Device Owner 模式)',
    mechanism: '利用 Android 企业设备所有者权限 (Device Owner) 实现永久系统级冻结，底层不依赖无线调试常驻',
    rebootPersistence: '完全持久化！手机关机重启后无需任何重新激活操作，直接双击桌面图标即用即冻',
    pcRequired: '仅首次配置需要连接电脑执行一条 ADB 命令（之后彻底摆脱电脑）',
    bestFor: '厌烦重启后重新配对 Shizuku、且有电脑可完成一次初始化的进阶用户',
    steps: [
      '关键前置：进入手机“设置 -> 账号与同步”，暂时退出小米/OPPO/Google 等所有系统账号并关闭应用多开分身。',
      '连接电脑执行：adb shell dpm set-device-owner com.rosan.dhizuku/.server.DhizukuDAReceiver。',
      '提示 Success 后即可重新登录手机账号，随后在 雹 (Hail) 中授权 Dhizuku 并切换为“Dhizuku - 隐藏/停用”模式。',
    ],
    pitfalls: [
      '若系统存在“工作资料”或“应用双开（user 999）”，dpm 命令会报错 Not allowed to set the device owner，需先删除分身空间。',
      '日后如需卸载 Dhizuku，必须先在其 App 内点击“取消激活设备所有者”，不可直接强删。',
    ],
  },
  {
    id: 'adb',
    name: '纯 ADB 命令行精简与停用',
    mechanism: '无需在手机保留任何第三方冻结管理器，直接通过 ADB Shell 下发系统原生包管理指令',
    rebootPersistence: '永久生效，除非手动执行 pm enable 或恢复出厂设置',
    pcRequired: '需要电脑执行 ADB 命令（或第二台手机通过甲壳虫 ADB 助手执行）',
    bestFor: '极简主义者、只希望永久停用内置预装软件与广告组件的用户',
    steps: [
      '开启 USB 调试并连接电脑，运行 adb shell pm list packages 查找目标包名。',
      '使用 pm disable-user --user 0 <包名> 停用应用（桌面图标隐藏、后台零唤醒，随时可 enable 恢复）。',
      '对于部分高频但不想隐藏桌面图标的 App，可使用 cmd package suspend --user 0 <包名> 将其置灰休眠。',
    ],
    pitfalls: [
      '不建议随意使用 pm uninstall 彻底卸载系统核心组件，优先使用可逆的 disable-user 命令。',
    ],
  },
];

export const APP_PACKAGE_PRESETS: AppPackagePreset[] = [
  { label: '淘宝', packageName: 'com.taobao.taobao', category: '电商' },
  { label: '拼多多', packageName: 'com.xunmeng.pinduoduo', category: '电商' },
  { label: '抖音', packageName: 'com.ss.android.ugc.aweme', category: '短视频' },
  { label: '小红书', packageName: 'com.xingin.xhs', category: '社交' },
  { label: '百度地图', packageName: 'com.baidu.BaiduMap', category: '出行' },
  { label: '美团', packageName: 'com.sankuai.meituan', category: '生活' },
  { label: '系统更新 (小米)', packageName: 'com.android.updater', category: '系统组件' },
];
