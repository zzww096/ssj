import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Send, RotateCcw } from 'lucide-react';
import { sendAiSupportChat } from '../utils/commandEngine';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_QUESTIONS = [
  '小米澎湃 OS 怎么申请解锁 Bootloader？',
  'Android 14 应该修补 boot.img 还是 init_boot.img？',
  '免 Root 冻结手机重启后会失效吗？',
  '华为或荣耀无法解锁 BL 该怎么冻结应用？',
];

export function AiSupportSection() {
  const [phoneModel, setPhoneModel] = useState('');
  const [systemVersion, setSystemVersion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        '你好，我是 AI 刷机客服。你可以告诉我你的手机型号、系统版本和需求（例如获取 Root 权限、免 Root 冻结应用或救砖），我会为你解答操作流程与注意事项。',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const sendMessageText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextHistory: ChatMessage[] = [
      ...messages,
      { role: 'user', content: trimmed },
    ];
    setMessages(nextHistory);
    setInput('');
    setError('');
    setSending(true);

    const res = await sendAiSupportChat({
      phoneModel: phoneModel.trim() || undefined,
      systemVersion: systemVersion.trim() || undefined,
      messages: nextHistory,
    });

    setSending(false);
    if (res.ok && res.reply) {
      setMessages([...nextHistory, { role: 'assistant', content: res.reply }]);
    } else {
      setError(res.error ?? 'AI 客服暂时无法回复，请稍后重试。');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendMessageText(input);
  };

  const handleReset = () => {
    setMessages([
      {
        role: 'assistant',
        content:
          '对话已重置。请告诉我你的手机型号、系统版本和具体问题，我来为你提供建议。',
      },
    ]);
    setError('');
  };

  return (
    <section className="py-10 lg:py-12">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl">
          <h1
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 mb-2.5"
            style={{ textWrap: 'balance' }}
          >
            AI 刷机与冻结在线客服
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            无论是预约前的机型可行性咨询，还是 Root 修补与 Shizuku 报错排查，都可以直接向 AI 客服提问。
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Zone: Context Inputs & Starter Questions */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                补充设备信息（选填，回答更精准）
              </div>
              <input
                type="text"
                aria-label="手机型号"
                value={phoneModel}
                onChange={(e) => setPhoneModel(e.target.value)}
                placeholder="手机型号，如：一加 12"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
              />
              <input
                type="text"
                aria-label="系统版本"
                value={systemVersion}
                onChange={(e) => setSystemVersion(e.target.value)}
                placeholder="系统版本，如：ColorOS 14 / Android 14"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
              />
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">
                常见问题快捷提问
              </div>
              <div className="flex flex-col gap-2">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessageText(q)}
                    className="text-left px-3 py-2 text-xs text-slate-700 bg-white hover:bg-orange-50/70 hover:text-orange-800 border border-slate-200 hover:border-orange-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Zone: Live AI Support Chat Box */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Bot className="w-4 h-4 text-orange-600 shrink-0" />
                <span>AI 刷机客服对话</span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>清空对话</span>
              </button>
            </div>

            <div className="p-5 h-[360px] overflow-y-auto space-y-4 bg-white">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-[#F8FAFC] border border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="text-[11px] font-semibold mb-1 opacity-70">
                      {msg.role === 'user' ? '我' : 'AI 刷机客服'}
                    </div>
                    {msg.content}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200">
                    AI 客服正在思考回复...
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} aria-hidden="true" />
            </div>

            {error && (
              <div className="mx-5 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="p-4 border-t border-slate-200 bg-[#F8FAFC] flex gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入手机型号、报错提示或你的疑问..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-orange-600"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>发送</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
