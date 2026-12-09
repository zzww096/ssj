import type { PagesFunction } from '../types';

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const pkg =
    (url.searchParams.get('pkg') ?? '').replace(/[^a-zA-Z0-9._-]/g, '') ||
    'com.example.app';
  const mode = url.searchParams.get('mode') ?? 'shizuku';
  const parsedVersion = Number(url.searchParams.get('androidVersion') ?? '14');
  const androidVersion =
    Number.isFinite(parsedVersion) && parsedVersion > 0
      ? Math.trunc(parsedVersion)
      : 14;

  const partition = androidVersion >= 13 ? 'init_boot' : 'boot';

  let commands: string[] = [];
  let note = '';

  if (mode === 'adb-disable') {
    commands = [
      `# 1. 验证设备已连接`,
      `adb devices`,
      `# 2. 免 Root 冻结（停用）指定应用，桌面图标将隐藏，随时可解冻`,
      `adb shell pm disable-user --user 0 ${pkg}`,
      `# 3. 如需恢复（解冻）应用，执行以下命令`,
      `adb shell pm enable ${pkg}`,
    ];
    note = '适用于所有 Android 机型，无需 Root，重启手机后依然保持冻结状态。';
  } else if (mode === 'adb-suspend') {
    commands = [
      `# 1. 仅暂停应用运行（桌面图标变灰，保留桌面位置，不清除数据）`,
      `adb shell cmd package suspend --user 0 ${pkg}`,
      `# 2. 解除暂停（恢复使用）`,
      `adb shell cmd package unsuspend --user 0 ${pkg}`,
    ];
    note = 'Android 9+ 支持，适合高频但耗电的社交或购物应用。';
  } else if (mode === 'dhizuku') {
    commands = [
      `# 前置：系统设置中先退出所有账号，确保无多开分身`,
      `# 1. 授予 Dhizuku 设备所有者 (Device Owner) 权限`,
      `adb shell dpm set-device-owner com.rosan.dhizuku/.server.DhizukuDAReceiver`,
      `# 2. 授权成功后即可在 雹 (Hail) 中选择 Dhizuku 冻结`,
      `adb shell pm disable-user --user 0 ${pkg}`,
    ];
    note = '一次性授权后无需无线调试即可永久后台冻结，卸载 Dhizuku 前需在 App 内取消激活。';
  } else {
    commands = [
      `# 1. 确认进入 Fastboot 模式`,
      `adb reboot bootloader`,
      `# 2. 验证 Fastboot 连接状态`,
      `fastboot devices`,
      `# 3. 刷入修补后的 ${partition}.img 镜像（A/B 分区示例）`,
      `fastboot flash ${partition} patched_${partition}.img`,
      `# 4. 重启系统完成 Root 注入`,
      `fastboot reboot`,
    ];
    note = `Android ${androidVersion} 对应目标分区通常为 ${partition}，刷入前请核对当前槽位 (fastboot getvar current-slot)。`;
  }

  return new Response(
    JSON.stringify({
      packageName: pkg,
      mode,
      androidVersion,
      commands,
      note,
      colo: context.request.cf?.colo ?? 'EDGE',
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
};
