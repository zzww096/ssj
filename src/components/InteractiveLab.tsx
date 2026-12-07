import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Terminal } from 'lucide-react';
import { APP_PACKAGE_PRESETS } from '../data/tutorials';
import {
  generateEdgeCommands,
  runDeviceDiagnosis,
  type CommandRequest,
  type CommandResponse,
  type DiagnoseResponse,
} from '../utils/commandEngine';
import { CodeBlock } from './CodeBlock';

const BRAND_OPTIONS = [
  { id: 'xiaomi', label: '小米 / Redmi (澎湃 OS / MIUI)' },
  { id: 'oneplus', label: '一加 / 真我 / OPPO (ColorOS)' },
  { id: 'pixel', label: 'Google Pixel (原生 Android)' },
  { id: 'samsung', label: '三星 Galaxy (One UI)' },
  { id: 'huawei', label: '华为 / 荣耀 (HarmonyOS / MagicOS)' },
];

const COMMAND_MODES: { id: CommandRequest['mode']; label: string }[] = [
  { id: 'adb-disable', label: 'ADB 停用冻结' },
  { id: 'adb-suspend', label: 'ADB 置灰暂停' },
  { id: 'dhizuku', label: 'Dhizuku 授权' },
  { id: 'fastboot-root', label: 'Fastboot 刷入' },
];

export function InteractiveLab() {
  const [brand, setBrand] = useState<string>('xiaomi');
  const [androidVersion, setAndroidVersion] = useState<number>(14);
  const [bootloaderUnlocked, setBootloaderUnlocked] = useState<boolean>(false);
  const [hasPc, setHasPc] = useState<boolean>(true);
  const [goal, setGoal] = useState<'freeze' | 'root'>('freeze');

  const [diagnosis, setDiagnosis] = useState<DiagnoseResponse | null>(null);
  const [loadingDiag, setLoadingDiag] = useState<boolean>(false);

  const [pkg, setPkg] = useState<string>('com.xunmeng.pinduoduo');
  const [cmdMode, setCmdMode] = useState<CommandRequest['mode']>('adb-disable');
  const [cmdResult, setCmdResult] = useState<CommandResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingDiag(true);
    runDeviceDiagnosis({
      brand,
      androidVersion,
      bootloaderUnlocked,
      hasPc,
      goal,
    }).then((res) => {
      if (!cancelled) {
        setDiagnosis(res);
        setLoadingDiag(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [brand, androidVersion, bootloaderUnlocked, hasPc, goal]);

  useEffect(() => {
    let cancelled = false;
    generateEdgeCommands({
      pkg,
      mode: cmdMode,
      androidVersion,
    }).then((res) => {
      if (!cancelled) {
        setCmdResult(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pkg, cmdMode, androidVersion]);

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl">
          <h1
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 mb-2.5"
            style={{ textWrap: 'balance' }}
          >
            设备权限诊断与脚本生成器
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            选择设备品牌与 Android 版本，实时评估 Root 或免 Root 冻结方案，并生成可直接复制执行的 ADB / Fastboot 命令行。
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Zone: Interactive Parameter Deck */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                目标需求
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setGoal('freeze')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    goal === 'freeze'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  免 Root 冻结应用
                </button>
                <button
                  type="button"
                  onClick={() => setGoal('root')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    goal === 'root'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  获取 Root 权限
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="device-brand"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                手机品牌与系统
              </label>
              <select
                id="device-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
              >
                {BRAND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="android-version-slider"
                  className="text-xs font-semibold text-slate-700"
                >
                  Android 系统版本
                </label>
                <span className="font-mono text-xs font-semibold text-orange-700 tabular-nums">
                  Android {androidVersion}
                </span>
              </div>
              <input
                id="android-version-slider"
                type="range"
                min={9}
                max={15}
                step={1}
                value={androidVersion}
                onChange={(e) => setAndroidVersion(Number(e.target.value))}
                className="w-full accent-orange-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                <span>9</span>
                <span>11 (无线调试)</span>
                <span>13 (GKI 2.0)</span>
                <span>15</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setHasPc((v) => !v)}
                className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  hasPc
                    ? 'bg-white border-slate-300 text-slate-950'
                    : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-[11px] text-slate-500">电脑环境</div>
                <div className="text-xs font-semibold mt-0.5">
                  {hasPc ? '有电脑 (可执行 ADB)' : '无电脑 (纯手机端)'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBootloaderUnlocked((v) => !v)}
                className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  bootloaderUnlocked
                    ? 'bg-white border-slate-300 text-slate-950'
                    : 'bg-slate-100 border-slate-200 text-slate-600'
                }`}
              >
                <div className="text-[11px] text-slate-500">Bootloader 状态</div>
                <div className="text-xs font-semibold mt-0.5">
                  {bootloaderUnlocked ? '已解锁 (Unlocked)' : '未解锁 (Locked)'}
                </div>
              </button>
            </div>
          </div>

          {/* Right Zone: Live Diagnostic Output + Command Builder */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                <h3 className="font-display text-lg font-bold text-slate-950">
                  诊断评估结果
                </h3>
                {loadingDiag && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    计算中
                  </span>
                )}
              </div>

              {diagnosis && (
                <div className="pt-5 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                      <div className="text-xs text-slate-500 mb-1">推荐路线</div>
                      <div className="text-sm font-bold text-slate-950">
                        {diagnosis.recommendedPath}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                      <div className="text-xs text-slate-500 mb-1">目标分区 / 方式</div>
                      <div className="font-mono text-xs font-semibold text-orange-700 mt-1">
                        {diagnosis.partitionTarget}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                      <div className="text-xs text-slate-500 mb-1">操作难度与耗时</div>
                      <div className="text-sm font-semibold text-slate-900 tabular-nums">
                        {diagnosis.difficulty} · 约 {diagnosis.estimatedMinutes} 分钟
                      </div>
                    </div>
                  </div>

                  {diagnosis.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>风险与系统前置提示</span>
                      </div>
                      {diagnosis.warnings.map((warn, idx) => (
                        <p key={idx} className="text-xs text-amber-900 leading-relaxed">
                          • {warn}
                        </p>
                      ))}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>建议执行步骤</span>
                    </div>
                    <ol className="space-y-2 text-sm text-slate-700">
                      {diagnosis.checklist.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="font-mono text-xs font-semibold text-slate-400 mt-0.5 tabular-nums">
                            0{idx + 1}.
                          </span>
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Command Builder */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-orange-600 shrink-0" />
                  <h3 className="font-display text-lg font-bold text-slate-950">
                    ADB / Fastboot 指令生成器
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {COMMAND_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCmdMode(m.id)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        cmdMode === m.id
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  选择常见应用包名或手动输入
                </div>
                <div className="flex flex-wrap gap-2 mb-3">
                  {APP_PACKAGE_PRESETS.map((preset) => {
                    const active = pkg === preset.packageName;
                    return (
                      <button
                        key={preset.packageName}
                        type="button"
                        onClick={() => setPkg(preset.packageName)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-orange-50 border-orange-300 text-orange-800'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  aria-label="应用包名"
                  value={pkg}
                  onChange={(e) => setPkg(e.target.value)}
                  placeholder="输入包名，例如 com.taobao.taobao"
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 font-mono text-xs text-slate-900 focus:outline-2 focus:outline-orange-600"
                />
              </div>

              {cmdResult && (
                <CodeBlock
                  filename={`生成命令 · ${cmdResult.packageName}`}
                  code={cmdResult.commands.join('\n')}
                  caption={cmdResult.note}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
