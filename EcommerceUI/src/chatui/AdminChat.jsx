import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { OrderCards, ProductCards } from './ChatCards';
import { adminSession } from '../data/session';
import { API_BASE } from '../config';
import { MessageCircle, X } from 'lucide-react';

const HUB_URL = `${API_BASE}/chatHub`;
const ADMIN_COLOR = '#2E6F86'; // tin admin: xanh petrol của shop
const BOT_COLOR = '#0F2233'; // tin bot: navy của shop
const NARROW = 640; // dưới mức này thì hiện từng màn hình (danh sách / chat)

const MAX_LENGTH = 1000; // khớp giới hạn ở ChatHub
const RETRY_MS = 5000; // backend chưa chạy thì 5 giây thử kết nối lại

const STATUS = {
  online: { color: '#22c55e', text: 'Đang trực tuyến' },
  connecting: { color: '#f59e0b', text: 'Đang kết nối...' },
  offline: { color: '#ef4444', text: 'Mất kết nối, đang thử lại...' },
};

const initials = (name = '?') =>
  name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

const badgeText = (n) => (n > 99 ? '99+' : n);

// Lỗi HubException từ server có dạng "... HubException: <thông báo>" -> lấy phần thông báo
const hubError = (err) => err?.message?.split('HubException: ')[1] || 'Có lỗi xảy ra, vui lòng thử lại.';

// Thêm 1 tin nhắn vào cuộc trò chuyện. Tin của khách tính là chưa đọc (trừ khi admin đang xem),
// admin (người thật) trả lời thì coi như đã đọc hết; tin của bot không đổi số chưa đọc.
const addMessage = (conv, m, viewing) => ({
  name: !m.isFromAdmin && m.sender ? m.sender : conv.name,
  messages: [...conv.messages, m],
  unread: viewing || (m.isFromAdmin && !m.isFromBot) ? 0 : m.isFromAdmin ? conv.unread : conv.unread + 1,
  lastAt: Date.parse(m.sentAt) || Date.now(),
});

const emptyConv = (uid) => ({ name: uid, messages: [], unread: 0, lastAt: 0 });

// Lịch sử server trả về (mọi khách, sắp theo thời gian) -> danh sách cuộc trò chuyện
const buildConversations = (history) =>
  history.reduce((acc, m) => {
    acc[m.userId] = addMessage(acc[m.userId] || emptyConv(m.userId), m, false);
    return acc;
  }, {});

export default function AdminChat() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('connecting');
  // { [userId]: { name, messages: [], unread, lastAt } }
  const [conversations, setConversations] = useState({});
  const [activeUserId, setActiveUserId] = useState(null);
  const [adminMessage, setAdminMessage] = useState('');
  const [narrow, setNarrow] = useState(window.innerWidth < NARROW);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const connectionRef = useRef(null);
  const bottomRef = useRef(null);
  const openRef = useRef(open);
  const activeRef = useRef(activeUserId);
  const narrowRef = useRef(narrow);
  openRef.current = open;
  activeRef.current = activeUserId;
  narrowRef.current = narrow;

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < NARROW);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      // Gửi kèm JWT của admin: server kiểm tra role admin trước khi cho vào kênh hỗ trợ
      .withUrl(HUB_URL, { accessTokenFactory: () => adminSession.token() || '' })
      .withAutomaticReconnect()
      .build();
    connectionRef.current = connection;

    let cancelled = false;
    let retryTimer;

    connection.on('ReceiveMessage', (data) => {
      const uid = data.userId;
      if (!uid) return;
      // Đang xem đúng cuộc trò chuyện này (popup mở) thì không tính chưa đọc
      const viewing = openRef.current && activeRef.current === uid;
      setConversations((prev) => ({ ...prev, [uid]: addMessage(prev[uid] || emptyConv(uid), data, viewing) }));
    });

    // Vào kênh admin + nhận lại lịch sử mọi cuộc trò chuyện (tải lại trang không mất)
    const join = () =>
      connection
        .invoke('JoinChat', 'ADMIN_ID', 'Admin')
        .then((history) => {
          if (!cancelled) setConversations(buildConversations(history ?? []));
        })
        .catch((err) => !cancelled && setError(hubError(err)));

    const scheduleRetry = () => {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(start, RETRY_MS);
    };

    const start = () => {
      if (cancelled || connection.state !== signalR.HubConnectionState.Disconnected) return;
      connection
        .start()
        .then(() => {
          if (cancelled) return;
          setStatus('online');
          setError('');
          return join();
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('Lỗi SignalR Admin:', err);
          setStatus('offline');
          scheduleRetry();
        });
    };

    connection.onreconnecting(() => setStatus('connecting'));
    connection.onreconnected(() => {
      setStatus('online');
      join();
    });
    // Tự kết nối lại thất bại hẳn -> tiếp tục thử định kỳ
    connection.onclose(() => {
      if (cancelled) return;
      setStatus('offline');
      scheduleRetry();
    });

    start();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      connection.off('ReceiveMessage');
      connection.stop();
    };
  }, []);

  const activeConv = activeUserId ? conversations[activeUserId] : null;

  // Đang mở popup mà có tin mới ở cuộc trò chuyện đang xem -> xóa chưa đọc + cuộn xuống
  useEffect(() => {
    if (!open || !activeUserId) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setConversations((prev) =>
      prev[activeUserId]?.unread
        ? { ...prev, [activeUserId]: { ...prev[activeUserId], unread: 0 } }
        : prev
    );
  }, [activeConv?.messages.length, activeUserId, open]);

  const openConversation = (uid) => {
    setActiveUserId(uid);
    setConversations((prev) => ({ ...prev, [uid]: { ...prev[uid], unread: 0 } }));
  };

  const sendAdminResponse = async () => {
    const text = adminMessage.trim();
    const conn = connectionRef.current;
    if (!text || !activeUserId || sending) return;
    if (!conn || conn.state !== signalR.HubConnectionState.Connected) {
      setError('Chưa kết nối tới máy chủ chat. Vui lòng thử lại sau.');
      return;
    }
    setSending(true);
    try {
      await conn.invoke('SendAdminMessage', activeUserId, 'Admin CSKH', text);
      setAdminMessage('');
      setError('');
    } catch (err) {
      setError(hubError(err));
    } finally {
      setSending(false);
    }
  };

  const canSend = status === 'online' && !sending && !!adminMessage.trim();

  const sortedUsers = useMemo(
    () => Object.entries(conversations).sort((a, b) => b[1].lastAt - a[1].lastAt),
    [conversations]
  );
  const totalUnread = sortedUsers.reduce((s, [, c]) => s + c.unread, 0);
  const st = STATUS[status];

  const showList = !narrow || !activeConv;
  const showChat = !narrow || !!activeConv;

  return (
    <div style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 9999, fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}>
      {/* POPUP */}
      {open && (
        <div
          style={{
            position: 'absolute', right: 0, bottom: 72,
            width: narrow ? 'calc(100vw - 32px)' : 700,
            height: 'min(520px, calc(100vh - 120px))',
            background: '#fff', borderRadius: 16, overflow: 'hidden',
            boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
            display: 'flex', flexDirection: 'column',
          }}
        >
          {/* Tiêu đề */}
          <div style={{ background: ADMIN_COLOR, color: '#fff', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {narrow && activeConv && (
                <button
                  onClick={() => setActiveUserId(null)}
                  aria-label="Quay lại danh sách"
                  style={{ background: 'none', border: 'none', color: '#fff', fontSize: 20, cursor: 'pointer', padding: 0 }}
                >
                  ←
                </button>
              )}
              <div>
                <div style={{ fontWeight: 600 }}>
                  {narrow && activeConv ? activeConv.name : 'Hỗ trợ khách hàng'}
                  {totalUnread > 0 && (
                    <span style={{ marginLeft: 8, background: '#ef4444', borderRadius: 10, padding: '1px 8px', fontSize: 12 }}>
                      {totalUnread} mới
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: st.color, display: 'inline-block' }} />
                  {st.text}
                </div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Đóng" style={{ background: 'none', border: 'none', color: '#fff', fontSize: 20, cursor: 'pointer' }}>✕</button>
          </div>

          {error && (
            <div role="alert" style={{ padding: '6px 16px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, borderBottom: '1px solid #fecaca' }}>
              {error}
            </div>
          )}

          <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
            {/* Danh sách khách */}
            {showList && (
              <div style={{ width: narrow ? '100%' : 250, borderRight: narrow ? 'none' : '1px solid #eceff3', overflowY: 'auto', background: '#fafbfc' }}>
                {sortedUsers.length === 0 && (
                  <div style={{ padding: 20, color: '#9ca3af', fontSize: 13, lineHeight: 1.5 }}>
                    Chưa có cuộc trò chuyện nào. Khi khách gửi tin nhắn, họ sẽ xuất hiện ở đây.
                  </div>
                )}
                {sortedUsers.map(([uid, conv]) => {
                  const last = conv.messages[conv.messages.length - 1];
                  const active = activeUserId === uid;
                  return (
                    <div
                      key={uid}
                      onClick={() => openConversation(uid)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
                        cursor: 'pointer', borderBottom: '1px solid #f0f2f5',
                        background: active ? '#EEF5F7' : 'transparent',
                        borderLeft: `3px solid ${active ? ADMIN_COLOR : 'transparent'}`,
                      }}
                    >
                      <div style={{ width: 38, height: 38, borderRadius: '50%', background: ADMIN_COLOR, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 13, flexShrink: 0 }}>
                        {initials(conv.name)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: conv.unread ? 700 : 500, fontSize: 14, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {conv.name}
                        </div>
                        <div style={{ fontSize: 12, color: conv.unread ? '#111827' : '#6b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {last?.isFromBot ? 'Bot: ' : last?.isFromAdmin ? 'Bạn: ' : ''}{last?.message}
                        </div>
                      </div>
                      {last?.handOff && (
                        <span style={{ background: '#fef3c7', color: '#92400e', borderRadius: 8, padding: '2px 6px', fontSize: 11, whiteSpace: 'nowrap' }}>
                          Cần NV
                        </span>
                      )}
                      {conv.unread > 0 && (
                        <span style={{ background: '#ef4444', color: '#fff', borderRadius: 10, minWidth: 20, height: 20, padding: '0 6px', fontSize: 12, lineHeight: '20px', textAlign: 'center' }}>
                          {badgeText(conv.unread)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Khung chat */}
            {showChat && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                {!activeConv ? (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af', fontSize: 14, padding: 16, textAlign: 'center' }}>
                    Chọn một khách hàng để bắt đầu trả lời
                  </div>
                ) : (
                  <>
                    {!narrow && (
                      <div style={{ padding: '10px 16px', borderBottom: '1px solid #eceff3' }}>
                        <div style={{ fontWeight: 600, fontSize: 15 }}>{activeConv.name}</div>
                        <div style={{ fontSize: 12, color: '#9ca3af' }}>Mã khách: {activeUserId}</div>
                      </div>
                    )}

                    <div style={{ flex: 1, overflowY: 'auto', padding: 12, background: '#f7f8fa' }}>
                      {activeConv.messages.map((item, i) => (
                        <div key={i} style={{ textAlign: item.isFromAdmin ? 'right' : 'left', margin: '8px 0' }}>
                          <small style={{ color: '#888', display: 'block', marginBottom: 2 }}>
                            {item.isFromBot ? `🤖 ${item.sender}` : item.sender}
                            {item.timestamp && ` · ${item.timestamp}`}
                          </small>
                          <div
                            style={{
                              display: 'inline-block', maxWidth: '75%', padding: '8px 12px',
                              borderRadius: 14, textAlign: 'left', wordBreak: 'break-word', whiteSpace: 'pre-line',
                              background: item.isFromBot ? BOT_COLOR : item.isFromAdmin ? ADMIN_COLOR : '#e4e6eb',
                              color: item.isFromAdmin ? '#fff' : '#000',
                            }}
                          >
                            {item.message}
                          </div>
                          <ProductCards products={item.products} align="right" />
                          <OrderCards orders={item.orders} align="right" />
                          {/* Admin thấy bot đã hiểu câu hỏi là ý định gì, chắc chắn bao nhiêu % */}
                          {item.isFromBot && (
                            <small style={{ display: 'block', marginTop: 2, fontSize: 11, color: item.handOff ? '#b45309' : '#9ca3af' }}>
                              Ý định: {item.intent} · {Math.round((item.confidence ?? 0) * 100)}%
                              {item.handOff ? ' · đã chuyển cho nhân viên' : ''}
                            </small>
                          )}
                        </div>
                      ))}
                      <div ref={bottomRef} />
                    </div>

                    <div style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #eceff3', background: '#fff' }}>
                      <input
                        type="text"
                        value={adminMessage}
                        maxLength={MAX_LENGTH}
                        onChange={(e) => setAdminMessage(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && sendAdminResponse()}
                        placeholder="Trả lời khách hàng..."
                        style={{ flex: 1, minWidth: 0, padding: '8px 12px', borderRadius: 20, border: '1px solid #ddd', outline: 'none' }}
                      />
                      <button
                        onClick={sendAdminResponse}
                        disabled={!canSend}
                        style={{
                          padding: '8px 16px', borderRadius: 20, border: 'none', color: '#fff',
                          background: canSend ? ADMIN_COLOR : '#9ca3af',
                          cursor: canSend ? 'pointer' : 'not-allowed',
                        }}
                      >
                        Gửi
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ICON NỔI + SỐ TIN NHẮN CHƯA ĐỌC */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Mở chat quản trị"
        style={{
          position: 'relative', width: 60, height: 60, borderRadius: '50%',
          border: 'none', background: ADMIN_COLOR, color: '#fff', fontSize: 28,
          cursor: 'pointer', boxShadow: '0 4px 14px rgba(15,34,51,0.25)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {open ? <X size={24} /> : <MessageCircle size={26} strokeWidth={1.75} />}
        {!open && totalUnread > 0 && (
          <span
            style={{
              position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, padding: '0 6px',
              borderRadius: 11, background: '#ef4444', color: '#fff', fontSize: 12,
              lineHeight: '22px', fontWeight: 600, border: '2px solid #fff', boxSizing: 'border-box',
            }}
          >
            {badgeText(totalUnread)}
          </span>
        )}
      </button>
    </div>
  );
}