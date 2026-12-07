import { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { FREEZE_METHODS, type FreezeMethod } from '../data/tutorials';
import { CodeBlock } from './CodeBlock';
import { ResilientImage } from './ResilientImage';

type FreezeTab = 'methods' | 'comparison';

const FREEZE_COMPARISON_ROWS = [
  {
    dimension: '是否需要解锁 BL / Root',
    rootMode: '需要（Magisk / KernelSU）',
    shizukuMode: '不需要（无线调试即可）',
    dhizukuMode: '不需要（仅首次 ADB 设设备所有者）',
  },
  {
    dimension: '重启后是否自动失效',
    rootMode: '永久保持，开机即生效',
    shizukuMode: '已冻结 App 保持冻结；服务本身重启需重激活',
    dhizukuMode: '永久保持，重启无需任何重连操作',
  },
  {
    dimension: '冻结后图标与数据状态',
    rootMode: '隐藏或暂停，用户数据完整保留',
    shizukuMode: '停用隐藏 / 暂停置灰，数据完整保留',
    dhizukuMode: '系统级隐藏与停用，数据完整保留',
  },
  {
    dimension: '银行 / 政务 / 游戏风控',
    rootMode: '需配合 Shamiko 或 KSU 白名单隐藏',
    shizukuMode: '完全原生环境，零 Root 风险',
    dhizukuMode: '完全原生环境，部分 App 可能检测多用户状态',
  },
];

export function FreezeSection() {
  const [activeTab, setActiveTab] = useState<FreezeTab>('methods');
  const [activeMethodId, setActiveMethodId] =
    useState<FreezeMethod['id']>('shizuku');

  const activeMethod =
    FREEZE_METHODS.find((m) => m.id === activeMethodId) ?? FREEZE_METHODS[0];

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
        {/* Compact Header + Sandbox Split */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
              <ResilientImage
                src="/src/assets/images/diagram_rootless_freeze_sandbox_1796666401777.jpg"
                alt="免 Root 无线调试桥接与沙盒冻结隔离示意图"
                fallbackTitle="免 Root 应用沙盒隔离示意图"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <h1
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              免 Root 权限冻结应用教程
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              无需解锁 Bootloader（适用于华为、荣耀或未达解锁条件的小米旗舰），借助{' '}
              <strong className="font-semibold text-slate-900">
                Shizuku 无线调试 / Dhizuku 设备所有者 / 原生 ADB
              </strong>{' '}
              即可将流氓应用彻底隔离，保留银行支付与系统 OTA 升级。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="font-mono text-xs font-semibold text-emerald-700 mb-1">
                  pm disable-user（停用）
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  隐藏桌面图标且后台零唤醒，通过 雹 (Hail) 快捷方式一键解冻启动。
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="font-mono text-xs font-semibold text-slate-900 mb-1">
                  cmd package suspend（暂停）
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  保留灰色图标在桌面，限制后台运行与弹窗唤醒，数据完全保留。
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sub-Section Tabs */}
        <div
          role="tablist"
          aria-label="免 Root 冻结板块"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'methods'}
            onClick={() => setActiveTab('methods')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'methods'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            01. 三种免 Root 冻结实操
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'comparison'}
            onClick={() => setActiveTab('comparison')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'comparison'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            02. Root 与免 Root 对比
          </button>
        </div>

        {activeTab === 'methods' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950">
                  选择免 Root 实现方案
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  切换不同实现方式查看原理、持久性及国产 ROM 常见避坑提示。
                </p>
              </div>
              <div
                role="tablist"
                aria-label="免 Root 冻结方式"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
              >
                {FREEZE_METHODS.map((method) => {
                  const active = method.id === activeMethod.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveMethodId(method.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {method.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <div className="text-xs text-slate-500 mb-1">底层原理</div>
                  <div className="text-sm font-medium text-slate-900 leading-relaxed">
                    {activeMethod.mechanism}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">重启持久性</div>
                  <div className="text-sm text-slate-700 leading-relaxed">
                    {activeMethod.rebootPersistence}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">电脑依赖程度</div>
                  <div className="text-sm font-semibold text-emerald-700">
                    {activeMethod.pcRequired}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">推荐场景</div>
                  <div className="text-sm text-slate-700 leading-relaxed">
                    {activeMethod.bestFor}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>标准配置流程</span>
                  </div>
                  <ol className="space-y-2.5 text-sm text-slate-700">
                    {activeMethod.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="font-mono text-xs font-semibold text-emerald-700 mt-0.5 tabular-nums">
                          0{idx + 1}.
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>常见报错与国产 ROM 避坑</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-amber-900/90 leading-relaxed">
                    {activeMethod.pitfalls.map((pitfall, idx) => (
                      <li key={idx}>• {pitfall}</li>
                    ))}
                  </ul>
                </div>

                {activeMethod.id === 'dhizuku' && (
                  <CodeBlock
                    filename="Dhizuku 设备所有者一次性授权命令"
                    code={`# 1. 确认手机已退出所有云账号并关闭应用双开\nadb devices\n\n# 2. 授予 Dhizuku Device Owner 权限\nadb shell dpm set-device-owner com.rosan.dhizuku/.server.DhizukuDAReceiver`}
                  />
                )}

                {activeMethod.id === 'adb' && (
                  <CodeBlock
                    filename="免 Root 常用 ADB 冻结与恢复命令"
                    code={`# 查看第三方应用包名列表\nadb shell pm list packages -3\n\n# 停用指定应用（桌面隐藏，随时可恢复）\nadb shell pm disable-user --user 0 com.xunmeng.pinduoduo\n\n# 恢复已停用的应用\nadb shell pm enable com.xunmeng.pinduoduo`}
                  />
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            <div className="px-6 py-5 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-950">
                Root 冻结 vs 免 Root 冻结横向对比
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                根据自身设备能否解锁 BL 与金融风控需求选择合适模式。
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4 whitespace-nowrap">评估维度</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Root 冻结 (Scene / 雹)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Shizuku + 雹 (免 Root)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Dhizuku (免 Root)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {FREEZE_COMPARISON_ROWS.map((row) => (
                    <tr key={row.dimension} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4 font-semibold text-slate-950 whitespace-nowrap">
                        {row.dimension}
                      </td>
                      <td className="py-3.5 px-4">{row.rootMode}</td>
                      <td className="py-3.5 px-4">{row.shizukuMode}</td>
                      <td className="py-3.5 px-4">{row.dhizukuMode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
