import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Smartphone } from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import type { ActiveView } from './Header';

interface BrandAdStep {
  title: string;
  path: string;
  note: string;
}

interface BrandAdGuide {
  id: string;
  brand: string;
  osName: string;
  summary: string;
  steps: BrandAdStep[];
  extraTip: string;
}

const BRAND_AD_GUIDES: BrandAdGuide[] = [
  {
    id: 'xiaomi',
    brand: '小米 / Redmi',
    osName: 'HyperOS / MIUI',
    summary:
      '小米系广告主要集中在系统广告服务（MSA）与内置工具的内容推荐模块，无需 Root 即可关闭九成以上推荐。',
    steps: [
      {
        title: '关闭系统个性化广告推荐',
        path: '设置 → 隐私保护（或 密码与安全）→ 系统安全 → 广告服务 → 关闭「个性化广告推荐」',
        note: '关闭后系统将停止基于用户画像分发开屏与信息流广告。',
      },
      {
        title: '关闭桌面负一屏与全局搜索推荐',
        path: '桌面右滑进入负一屏 → 右上角设置 → 关闭「热点资讯 / 热门活动」；桌面下拉搜索 → 设置 → 关闭「热搜推荐」',
        note: '可明显减少桌面滑屏和搜索框下方的资讯流卡片。',
      },
      {
        title: '逐个关停内置 App 内容推荐',
        path: '依次打开 天气、日历、文件管理、下载管理、小米浏览器 → 设置 → 隐私设置 → 关闭「内容推荐 / 资讯推荐」',
        note: '小米内置工具的开关各自独立，建议按常用频率逐一关闭。',
      },
      {
        title: '小爱建议与钱包通知拦截',
        path: '设置 → 通知与控制中心 → 应用通知 → 关闭「小米钱包 / 小米视频 / 游戏中心 / 浏览器」营销通知',
        note: '避免锁屏界面频繁弹出促销活动提醒。',
      },
    ],
    extraTip:
      '进阶提示：如果仍看到系统内置广告，可在「免 Root 冻结」板块生成 ADB 命令，安全停用 com.miui.systemAdSolution（不影响系统正常开机）。',
  },
  {
    id: 'oppo',
    brand: 'OPPO / 一加 / 真我',
    osName: 'ColorOS / realme UI',
    summary:
      'ColorOS 与 realme UI 的广告主要分布在锁屏画报、全局搜索、软件商店及应用推荐通知中，全部支持原生设置关闭。',
    steps: [
      {
        title: '限制系统广告跟踪与个性化推荐',
        path: '设置 → 权限与隐私（或 隐私）→ 广告与隐私 / 设备标识与广告 → 开启「限制广告跟踪」并关闭「个性化推荐」',
        note: '建议同时点击「重置设备广告标识符」，清除已有广告关联记录。',
      },
      {
        title: '关闭乐划锁屏（锁屏杂志）',
        path: '设置 → 桌面与锁屏 → 乐划锁屏 → 关闭总开关',
        note: '可彻底消除每次点亮屏幕时出现的图文新闻与推广卡片。',
      },
      {
        title: '清理全局搜索与应用安装推荐',
        path: '桌面下拉全局搜索 → 右上角设置 → 关闭「应用推荐 / 热门搜索 / 资讯内容」',
        note: '在「软件商店 → 我的 → 右上角设置」中也可一并关闭安装页猜你喜欢。',
      },
      {
        title: '关闭系统日历、天气与钱包推送',
        path: '分别进入 日历 / 天气 / 钱包 → 设置 → 关闭「商业推广 / 内容推荐 / 活动通知」',
        note: '关闭后仅保留基础天气预报与日程提醒功能。',
      },
    ],
    extraTip:
      '安装第三方 APK 时若出现安全检测推荐下载页，可在安装界面的右上角设置中关闭「应用推荐」或「相关资源推荐」。',
  },
  {
    id: 'vivo',
    brand: 'vivo / iQOO',
    osName: 'OriginOS / Funtouch OS',
    summary:
      'OriginOS 界面流畅度高，广告多来自默认浏览器、阅图锁屏及应用商店活动弹窗，按路径关闭后日常使用非常清爽。',
    steps: [
      {
        title: '关闭系统级个性化广告',
        path: '设置 → 安全与隐私 / 隐私 → 更多安全设置 / 广告与隐私 → 关闭「个性化广告」与「体验改进计划」',
        note: '从系统底层减少商业内容匹配分发。',
      },
      {
        title: '关闭阅图锁屏与负一屏卡片',
        path: '设置 → 桌面、锁屏与壁纸 → 锁屏设置 → 阅图锁屏 → 关闭开关；负一屏设置中关闭非必要资讯卡片',
        note: '防止锁屏界面自动更换并附带外链推广。',
      },
      {
        title: '精简内置浏览器与全局搜索',
        path: '打开 vivo 浏览器 → 底部菜单 → 设置 → 首页样式设为「简洁模式」，并关闭「消息推送」',
        note: '全局搜索设置内同步关闭「热门搜索 / 应用推荐 / 广告推送」。',
      },
      {
        title: '关闭应用商店装机推荐通知',
        path: 'vivo 应用商店 → 管理 → 设置 → 消息管理 → 关闭「推荐通知 / 活动促销」',
        note: '配合系统通知管理禁用非核心系统工具的营销通知权限。',
      },
    ],
    extraTip:
      '建议在「设置 → 应用与权限 → 通知与状态栏」中将「i 主题」「游戏中心」的非必要通知直接关闭。',
  },
  {
    id: 'huawei',
    brand: '华为 / 荣耀',
    osName: 'HarmonyOS / MagicOS',
    summary:
      '华为与荣耀系统广告主要体现在智慧搜索、负一屏资讯流、杂志锁屏以及应用市场推广位，几分钟即可全部关闭。',
    steps: [
      {
        title: '开启限制广告跟踪',
        path: '设置 → 隐私 → 广告与隐私 → 开启「限制广告跟踪」并点击「重置广告标识符」',
        note: '阻断应用与系统组件读取设备广告识别码。',
      },
      {
        title: '关闭智慧助手·今天（负一屏）资讯',
        path: '桌面右滑进入负一屏 → 点击左上角或右上角头像 → 设置 / 资讯 → 关闭「今日头条 / 热门活动 / 服务推荐」',
        note: '保留快捷快递、步数与付款码即可，移除冗余商业卡片。',
      },
      {
        title: '净化桌面下拉搜索',
        path: '桌面下拉打开智慧搜索 → 右上角更多（四点或设置图标）→ 设置 → 关闭「热搜榜单 / 应用推荐 / 搜索建议推送」',
        note: '关闭后下拉仅检索本机应用、联系人和文件，速度快且无广告。',
      },
      {
        title: '关闭应用市场与浏览器推荐',
        path: '应用市场 → 我的 → 设置 → 关闭「内容推荐」与「消息通知」；杂志锁屏设置中关闭网络自动更新图库',
        note: '在华为视频、音乐和阅读等软件的「我的 → 设置」中同样可关闭开屏与推荐。',
      },
    ],
    extraTip:
      '新版 HarmonyOS / MagicOS 桌面文件夹内如果出现「猜你喜欢」推荐栏，长按文件夹名称编辑后把底部的「推荐应用」开关关闭即可。',
  },
  {
    id: 'samsung',
    brand: '三星',
    osName: 'One UI',
    summary:
      '国行与国际版 One UI 的系统内置广告较少，主要为三星账号定制服务推荐、应用商店弹窗及三星浏览器主页资讯。',
    steps: [
      {
        title: '关闭三星账号定制广告与营销信息',
        path: '设置 → 安全性与隐私（或 隐私）→ 其他隐私设置 → 定制服务 → 关闭「自定义广告和直效营销」',
        note: '在设置顶部的「三星账号 → 隐私」中同步关闭「接收营销信息」。',
      },
      {
        title: '关闭 Samsung Free / 负一屏资讯流',
        path: '双指捏合桌面进入编辑模式 → 向右滑至负一屏页 → 直接关闭顶部总开关',
        note: '关闭后桌面左滑不再加载新闻或短视频推荐页。',
      },
      {
        title: '三星应用商店与天气推广关闭',
        path: '打开 Galaxy Store → 菜单 → 设置 → 关闭「接收新闻和特别优惠」',
        note: '避免应用商店向通知栏推送折扣和游戏活动。',
      },
      {
        title: '启用三星浏览器内置广告拦截',
        path: '三星浏览器 → 底部菜单 → 广告拦截器 → 开启推荐的规则组件（如 AdGuard Content Blocker）',
        note: '原生支持网页内容过滤，无需额外配置 Root 宿主文件。',
      },
    ],
    extraTip:
      '三星设备如仅为日常去广告，强烈建议保持 Knox 熔断状态为 0x0（不解锁 Bootloader），以免失去 Samsung Pay 和安全文件夹功能。',
  },
];

interface HeroSectionProps {
  onSelectView: (view: ActiveView) => void;
}

export function HeroSection({ onSelectView }: HeroSectionProps) {
  const [selectedBrand, setSelectedBrand] = useState<string>('xiaomi');
  const currentBrand =
    BRAND_AD_GUIDES.find((item) => item.id === selectedBrand) ??
    BRAND_AD_GUIDES[0];

  const handleGo = (view: ActiveView) => {
    onSelectView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-10">
        {/* 1. Prominent Warning Banner for Non-Professional Users */}
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 sm:p-6 flex flex-col sm:flex-row items-start gap-4"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0 text-amber-700">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 flex-1">
            <h2 className="font-display text-base sm:text-lg font-bold text-amber-950">
              重要提醒：非专业玩家切勿轻易尝试刷机或获取 Root 权限
            </h2>
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
              解锁 Bootloader、刷入错误版本的{' '}
              <code className="font-mono text-xs px-1 py-0.5 rounded bg-amber-100 text-amber-950">
                boot / init_boot
              </code>{' '}
              镜像，或误删系统核心服务，极易导致<strong className="font-semibold">手机无法进入系统（卡开机界面、无限重启或黑屏变砖）</strong>、个人数据全部清空以及失去官方保修与指纹支付功能。
              如仅需减少系统广告或控制后台耗电，请优先参考下方「各品牌关闭系统广告方法」或「免 Root 冻结」板块；如确需刷机且不确定操作细节，请先咨询 AI 客服或使用顶部预约远程服务。
            </p>
          </div>
        </div>

        {/* 2. Overview Banner */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-slate-500 tracking-wide mb-3">
              Android 权限管理、系统净化与后台治理手册
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-950 leading-[1.16] mb-4"
              style={{
                fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)',
                textWrap: 'balance',
              }}
            >
              安全掌控手机权限：从系统去广告到深度调校
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-7">
              普通用户可先通过系统自带开关无损关闭各品牌广告；进阶玩家可通过顶部导航栏进入{' '}
              <code className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                Root 教程
              </code>{' '}
              与{' '}
              <code className="font-mono text-[13px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                免 Root 冻结
              </code>{' '}
              板块，或随时联系 AI 客服解答机型兼容性问题。
            </p>
            <div>
              <button
                type="button"
                onClick={() => handleGo('ai-support')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>咨询 AI 刷机客服</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[240px] rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
              <ResilientImage
                src="/src/assets/images/hero_edge_android_arch_1796666400764.jpg"
                alt="智能手机硬件芯片与系统权限架构示意图"
                fallbackTitle="Android 硬件与权限架构示意图"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 3. Brand-by-Brand System Ad Removal Guide */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <p className="text-xs font-medium text-orange-600 mb-1">
                零风险原生设置 · 无需解锁与 Root
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                各品牌手机关闭系统广告方法
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md">
              不同品牌系统菜单名称随大版本更新略有差异，如找不到具体菜单可通过设置顶部的搜索框直接输入关键词（如「广告」「推荐」）。
            </p>
          </div>

          {/* Brand Switcher Tabs */}
          <div
            role="tablist"
            aria-label="选择手机品牌查看关闭广告步骤"
            className="flex flex-wrap gap-2"
          >
            {BRAND_AD_GUIDES.map((item) => {
              const isSelected = item.id === currentBrand.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedBrand(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{item.brand}</span>
                </button>
              );
            })}
          </div>

          {/* Selected Brand Panel */}
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-950">
                    {currentBrand.brand}
                  </h3>
                  <span className="font-mono text-xs text-slate-500">
                    {currentBrand.osName}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {currentBrand.summary}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {currentBrand.steps.map((step, idx) => (
                <div
                  key={step.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-semibold text-orange-600 tabular-nums mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <h4 className="font-display text-sm sm:text-base font-bold text-slate-950">
                      {step.title}
                    </h4>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs font-medium text-slate-800 leading-relaxed">
                    {step.path}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {step.note}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{currentBrand.extraTip}</p>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
