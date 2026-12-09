import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, Stethoscope, TerminalSquare } from 'lucide-react';
import {
  generateEdgeCommands,
  runDeviceDiagnosis,
  type CommandResponse,
  type DiagnoseResponse,
} from '../utils/commandEngine';
import { CodeBlock } from './CodeBlock';

const BRAND_OPTIONS: { id: string; label: string }[] = [
  { id: 'xiaomi', label: '小米 / Redmi / 澎湃 OS' },
  { id: 'samsung', label: '三星 Samsung' },
  { id: 'pixel', label: 'Google Pixel' },
  { id: 'oneplus', label: '一加 / OPPO / realme' },
  { id: 'huawei', label: '华为 / 荣耀' },
  { id: 'vivo', label: 'vivo / iQOO' },
  { id: 'other', label: '其他品牌' },
];

const COMMAND_MODES: { id: 'adb-disable' | 'adb-suspend' | 'dhizuku' | 'fastboot-root'; label: string }[] = [
  { id: 'adb-disable', label: 'ADB 停用（冻结）应用' },
  { id: 'adb-suspend', label: 'ADB 暂停应用' },
  { id: 'dhizuku', label: 'Dhizuku 设备所有者授权' },
  { id: 'fastboot-root', label: 'Fastboot 刷入 Root 镜像' },
];

export function DiagnoseSection() {
  const [brand, setBrand] = useState('xiaomi');
  const [androidVersion, setAndroidVersion] = useState(14);
  const [goal, setGoal] = useState<'root' | 'freeze'>('freeze');
  const [bootloaderUnlocked, setBootloaderUnlocked] = useState(false);
  const [hasPc, setHasPc] = useState(true);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnosis, setDiagnosis] = useState<DiagnoseResponse | null>(null);

  const [pkg, setPkg] = useState('');
  const [mode, setMode] = useState<(typeof COMMAND_MODES)[number]['id']>('adb-disable');
  const [generating, setGenerating] = useState(false);
  const [commandResult, setCommandResult] = useState<CommandResponse | null>(null);

  const handleDiagnose = async (e: FormEvent) => {
    e.preventDefault();
    if (diagnosing) return;
    setDiagnosing(true);
    try {
      const result = await runDeviceDiagnosis({
        brand,
        androidVersion,
        bootloaderUnlocked,
        hasPc,
        goal,
      });
      setDiagnosis(result);
    } finally {
      setDiagnosing(false);
    }
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (generating) return;
    setGenerating(true);
    try {
      const result = await generateEdgeCommands({
        pkg: pkg.trim(),
        mode,
        androidVersion,
      });
      setCommandResult(result);
    } finally {
      setGenerating(false);
    }
  };

  const selectClass =
    'w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors';

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-10">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            设备诊断与指令生成
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-2">
            输入设备信息即可获得适合你的 Root / 免 Root 冻结路径建议，并可按应用包名生成可直接复制执行的 ADB / Fastboot 指令。
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Diagnosis */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-orange-600" />
              一键诊断推荐路径
            </h2>
            <form onSubmit={handleDiagnose} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">手机品牌</label>
                  <select value={brand} onChange={(e) => setBrand(e.target.value)} className={selectClass}>
                    {BRAND_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>{b.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Android 版本</label>
                  <select
                    value={androidVersion}
                    onChange={(e) => setAndroidVersion(Number(e.target.value) || 14)}
                    className={selectClass}
                  >
                    {[10, 11, 12, 13, 14, 15, 16].map((v) => (
                      <option key={v} value={v}>Android {v}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">目标</label>
                  <select value={goal} onChange={(e) => setGoal(e.target.value as 'root' | 'freeze')} className={selectClass}>
                    <option value="freeze">免 Root 冻结</option>
                    <option value="root">获取 Root 权限</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">BL 解锁状态</label>
                  <select
                    value={String(bootloaderUnlocked)}
                    onChange={(e) => setBootloaderUnlocked(e.target.value === 'true')}
                    className={selectClass}
                  >
                    <option value="false">未解锁 BL</option>
                    <option value="true">已解锁 BL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">电脑环境</label>
                  <select
                    value={String(hasPc)}
                    onChange={(e) => setHasPc(e.target.value === 'true')}
                    className={selectClass}
                  >
                    <option value="true">有电脑及数据线</option>
                    <option value="false">无电脑（纯手机）</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={diagnosing}
                className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-50"
              >
                {diagnosing ? '诊断中…' : '开始诊断'}
              </button>
            </form>

            {diagnosis && (
              <div className="border-t border-slate-100 pt-4 space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{diagnosis.recommendedPath}</span>
                  <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-[11px]">
                    难度：{diagnosis.difficulty} · 约 {diagnosis.estimatedMinutes} 分钟
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px]">
                    {diagnosis.sourceMode === 'edge-function' ? '边缘函数实时诊断' : '本地规则诊断'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">目标分区：{diagnosis.partitionTarget}</p>
                {diagnosis.warnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                    {diagnosis.warnings.map((w, i) => (
                      <p key={i} className="text-xs text-amber-800 flex gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                )}
                <ol className="space-y-1.5">
                  {diagnosis.checklist.map((item, i) => (
                    <li key={i} className="text-xs text-slate-700 flex gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Command generator */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <TerminalSquare className="w-4 h-4 text-orange-600" />
              ADB / Fastboot 指令生成
            </h2>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">应用包名（Fastboot 模式可留空）</label>
                <input
                  type="text"
                  value={pkg}
                  onChange={(e) => setPkg(e.target.value)}
                  placeholder="例如：com.example.app"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">指令类型</label>
                <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className={selectClass}>
                  {COMMAND_MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={generating}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-sm transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <ClipboardList className="w-4 h-4" />
                {generating ? '生成中…' : '生成指令'}
              </button>
            </form>

            {commandResult && (
              <div className="space-y-2">
                <CodeBlock
                  filename={`${commandResult.mode} · Android ${commandResult.androidVersion} · ${commandResult.packageName}`}
                  code={commandResult.commands.join('\n')}
                  caption={commandResult.note}
                />
                <p className="text-[11px] text-slate-400">
                  {commandResult.sourceMode === 'edge-function' ? '由边缘函数生成' : '由本地规则生成（离线预览）'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
