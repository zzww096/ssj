import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Send,
  X,
} from 'lucide-react';
import {
  submitRemoteBooking,
  type BookingSubmitPayload,
  type BookingSubmitResult,
} from '../utils/commandEngine';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SERVICE_OPTIONS: {
  id: BookingSubmitPayload['serviceType'];
  label: string;
}[] = [
  { id: 'root', label: '获取 Root 权限' },
  { id: 'freeze', label: '免 Root 冻结' },
  { id: 'unbrick', label: '变砖救砖恢复' },
];

export function BookingModal({ isOpen, onClose }: BookingModalProps) {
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

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    setCopiedSummary(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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
  };

  const handleCopySummary = async () => {
    if (!result?.summaryText) return;
    try {
      await navigator.clipboard.writeText(result.summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      setCopiedSummary(false);
    }
  };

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
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-[#F8FAFC]">
          <div>
            <h2
              id="booking-modal-title"
              className="font-display text-lg font-bold text-slate-950"
            >
              预约远程刷机与权限协助
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              提交后预约单将直接推送至 Telegram 管理员并由 AI 生成前置建议
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预约窗口"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {result ? (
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
                      <div className="font-mono text-xs font-semibold text-emerald-900 pt-1 tabular-nums">
                        预约单号：{result.bookingId}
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
                      <div className="font-mono text-xs font-semibold text-amber-950 pt-1 tabular-nums">
                        预约单号：{result.bookingId}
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
                          <span>复制明细</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {result.summaryText}
                  </pre>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  重新填写
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  完成关闭
                </button>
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
