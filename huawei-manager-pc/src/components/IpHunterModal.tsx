import { useState, useEffect } from 'react';
import {
  Target,
  Radio,
  Lock,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  History,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  ipHunterService,
  type IpHunterState,
  type IpHunterConfig,
} from '../utils/ipHunterService';
import type { HuaweiAPI } from '../api/huaweiApi';
import type { SignalInfo } from '../api/types';

interface IpHunterModalProps {
  isOpen: boolean;
  onClose: () => void;
  api: HuaweiAPI;
  currentWanIp: string;
  signal: SignalInfo | null;
  onIpChanged?: (newIp: string) => void;
}

export default function IpHunterModal({
  isOpen,
  onClose,
  api,
  currentWanIp,
  signal,
  onIpChanged,
}: IpHunterModalProps) {
  const [activeTab, setActiveTab] = useState<'ip' | 'tower'>('ip');
  const [state, setState] = useState<IpHunterState>(ipHunterService.getState());
  const [config, setConfig] = useState<IpHunterConfig>(ipHunterService.getConfig());
  const [customPrefix, setCustomPrefix] = useState(config.preferredSubnet || '10.87.');

  useEffect(() => {
    const unsubscribe = ipHunterService.subscribe(s => {
      setState(s);
      if (s.lastMatchedIp && onIpChanged) {
        onIpChanged(s.lastMatchedIp);
      }
    });
    return unsubscribe;
  }, [onIpChanged]);

  useEffect(() => {
    setConfig(ipHunterService.getConfig());
    setCustomPrefix(ipHunterService.getConfig().preferredSubnet);
  }, [isOpen]);

  if (!isOpen) return null;

  // Extract subnet from current IP (e.g. 10.87.26.179 -> 10.87.)
  const currentSubnetAuto = currentWanIp && currentWanIp !== '---'
    ? currentWanIp.split('.').slice(0, 2).join('.') + '.'
    : '10.87.';

  const handleStartHunt = async () => {
    ipHunterService.updateConfig({ preferredSubnet: customPrefix });
    await ipHunterService.startHunting(api, customPrefix, config.maxAttempts);
  };

  const handleCancelHunt = () => {
    ipHunterService.cancelHunting();
  };

  const handleToggleAutoGuard = (checked: boolean) => {
    ipHunterService.updateConfig({ autoGuardEnabled: checked });
    setConfig(prev => ({ ...prev, autoGuardEnabled: checked }));
  };

  const handleSavePreferredTower = () => {
    if (signal) {
      ipHunterService.savePreferredTowerFromSignal(signal);
      setConfig(ipHunterService.getConfig());
    }
  };

  const handleClearPreferredTower = () => {
    ipHunterService.clearPreferredTower();
    setConfig(ipHunterService.getConfig());
  };

  const handleToggleTowerGuard = (checked: boolean) => {
    ipHunterService.updateConfig({ towerGuardEnabled: checked });
    setConfig(prev => ({ ...prev, towerGuardEnabled: checked }));
  };

  const handleToggleTowerAutoRevert = (checked: boolean) => {
    ipHunterService.updateConfig({ towerAutoRevert: checked });
    setConfig(prev => ({ ...prev, towerAutoRevert: checked }));
  };

  const handleRevertTower = async () => {
    try {
      await api.refreshIp();
    } catch {
      // Ignore
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-[#121b2d] border border-cyan-500/30 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-700/60 bg-[#0b1324] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Target size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-100 flex items-center gap-2">
                تثبيت نطاق الـ IP والبرج المفضل
              </h3>
              <p className="text-[11px] text-gray-400">
                الحصول التلقائي على أفضل مسار للإنترنت والألعاب وتثبيت الاتصال بالبرج
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-700/50 bg-[#0e1626] px-5 pt-2 text-xs font-bold">
          <button
            onClick={() => setActiveTab('ip')}
            className={`flex items-center gap-1.5 pb-2.5 px-3 border-b-2 transition-colors ${
              activeTab === 'ip'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Target size={14} />
            <span>تثبيت نطاق الـ IP (IP Subnet)</span>
          </button>
          <button
            onClick={() => setActiveTab('tower')}
            className={`flex items-center gap-1.5 pb-2.5 px-3 border-b-2 transition-colors ${
              activeTab === 'tower'
                ? 'border-purple-400 text-purple-300'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            <Radio size={14} />
            <span>حارس البرج المعتمد (Tower Keeper)</span>
            {state.isTowerDeviated && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            )}
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'ip' ? (
            /* TAB 1: IP SUBNET HUNTER */
            <div className="space-y-4">
              {/* Current WAN IP Info Box */}
              <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-gray-500 block font-bold">عنوان الـ IP الحالي للمودم:</span>
                  <span className="text-sm font-mono font-black text-emerald-400" dir="ltr">
                    {currentWanIp}
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-[10px] text-gray-500 block font-bold">النطاق المكتشف:</span>
                  <span className="text-xs font-mono font-bold text-cyan-300" dir="ltr">
                    {currentSubnetAuto}*
                  </span>
                </div>
              </div>

              {/* Target Prefix Input & Presets */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1.5">
                  بادئة نطاق الـ IP المطلوب تثبيته:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customPrefix}
                    onChange={e => setCustomPrefix(e.target.value)}
                    placeholder="مثال: 10.87. أو 10.87.26."
                    dir="ltr"
                    className="flex-1 bg-[#0b1324] border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-cyan-300 font-mono font-bold outline-none focus:border-cyan-400"
                  />
                  <button
                    onClick={() => setCustomPrefix(currentSubnetAuto)}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-gray-300 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                    title="استخدام بادئة الـ IP الحالي"
                  >
                    اعتماد الحالي
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-gray-500">اقتراحات سريعة:</span>
                  <button
                    type="button"
                    onClick={() => setCustomPrefix('10.87.')}
                    className="px-2 py-0.5 rounded-lg bg-cyan-950/60 border border-cyan-700/50 text-cyan-300 text-[11px] font-mono hover:bg-cyan-900/50"
                  >
                    10.87.* (ألعاب آسيا سيل)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomPrefix('10.87.26.')}
                    className="px-2 py-0.5 rounded-lg bg-slate-800/80 border border-slate-700 text-gray-300 text-[11px] font-mono hover:bg-slate-700"
                  >
                    10.87.26.*
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomPrefix('100.64.')}
                    className="px-2 py-0.5 rounded-lg bg-slate-800/80 border border-slate-700 text-gray-300 text-[11px] font-mono hover:bg-slate-700"
                  >
                    100.64.*
                  </button>
                </div>
              </div>

              {/* Hunter Settings */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[11px] text-gray-400 font-bold block mb-1">
                    أقصى عدد للمحاولات:
                  </label>
                  <select
                    value={config.maxAttempts}
                    onChange={e => {
                      const val = parseInt(e.target.value, 10);
                      setConfig(prev => ({ ...prev, maxAttempts: val }));
                      ipHunterService.updateConfig({ maxAttempts: val });
                    }}
                    className="w-full bg-[#0b1324] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-gray-200 outline-none"
                  >
                    <option value={5}>5 محاولات</option>
                    <option value={10}>10 محاولات</option>
                    <option value={15}>15 محاولة (مستحسن)</option>
                    <option value={25}>25 محاولة</option>
                    <option value={0}>بدون حد (حتى الإيقاف)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-gray-400 font-bold block mb-1">
                    حارس النطاق في الخلفية:
                  </label>
                  <label className="flex items-center gap-2 bg-[#0b1324] border border-slate-700 rounded-xl px-3 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.autoGuardEnabled}
                      onChange={e => handleToggleAutoGuard(e.target.checked)}
                      className="accent-cyan-500 rounded"
                    />
                    <span className="text-xs text-gray-300 font-bold">إعادة التجديد تلقائياً إذا تغيّر</span>
                  </label>
                </div>
              </div>

              {/* Active Hunt Status Banner */}
              {state.status === 'hunting' && (
                <div className="bg-cyan-950/50 border border-cyan-500/40 rounded-xl p-3 flex items-center justify-between animate-pulse">
                  <div className="flex items-center gap-2.5">
                    <RefreshCw className="animate-spin text-cyan-400" size={18} />
                    <div>
                      <span className="text-xs font-bold text-cyan-300 block">
                        جاري البحث عن النطاق: {state.targetSubnet}*
                      </span>
                      <span className="text-[11px] text-gray-400 font-mono">
                        المحاولة الحالية: {state.currentAttempt} {config.maxAttempts > 0 ? `من ${config.maxAttempts}` : ''}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleCancelHunt}
                    className="px-3 py-1 bg-rose-900/60 hover:bg-rose-800 border border-rose-500/50 rounded-lg text-xs font-bold text-rose-200"
                  >
                    إلغاء البحث
                  </button>
                </div>
              )}

              {state.status === 'matched' && (
                <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl p-3 flex items-center gap-2.5">
                  <CheckCircle2 className="text-emerald-400" size={18} />
                  <div>
                    <span className="text-xs font-bold text-emerald-300 block">
                      تم مطابقة وتثبيت النطاق المطلوب بنجاح!
                    </span>
                    <span className="text-[11px] text-gray-300 font-mono">
                      عنوان الـ IP الحالي: {state.currentWanIp}
                    </span>
                  </div>
                </div>
              )}

              {state.status === 'failed' && (
                <div className="bg-amber-950/50 border border-amber-500/40 rounded-xl p-3 flex items-center gap-2.5">
                  <AlertTriangle className="text-amber-400" size={18} />
                  <div>
                    <span className="text-xs font-bold text-amber-300 block">
                      انتهت المحاولات دون الوصول للنطاق المطلوب
                    </span>
                    <span className="text-[11px] text-gray-400">
                      يمكنك زيادة عدد المحاولات أو إعادة المحاولة لاحقاً
                    </span>
                  </div>
                </div>
              )}

              {/* Start / Action Button */}
              {state.status !== 'hunting' && (
                <button
                  onClick={handleStartHunt}
                  className="w-full py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-950/50"
                >
                  <Target size={15} />
                  <span>بدء البحث والتثبيت على النطاق ({customPrefix}*)</span>
                </button>
              )}

              {/* Attempt History Log */}
              {state.history.length > 0 && (
                <div className="pt-2">
                  <span className="text-[11px] font-bold text-gray-400 flex items-center gap-1.5 mb-2">
                    <History size={13} /> سجل محاولات التجديد الأخيرة:
                  </span>
                  <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-2 max-h-36 overflow-y-auto space-y-1.5 text-xs font-mono">
                    {state.history.map((h, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between p-1.5 rounded-lg ${
                          h.matched
                            ? 'bg-emerald-950/40 border border-emerald-500/30 text-emerald-300'
                            : 'bg-slate-900/60 text-gray-400'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {h.matched ? (
                            <CheckCircle2 size={13} className="text-emerald-400" />
                          ) : (
                            <XCircle size={13} className="text-rose-400" />
                          )}
                          <span>محاولة #{h.attempt}:</span>
                          <span className="font-bold text-gray-200">{h.ip}</span>
                        </div>
                        <span className="text-[10px] text-gray-500">{h.timeFormatted}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: TOWER KEEPER */
            <div className="space-y-4">
              {/* Current Tower Info */}
              <div className="bg-[#0b1324] border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-200 flex items-center gap-1.5">
                    <Radio size={14} className="text-purple-400" />
                    بيانات البرج المتصل به حالياً:
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-950/60 border border-purple-700/50 text-purple-300 font-mono">
                    {signal?.band ? `Band ${signal.band}` : 'LTE'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-gray-500 block">Cell ID</span>
                    <span className="text-xs font-bold text-cyan-300">{signal?.cellId || '---'}</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-gray-500 block">PCI</span>
                    <span className="text-xs font-bold text-amber-300">{signal?.pci || '---'}</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-gray-500 block">التردد</span>
                    <span className="text-xs font-bold text-emerald-400">{signal?.dlFreqMhz || signal?.arfcn || '---'}</span>
                  </div>
                </div>
              </div>

              {/* Preferred Tower Status */}
              {config.preferredTower ? (
                <div className="bg-gradient-to-br from-[#162032] to-[#0f172a] border border-purple-500/30 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Lock size={15} className="text-purple-400" />
                      <div>
                        <span className="text-xs font-bold text-gray-200 block">البرج المعتمد المحفوظ</span>
                        <span className="text-[10px] text-gray-400">
                          تم الحفظ في: {config.preferredTower.recordedAt}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={handleClearPreferredTower}
                      className="text-xs text-rose-400 hover:text-rose-300 underline font-bold"
                    >
                      إلغاء الاعتماد
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
                    <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-gray-500 block">Cell ID</span>
                      <span className="text-cyan-300 font-bold">{config.preferredTower.cellId}</span>
                    </div>
                    <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-gray-500 block">PCI</span>
                      <span className="text-amber-300 font-bold">{config.preferredTower.pci}</span>
                    </div>
                    <div className="bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-gray-500 block">التردد</span>
                      <span className="text-emerald-400 font-bold">{config.preferredTower.band ? `B${config.preferredTower.band}` : '-'}</span>
                    </div>
                  </div>

                  {/* Devation Alert */}
                  {state.isTowerDeviated ? (
                    <div className="bg-amber-950/60 border border-amber-500/40 rounded-xl p-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={16} className="text-amber-400 shrink-0" />
                        <span className="text-xs text-amber-200 font-bold">
                          الراوتر قفز لبرج آخر حالياً!
                        </span>
                      </div>
                      <button
                        onClick={handleRevertTower}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
                      >
                        <RefreshCw size={12} />
                        <span>محاولة العودة</span>
                      </button>
                    </div>
                  ) : (
                    <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-2 flex items-center gap-2">
                      <ShieldCheck size={16} className="text-emerald-400" />
                      <span className="text-xs text-emerald-300 font-bold">
                        الاتصال مستقر على البرج المعتمد ✅
                      </span>
                    </div>
                  )}

                  {/* Guard Settings */}
                  <div className="space-y-2 pt-1 border-t border-slate-700/60">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.towerGuardEnabled}
                        onChange={e => handleToggleTowerGuard(e.target.checked)}
                        className="accent-purple-500 rounded"
                      />
                      <span className="text-xs text-gray-300 font-bold">
                        تفعيل مراقبة البرج والتنبيه الفوري عند القفز لبرج آخر
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.towerAutoRevert}
                        onChange={e => handleToggleTowerAutoRevert(e.target.checked)}
                        className="accent-purple-500 rounded"
                      />
                      <span className="text-xs text-gray-300 font-bold">
                        إعادة إنعاش الاتصال تلقائياً لمحاولة العودة للبرج المعتمد
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="bg-[#0b1324] border border-dashed border-slate-700 rounded-xl p-4 text-center space-y-3">
                  <div className="w-10 h-10 rounded-full bg-purple-600/20 text-purple-400 flex items-center justify-center mx-auto">
                    <Radio size={20} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-200">لم يتم اعتماد برج رئيسي بعد</h4>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      إذا كان هذا البرج يقدم لك أفضل سرعة وبينك ممتاز، يمكنك اعتماده كبرج رئيسي لحفظه ومراقبة ثبات الاتصال عليه.
                    </p>
                  </div>
                  <button
                    onClick={handleSavePreferredTower}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 mx-auto"
                  >
                    <Lock size={14} />
                    <span>اعتماد البرج الحالي كبرج رئيسي</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-700/60 bg-[#0b1324] flex items-center justify-between text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <Zap size={13} className="text-cyan-400" />
            <span>نظام تثبيت الاتصال الذكي لراوترات هواوي</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-gray-200 rounded-xl font-bold transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
