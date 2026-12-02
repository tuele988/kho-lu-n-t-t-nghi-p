import React, { useEffect, useState } from 'react';
import { BrainCircuit, Check, Loader2, UserRound, ArrowRight } from 'lucide-react';
import { useTrainingMessages, labelMessage, retrainModel } from '../../data/chatbotTraining';
import { INTENT_LABELS, intentLabel } from '../constants';
import { SearchBox, FilterChips, Pager, TableMessage, Toast, cardCls, thCls, tdCls } from '../components/ui';

const PAGE_SIZE = 20;
const pct = (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
// "10:47 02/12"
const formatDate = (iso) => {
  const d = new Date(iso);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}`;
};

// Thanh độ tin cậy: < ngưỡng thì màu vàng (bot không chắc)
function Confidence({ value, threshold }) {
  if (value == null) return null;
  const low = value < threshold;
  return (
    <div className="flex items-center gap-1.5 mt-1" title={`Độ tin cậy ${pct(value)}`}>
      <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${low ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      <span className={`text-[11px] ${low ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>{Math.round(value * 100)}%</span>
    </div>
  );
}

// Một chỉ số mô hình, kèm thay đổi so với lần train trước (sau khi bấm Huấn luyện lại)
function Metric({ label, value, before }) {
  const delta = before != null && value != null ? (value - before) * 100 : null;
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold text-slate-900">{pct(value)}</div>
      {delta != null && Math.abs(delta) >= 0.05 && (
        <div className={`text-xs font-semibold ${delta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
          {delta > 0 ? '+' : ''}{delta.toFixed(1)} điểm
        </div>
      )}
    </div>
  );
}

function ModelCard({ model, before, pendingLabels, training, onTrain }) {
  return (
    <section className={`${cardCls} p-4`}>
      <div className="flex flex-wrap items-start gap-3 mb-4">
        <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><BrainCircuit className="w-5 h-5" /></span>
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">Mô hình phân loại ý định (ML.NET · SDCA)</h2>
          <p className="text-xs text-slate-500">
            {model
              ? `Train lúc ${formatDate(model.trainedAt)} · ${model.samples.toLocaleString('vi-VN')} câu, trong đó ${model.feedbackSamples ?? 0} câu chat thật do admin gán nhãn`
              : 'Chưa có báo cáo train'}
          </p>
        </div>
        <button
          onClick={onTrain}
          disabled={training}
          className="ml-auto h-9 inline-flex items-center gap-1.5 px-3.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-60"
        >
          {training ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
          {training ? 'Đang huấn luyện...' : 'Huấn luyện lại'}
        </button>
      </div>
      {model && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Metric label="Độ chính xác (5-fold CV)" value={model.crossValidation?.accuracy} before={before?.crossValidation?.accuracy} />
          <Metric label="Macro-F1 (5-fold CV)" value={model.crossValidation?.macroF1} before={before?.crossValidation?.macroF1} />
          <Metric label="Độ chính xác tập kiểm tra độc lập" value={model.independentTest?.accuracy} before={before?.independentTest?.accuracy} />
          <div>
            <div className="text-xs text-slate-500">Nhãn mới chưa train</div>
            <div className={`text-xl font-semibold ${pendingLabels > 0 ? 'text-amber-600' : 'text-slate-900'}`}>{pendingLabels}</div>
            <div className="text-xs text-slate-400">{pendingLabels > 0 ? 'Bấm "Huấn luyện lại" để mô hình học' : 'Mô hình đã học hết nhãn'}</div>
          </div>
        </div>
      )}
    </section>
  );
}

export default function TrainingPage({ onLogout }) {
  const [status, setStatus] = useState('review');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState(null);
  const [training, setTraining] = useState(false);
  const [before, setBefore] = useState(null); // báo cáo trước lần train gần nhất (để hiện mức tăng / giảm)
  const [toast, setToast] = useState(null);

  const { data, loading, error, reload, setData } = useTrainingMessages({ status, search, page, pageSize: PAGE_SIZE }, onLogout);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const model = data?.model;
  const pendingLabels = data ? Math.max(0, data.counts.labeled - (model?.feedbackSamples ?? 0)) : 0;

  const applyLabel = async (item, intent) => {
    setSavingId(item.id);
    try {
      await labelMessage(item.id, intent);
      // Cập nhật ngay trên bảng; ở tab "Cần xem" câu đã gán nhãn sẽ biến mất ở lần tải lại
      setData((d) => ({
        ...d,
        items: d.items.map((x) => (x.id === item.id ? { ...x, labeledIntent: intent, labeledAt: intent ? new Date().toISOString() : null } : x)),
        counts: {
          ...d.counts,
          labeled: d.counts.labeled + (intent && !item.labeledIntent ? 1 : !intent && item.labeledIntent ? -1 : 0),
          review: d.counts.review + (intent && !item.labeledIntent && status === 'review' ? -1 : 0),
        },
      }));
    } catch (err) {
      setToast({ type: 'error', text: err.message });
    } finally {
      setSavingId(null);
    }
  };

  const handleTrain = async () => {
    setTraining(true);
    try {
      const result = await retrainModel();
      setBefore(result.before);
      const acc = result.after?.crossValidation?.accuracy;
      setToast({ type: 'success', text: `Đã huấn luyện lại với ${result.feedbackSamples} câu chat thật · độ chính xác ${pct(acc)}` });
      reload();
    } catch (err) {
      setToast({ type: 'error', text: 'Huấn luyện thất bại: ' + err.message });
    } finally {
      setTraining(false);
    }
  };

  const intents = data?.intents ?? Object.keys(INTENT_LABELS);
  const threshold = data?.reviewThreshold ?? 0.7;

  return (
    <>
      <ModelCard model={model} before={before} pendingLabels={pendingLabels} training={training} onTrain={handleTrain} />

      <div className={cardCls}>
        <div className="p-3 md:px-4 border-b border-slate-100 space-y-3">
          <p className="text-sm text-slate-600">
            Câu khách hỏi mà bot <b>không chắc chắn</b> (độ tin cậy &lt; {Math.round(threshold * 100)}%) hoặc đã <b>chuyển cho nhân viên</b>.
            Chọn ý định đúng cho từng câu, rồi bấm <b>Huấn luyện lại</b>: mô hình sẽ học thêm từ chính câu hỏi của khách.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={searchInput} onChange={setSearchInput} placeholder="Tìm trong câu hỏi..." className="flex-1 min-w-[200px] md:max-w-md" />
          </div>
          <FilterChips
            items={[
              { id: 'review', label: 'Cần xem', count: data?.counts.review },
              { id: 'labeled', label: 'Đã gán nhãn', count: data?.counts.labeled },
              { id: 'all', label: 'Tất cả câu hỏi', count: data?.counts.all },
            ]}
            value={status}
            onChange={(s) => { setStatus(s); setPage(1); }}
          />
        </div>

        <div className={`overflow-x-auto ${loading && data ? 'opacity-60' : ''}`}>
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className={thCls}>Câu khách hỏi</th>
                <th className={thCls}>Bot đoán</th>
                <th className={`${thCls} w-[230px]`}>Ý định đúng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data && loading ? (
                <TableMessage colSpan={3}>Đang tải...</TableMessage>
              ) : error ? (
                <TableMessage colSpan={3} tone="error">{error}</TableMessage>
              ) : data.items.length === 0 ? (
                <TableMessage colSpan={3}>
                  {status === 'review' ? 'Không còn câu nào cần xem. Bot đang trả lời tự tin mọi câu hỏi gần đây.' : 'Chưa có câu hỏi nào.'}
                </TableMessage>
              ) : (
                data.items.map((item) => {
                  const correct = item.labeledIntent && item.labeledIntent === item.predictedIntent;
                  return (
                    <tr key={item.id} className="align-top hover:bg-slate-50/70">
                      <td className={tdCls}>
                        <div className="text-slate-900 break-words max-w-[420px]">{item.text}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{formatDate(item.sentAt)}</div>
                      </td>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        <div className="font-medium text-slate-800">{intentLabel(item.predictedIntent)}</div>
                        <Confidence value={item.confidence} threshold={threshold} />
                        <div className="flex flex-wrap gap-1 mt-1">
                          {item.handOff && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10px] font-semibold border border-rose-200">
                              <UserRound className="w-3 h-3" /> Chuyển nhân viên
                            </span>
                          )}
                          {item.predictedNow && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]" title="Lúc khách hỏi, admin đang chat trực tiếp nên bot không trả lời; đây là dự đoán của mô hình hiện tại">Đoán lại</span>}
                        </div>
                      </td>
                      <td className={tdCls}>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={item.labeledIntent ?? ''}
                            disabled={savingId === item.id}
                            onChange={(e) => applyLabel(item, e.target.value || null)}
                            aria-label="Ý định đúng"
                            className={`h-8 w-full min-w-[150px] px-2 text-sm rounded-lg border outline-none ${
                              item.labeledIntent ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            <option value="">— Chưa gán —</option>
                            {intents.map((id) => <option key={id} value={id}>{intentLabel(id)}</option>)}
                          </select>
                          {!item.labeledIntent && (
                            <button
                              onClick={() => applyLabel(item, item.predictedIntent)}
                              disabled={savingId === item.id}
                              title="Bot đoán đúng – gán luôn nhãn này"
                              aria-label="Bot đoán đúng"
                              className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 text-slate-500 hover:text-emerald-600 hover:border-emerald-300 flex items-center justify-center"
                            >
                              {savingId === item.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                        {item.labeledIntent && (
                          <div className="text-[11px] mt-1 text-slate-500 flex items-center gap-1">
                            {correct ? 'Bot đã đoán đúng' : <>Sửa: {intentLabel(item.predictedIntent)} <ArrowRight className="w-3 h-3" /> {intentLabel(item.labeledIntent)}</>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {data && data.total > 0 && (
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} unit="câu" onChange={setPage} />
        )}
      </div>

      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}
