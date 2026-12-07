import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  fetchBookingStatus,
  loadSavedBookings,
  saveLocalBooking,
  sendCustomerBookingReply,
  submitRemoteBooking,
  type BookingProgressRecord,
  type BookingSubmitPayload,
  type BookingSubmitResult,
  type SavedLocalBooking,
} from '../utils/commandEngine';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModalTab = 'create' | 'track';

const SERVICE_OPTIONS: {
  id: BookingSubmitPayload['serviceType'];
  label: string;
}[] = [
  { id: 'root', label: '获取 Root 权限' },
  { id: 'freeze', label: '免 Root 冻结' },
  { id: 'unbrick', label: '变砖救砖恢复' },
];

const STATUS_STYLE_MAP: Record<
  BookingProgressRecord['status'],
  { box: string; title: string; badge: string }
> = {
  pending: {
    box: 'border-amber-200 bg-amber-50/70',
    title: 'text-amber-950',
    badge: 'text-amber-800',
  },
  accepted: {
    box: 'border-emerald-200 bg-emerald-50/70',
    title: 'text-emerald-950',
    badge: 'text-emerald-800',
  },
  need_info: {
    box: 'border-orange-200 bg-orange-50/70',
    title: 'text-orange-950',
    badge: 'text-orange-800',
  },
  rejected: {
    box: 'border-slate-300 bg-slate-100',
    title: 'text-slate-900',
    badge: 'text-slate-600',
  },
};

export function BookingModal({ isOpen, onClose }: BookingModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('create');

  // Create booking form state
  const [phoneModel, setPhoneModel] = useState('');
  const [systemVersion, setSystemVersion] = useState('');
  const [serviceType, setServiceType] =
    useState<BookingSubmitPayload['serviceType']>('root');
  const [bootloaderUnlocked, setBootloaderUnlocked] = useState(false);
  const [hasPc, setHasPc] = useState(true);
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [result, setResult] = useState<BookingSubmitResult | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Track & reply state
  const [savedList, setSavedList] = useState<SavedLocalBooking[]>([]);
  const [lookupId, setLookupId] = useState('');
  const [lookupSecret, setLookupSecret] = useState('');
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [activeRecord, setActiveRecord] = useState<BookingProgressRecord | null>(
    null
  );
  const [replyInput, setReplyInput] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadProgress = useCallback(async (id: string, secret: string) => {
    const cleanId = id.trim().toUpperCase();
    const cleanSecret = secret.trim().toUpperCase();
    if (!cleanId || !cleanSecret) {
      setTrackError('请输入完整的预约单号与查询口令。');
      return;
    }
    setLookupId(cleanId);
    setLookupSecret(cleanSecret);
    setTrackError('');
    setLoadingStatus(true);
    const res = await fetchBookingStatus(cleanId, cleanSecret);
    setLoadingStatus(false);
    if (!res.ok || !res.booking) {
      setActiveRecord(null);
      setTrackError(res.error ?? '查询失败，请核对单号和查询口令。');
      return;
    }
    setActiveRecord(res.booking);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    setCopiedSummary(false);
    const list = loadSavedBookings();
    setSavedList(list);
    if (list.length > 0 && !lookupId) {
      setLookupId(list[0].bookingId);
      setLookupSecret(list[0].secret);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, lookupId]);

  useEffect(() => {
    if (isOpen && activeTab === 'track' && lookupId && lookupSecret && !activeRecord) {
      void loadProgress(lookupId, lookupSecret);
    }
  }, [isOpen, activeTab, lookupId, lookupSecret, activeRecord, loadProgress]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (phoneModel.trim().length < 2) {
      setValidationError('请填写完整的手机型号（例如：小米 14 Pro）。');
      return;
    }
    if (systemVersion.trim().length < 1) {
      setValidationError('请填写当前的系统版本（例如：HyperOS 2.0 / Android 15）。');
      return;
    }
    if (contact.trim().length < 2) {
      setValidationError('请填写联系方式（Telegram @用户名 / QQ / 微信），方便管理员联系。');
      return;
    }

    setSubmitting(true);
    const res = await submitRemoteBooking({
      phoneModel: phoneModel.trim(),
      systemVersion: systemVersion.trim(),
      serviceType,
      bootloaderUnlocked,
      hasPc,
      contact: contact.trim(),
      notes: notes.trim(),
    });
    setSubmitting(false);
    setResult(res);

    if (res.bookingId && res.querySecret) {
      const updated = saveLocalBooking({
        bookingId: res.bookingId,
        secret: res.querySecret,
        phoneModel: phoneModel.trim(),
        createdAt: new Date().toISOString().slice(0, 10),
      });
      setSavedList(updated);
      setLookupId(res.bookingId);
      setLookupSecret(res.querySecret);
      setActiveRecord(null);
    }
  };

  const handleCopySummary = async () => {
    if (!result?.summaryText) return;
    const extra = result.querySecret
      ? `\n查询口令：${result.querySecret}`
      : '';
    try {
      await navigator.clipboard.writeText(`${result.summaryText}${extra}`);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleSwitchToTrack = (id?: string, secret?: string) => {
    setActiveTab('track');
    if (id && secret) {
      void loadProgress(id, secret);
    } else if (lookupId && lookupSecret) {
      void loadProgress(lookupId, lookupSecret);
    }
  };

  const handleManualLookup = (e: FormEvent) => {
    e.preventDefault();
    void loadProgress(lookupId, lookupSecret);
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRecord || !lookupSecret || !replyInput.trim()) return;
    setSendingReply(true);
    setTrackError('');
    const res = await sendCustomerBookingReply(
      activeRecord.bookingId,
      lookupSecret,
      replyInput.trim()
    );
    setSendingReply(false);
    if (!res.ok || !res.booking) {
      setTrackError(res.error ?? '发送留言失败，请重试。');
      return;
    }
    setActiveRecord(res.booking);
    setReplyInput('');
  };

  const currentStatusStyle = activeRecord
    ? STATUS_STYLE_MAP[activeRecord.status]
    : STATUS_STYLE_MAP.pending;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 pt-4 pb-3 border-b border-slate-200 bg-[#F8FAFC] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2
                id="booking-modal-title"
                className="font-display text-lg font-bold text-slate-950"
              >
                预约远程刷机与进度回复
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                无需注册登录，提交后自动生成查询口令接收管理员接单通知与留言
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭预约窗口"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="预约功能切换"
            className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              onClick={() => setActiveTab('create')}
              className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'create'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              提交新预约
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'track'}
              onClick={() => handleSwitchToTrack()}
              className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'track'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {savedList.length > 0
                ? `进度与回复 (${savedList.length})`
                : '进度与回复'}
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto">
          {activeTab === 'track' ? (
            <div className="space-y-4">
              {savedList.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    本机最近的预约单
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedList.map((item) => {
                      const isCurrent = activeRecord?.bookingId === item.bookingId;
                      return (
                        <button
                          key={item.bookingId}
                          type="button"
                          onClick={() =>
                            void loadProgress(item.bookingId, item.secret)
                          }
                          className={`px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-slate-950 text-white border-slate-950'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span className="font-medium">{item.phoneModel}</span>
                          <span className="font-mono ml-1.5 opacity-80">
                            {item.bookingId.slice(-6)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <form
                onSubmit={handleManualLookup}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5"
              >
                <div className="text-xs font-semibold text-slate-700">
                  按单号与口令查询（跨设备可用）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={lookupId}
                    onChange={(e) => setLookupId(e.target.value)}
                    placeholder="预约单号，如 RF-20261207-XXXXXX"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-2 focus:outline-orange-600"
                  />
                  <input
                    type="text"
                    value={lookupSecret}
                    onChange={(e) => setLookupSecret(e.target.value)}
                    placeholder="12 位查询口令"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-2 focus:outline-orange-600"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loadingStatus}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{loadingStatus ? '查询中...' : '查询最新状态'}</span>
                  </button>
                </div>
              </form>

              {trackError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {trackError}
                </div>
              )}

              {activeRecord && (
                <div className="space-y-4">
                  {/* Live status banner */}
                  <div
                    className={`rounded-xl border p-4 space-y-2 ${currentStatusStyle.box}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span
                          className={`text-sm font-bold ${currentStatusStyle.title}`}
                        >
                          {activeRecord.statusLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void loadProgress(activeRecord.bookingId, lookupSecret)
                        }
                        disabled={loadingStatus}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-white/80 hover:bg-white border border-slate-200/80 text-slate-700 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${loadingStatus ? 'animate-spin' : ''}`}
                        />
                        <span>刷新</span>
                      </button>
                    </div>
                    <div className="text-xs text-slate-700 space-y-0.5">
                      <div>
                        设备：{activeRecord.phoneModel}（{activeRecord.systemVersion}）
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        单号：{activeRecord.bookingId} · 更新：{activeRecord.updatedAt}
                      </div>
                    </div>
                  </div>

                  {activeRecord.aiReply && (
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Bot className="w-3.5 h-3.5 text-orange-600" />
                        <span>AI 前置准备建议</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                        {activeRecord.aiReply}
                      </p>
                    </div>
                  )}

                  {/* Admin & Customer Message Thread */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <MessageSquare className="w-3.5 h-3.5 text-orange-600" />
                      <span>管理员回复与沟通记录</span>
                    </div>

                    {activeRecord.messages.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">
                        暂无管理员回复，管理员在 Telegram 点击接单或引用回复本单后将显示在这里。
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                        {activeRecord.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-lg p-3 text-xs space-y-1 ${
                              m.sender === 'admin'
                                ? 'bg-orange-50/70 border border-orange-200 text-slate-900'
                                : 'bg-slate-50 border border-slate-200 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold">
                                {m.sender === 'admin' ? 'Telegram 管理员' : '我（客户）'}
                              </span>
                              <span className="font-mono text-slate-400">
                                {m.timestamp}
                              </span>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">
                              {m.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleSendReply} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        maxLength={400}
                        value={replyInput}
                        onChange={(e) => setReplyInput(e.target.value)}
                        placeholder="向 Telegram 管理员补充说明或留言..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-2 focus:outline-orange-600"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyInput.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-lg cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingReply ? '发送中' : '留言'}</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          ) : result ? (
            <div className="space-y-4">
              {result.sentToTelegram ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-emerald-950">
                      预约单已发送给 Telegram 管理员
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      {result.message}
                    </p>
                    {result.bookingId && (
                      <div className="font-mono text-xs font-semibold text-emerald-900 pt-1 tabular-nums space-y-0.5">
                        <div>预约单号：{result.bookingId}</div>
                        {result.querySecret && (
                          <div>查询口令：{result.querySecret}（已自动保存至本机）</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-amber-950">
                      暂未送达 Telegram 管理员
                    </div>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      {result.error ?? '提交失败，请检查配置或网络后重试。'}
                    </p>
                    {result.bookingId && (
                      <div className="font-mono text-xs font-semibold text-amber-950 pt-1 tabular-nums space-y-0.5">
                        <div>预约单号：{result.bookingId}</div>
                        {result.querySecret && (
                          <div>查询口令：{result.querySecret}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {result.aiReply && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Bot className="w-4 h-4 text-orange-600 shrink-0" />
                    <span>AI 客服自动前置回复</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {result.aiReply}
                  </p>
                </div>
              )}

              {result.summaryText && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      预约单明细
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>复制明细与口令</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {result.summaryText}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  再提交一单
                </button>
                {result.bookingId && result.querySecret && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSwitchToTrack(result.bookingId, result.querySecret)
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors cursor-pointer"
                  >
                    查看接单进度与回复
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  预约服务类型
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {SERVICE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setServiceType(opt.id)}
                      className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        serviceType === opt.id
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="booking-phone-model"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    手机型号 *
                  </label>
                  <input
                    id="booking-phone-model"
                    type="text"
                    required
                    maxLength={80}
                    value={phoneModel}
                    onChange={(e) => setPhoneModel(e.target.value)}
                    placeholder="如：小米 14 Pro / Pixel 8"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="booking-system-version"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    系统版本 *
                  </label>
                  <input
                    id="booking-system-version"
                    type="text"
                    required
                    maxLength={60}
                    value={systemVersion}
                    onChange={(e) => setSystemVersion(e.target.value)}
                    placeholder="如：澎湃OS 2.0 / Android 15"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setBootloaderUnlocked((v) => !v)}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    bootloaderUnlocked
                      ? 'bg-orange-50/70 border-orange-300 text-slate-950'
                      : 'bg-[#F8FAFC] border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="text-[11px] text-slate-500">Bootloader 状态</div>
                  <div className="text-xs font-semibold mt-0.5">
                    {bootloaderUnlocked ? '已解锁 BL' : '未解锁 BL'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setHasPc((v) => !v)}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    hasPc
                      ? 'bg-orange-50/70 border-orange-300 text-slate-950'
                      : 'bg-[#F8FAFC] border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="text-[11px] text-slate-500">远程辅助设备</div>
                  <div className="text-xs font-semibold mt-0.5">
                    {hasPc ? '有电脑与数据线' : '仅手机端'}
                  </div>
                </button>
              </div>

              <div>
                <label
                  htmlFor="booking-contact"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  联系方式 *
                </label>
                <input
                  id="booking-contact"
                  type="text"
                  required
                  maxLength={80}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Telegram @用户名 / QQ / 微信号"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-notes"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  补充说明（选填）
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="例如：需要保留数据、隐藏银行检测、或希望使用 KernelSU"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600 resize-none"
                />
              </div>

              {validationError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {validationError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? '正在发送并生成 AI 建议...' : '提交预约'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
