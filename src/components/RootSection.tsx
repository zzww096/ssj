import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  BRAND_BL_MATRIX,
  ROOT_SCHEMES,
  ROOT_STEPS,
  type RootScheme,
} from '../data/tutorials';
import { CodeBlock } from './CodeBlock';
import { ResilientImage } from './ResilientImage';

type RootTab = 'schemes' | 'bootloader' | 'steps';

export function RootSection() {
  const [activeTab, setActiveTab] = useState<RootTab>('schemes');
  const [selectedSchemeId, setSelectedSchemeId] =
    useState<RootScheme['id']>('kernelsu');

  const activeScheme =
    ROOT_SCHEMES.find((s) => s.id === selectedSchemeId) ?? ROOT_SCHEMES[0];

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
        {/* Compact Header + Architecture Split */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h1
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              Android 获取 Root 权限教程
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              现代 Android 提权的核心是 <strong className="font-semibold text-slate-900">解锁 Bootloader + 修补原厂引导镜像</strong>。对于 Android 13 及以上（GKI 2.0）设备，请务必先分清修补{' '}
              <code className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                init_boot.img
              </code>{' '}
              还是{' '}
              <code className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                boot.img
              </code>
              。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="font-mono text-xs font-semibold text-slate-900 mb-1">
                  Android 12 及以下 · boot.img
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  内核与 Ramdisk 同在 boot 分区，Magisk 与 APatch 均修补 boot.img。
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <div className="font-mono text-xs font-semibold text-slate-900 mb-1">
                  Android 13+ GKI · init_boot.img
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Magisk / KSU LKM 修补 init_boot.img；APatch 与 GKI 内核仍刷入 boot.img。
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
              <ResilientImage
                src="/src/assets/images/diagram_root_kernel_layers_1796666401262.jpg"
                alt="Android Bootloader、Linux 内核与用户空间层级结构示意图"
                fallbackTitle="Android 内核与权限分层示意图"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Clean Sub-Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Root 教程板块"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schemes'}
              onClick={() => setActiveTab('schemes')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'schemes'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              01. 主流方案对比
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bootloader'}
              onClick={() => setActiveTab('bootloader')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'bootloader'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              02. 品牌 BL 解锁条件
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'steps'}
              onClick={() => setActiveTab('steps')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'steps'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              03. 刷入与救砖步骤
            </button>
          </div>
        </div>

        {/* Tab 1: Magisk vs KernelSU vs APatch */}
        {activeTab === 'schemes' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950">
                  三大 Root 方案对比
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  切换查看不同方案的实现层级、目标分区与隐藏风控能力。
                </p>
              </div>
              <div
                role="tablist"
                aria-label="Root 方案选择"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
              >
                {ROOT_SCHEMES.map((scheme) => {
                  const active = scheme.id === activeScheme.id;
                  return (
                    <button
                      key={scheme.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedSchemeId(scheme.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {scheme.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <div className="text-xs text-slate-500 mb-1">实现层级</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {activeScheme.layer}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">修补目标分区</div>
                  <div className="font-mono text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200/80 rounded-md px-2.5 py-1.5 inline-block">
                    {activeScheme.targetPartition}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">隐藏 / 抗风控能力</div>
                  <div className="text-sm font-medium text-slate-800">
                    {activeScheme.stealthLevel}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">适用人群</div>
                  <div className="text-sm text-slate-700 leading-relaxed">
                    {activeScheme.bestFor}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 mb-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>核心优势</span>
                  </div>
                  <ul className="space-y-2 text-sm text-slate-700">
                    {activeScheme.pros.map((pro, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {pro}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 mb-3">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>注意事项与局限</span>
                  </div>
                  <ul className="space-y-2 text-sm text-slate-700">
                    {activeScheme.cons.map((con, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {con}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Brand Bootloader Matrix */}
        {activeTab === 'bootloader' && (
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            <div className="px-6 py-5 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-slate-950">
                主流品牌 Bootloader 解锁条件对照表
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                解锁 Bootloader 通常会清空全部用户数据，动手前请确认品牌门槛与备份情况。
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4 whitespace-nowrap">设备品牌</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">解锁难度</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">官方工具 / 命令</th>
                    <th className="py-3.5 px-4">关键门槛说明</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">数据影响</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {BRAND_BL_MATRIX.map((row) => (
                    <tr key={row.brand} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4 font-semibold text-slate-950 whitespace-nowrap">
                        {row.brand}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-medium text-slate-800">
                        {row.unlockDifficulty}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {row.officialTool}
                      </td>
                      <td className="py-3.5 px-4 leading-relaxed min-w-[260px]">
                        {row.keyRequirement}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                        {row.dataWipe}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Step-by-Step Workflow */}
        {activeTab === 'steps' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ROOT_STEPS.map((step) => (
              <article
                key={step.index}
                className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-baseline gap-2.5 mb-2">
                    <span className="font-mono text-sm font-semibold text-orange-600 tabular-nums">
                      {step.index}.
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-950">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    {step.summary}
                  </p>
                  <ul className="space-y-2 text-sm text-slate-700 mb-4">
                    {step.details.map((detail, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="font-mono text-xs text-slate-400 mt-1 select-none">
                          —
                        </span>
                        <span className="leading-relaxed">{detail}</span>
                      </li>
                    ))}
                  </ul>
                  {step.warning && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{step.warning}</span>
                    </div>
                  )}
                </div>
                {step.code && (
                  <CodeBlock
                    filename={step.code.filename}
                    code={step.code.code}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
