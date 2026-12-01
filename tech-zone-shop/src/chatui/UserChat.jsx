import React, { useEffect, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { OrderCards, ProductCards } from './ChatCards';
import { userSession } from '../data/session';

const HUB_URL = 'https://localhost:44361/chatHub'; // đổi cho đúng port backend
const GUEST_KEY = 'chat_guest_id';
const MAX_LENGTH = 1000; // khớp giới hạn ở ChatHub
const RETRY_MS = 5000; // backend chưa chạy thì 5 giây thử kết nối lại
const QUICK_QUESTIONS = ['Áo hoodie giá bao nhiêu?', 'Mình 1m70 65kg mặc size gì?', 'Phí ship bao nhiêu?', 'Đơn hàng của tôi đến đâu rồi?'];

// Danh tính chat: ưu tiên user đã đăng nhập, nếu chưa thì dùng mã khách vãng lai lưu trong localStorage
// (trước đây mọi khách đều là USER_001 nên chung một phòng và đọc được tin nhắn của nhau)
const getChatIdentity = () => {
  // Token hết hạn thì userSession trả null -> chat như khách vãng lai thay vì bị server từ chối
  const user = userSession.user();
  if (user?.id) return { userId: String(user.id), userName: user.name || 'Khách hàng' };
  let guestId = localStorage.getItem(GUEST_KEY);
  if (!guestId) {
    guestId = `guest_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(GUEST_KEY, guestId);
  }
  return { userId: guestId, userName: `Khách ${guestId.slice(-4).toUpperCase()}` };
};

// Lỗi HubException từ server có dạng "... HubException: <thông báo>" -> lấy phần thông báo
const hubError = (err) => err?.message?.split('HubException: ')[1] || 'Có lỗi xảy ra, vui lòng thử lại.';

// onViewProduct(id): mở trang chi tiết khi khách bấm "Xem" trên thẻ sản phẩm bot gửi
export default function UserChat({ userId: propUserId, userName: propUserName, onViewProduct }) {
  const identity = getChatIdentity();
  const userId = propUserId ?? identity.userId;
  const userName = propUserName ?? identity.userName;

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('connecting'); // connecting | online | offline
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const connectionRef = useRef(null);
  const bottomRef = useRef(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      // Gửi kèm JWT (nếu đã đăng nhập) để server biết chính xác khách là ai
      .withUrl(HUB_URL, { accessTokenFactory: () => userSession.token() || '' })
      .withAutomaticReconnect()
      .build();
    connectionRef.current = connection;

    let cancelled = false;
    let retryTimer;

    connection.on('ReceiveMessage', (data) => {
      setMessages((prev) => [...prev, data]);
      if (!openRef.current) setUnread((n) => n + 1);
    });

    // Vào phòng chat + nhận lại lịch sử (tải lại trang không mất tin nhắn)
    const join = () =>
      connection
        .invoke('JoinChat', userId, 'User')
        .then((history) => {
          if (!cancelled) setMessages(history ?? []);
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
          console.error('Lỗi SignalR User:', err);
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
  }, [userId]);

  useEffect(() => {
    if (open) {
      setUnread(0);
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // quickText: câu gợi ý bấm nhanh; không truyền thì gửi nội dung ô nhập
  const sendMessage = async (quickText) => {
    const text = (quickText ?? message).trim();
    const conn = connectionRef.current;
    if (!text || sending) return;
    if (!conn || conn.state !== signalR.HubConnectionState.Connected) {
      setError('Chưa kết nối tới máy chủ chat. Vui lòng thử lại sau.');
      return;
    }
    setSending(true);
    try {
      await conn.invoke('SendUserMessage', userId, userName, text);
      if (quickText === undefined) setMessage('');
      setError('');
    } catch (err) {
      setError(hubError(err));
    } finally {
      setSending(false);
    }
  };

  const canSend = status === 'online' && !sending;
  const statusColor = { online: '#22c55e', connecting: '#f59e0b', offline: '#ef4444' }[status];
  const statusText = { online: 'Đang trực tuyến', connecting: 'Đang kết nối...', offline: 'Mất kết nối, đang thử lại...' }[status];

  return (
    <div style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 9999 }}>
      {/* POPUP */}
      {open && (
        <div
          style={{
            position: 'absolute', right: 0, bottom: 72,
            width: 340, maxWidth: 'calc(100vw - 32px)', height: 460, maxHeight: 'calc(100vh - 120px)',
            background: '#fff', borderRadius: 16, overflow: 'hidden',
            boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
            display: 'flex', flexDirection: 'column',
          }}
        >
          <div style={{ background: '#0084ff', color: '#fff', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Hỗ trợ khách hàng</div>
              <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor, display: 'inline-block' }} />
                {statusText}
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Đóng" style={{ background: 'none', border: 'none', color: '#fff', fontSize: 20, cursor: 'pointer' }}>✕</button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 12, background: '#f7f8fa' }}>
            {messages.length === 0 && (
              <div style={{ textAlign: 'center', color: '#999', fontSize: 13, marginTop: 24 }}>
                Xin chào! Mình là trợ lý AI 🤖 Bạn cần hỗ trợ gì ạ?
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 12 }}>
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      onClick={() => sendMessage(q)}
                      disabled={!canSend}
                      style={{
                        padding: '6px 10px', borderRadius: 14, border: '1px solid #c7d2fe', background: '#eef2ff', color: '#3730a3', fontSize: 12,
                        cursor: canSend ? 'pointer' : 'not-allowed', opacity: canSend ? 1 : 0.6,
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((item, i) => (
              <div key={i} style={{ textAlign: item.isFromAdmin ? 'left' : 'right', margin: '8px 0' }}>
                <small style={{ color: '#888', display: 'block' }}>
                  {item.isFromBot ? `🤖 ${item.sender}` : item.sender}
                  {item.timestamp && ` · ${item.timestamp}`}
                </small>
                <div
                  style={{
                    display: 'inline-block', maxWidth: '80%', padding: '8px 12px',
                    borderRadius: 14, textAlign: 'left', wordBreak: 'break-word', whiteSpace: 'pre-line',
                    background: item.isFromBot ? '#eef2ff' : item.isFromAdmin ? '#e4e6eb' : '#0084ff',
                    color: item.isFromAdmin ? '#000' : '#fff',
                  }}
                >
                  {item.message}
                </div>
                <ProductCards products={item.products} onView={onViewProduct} />
                <OrderCards orders={item.orders} />
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div role="alert" style={{ padding: '6px 12px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, borderTop: '1px solid #fecaca' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #eee', background: '#fff' }}>
            <input
              type="text"
              value={message}
              maxLength={MAX_LENGTH}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && sendMessage()}
              placeholder="Nhập tin nhắn..."
              style={{ flex: 1, minWidth: 0, padding: '8px 12px', borderRadius: 20, border: '1px solid #ddd', outline: 'none' }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={!canSend || !message.trim()}
              style={{
                padding: '8px 16px', borderRadius: 20, border: 'none', color: '#fff',
                background: canSend && message.trim() ? '#0084ff' : '#9ca3af',
                cursor: canSend && message.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              Gửi
            </button>
          </div>
        </div>
      )}

      {/* ICON NỔI */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Mở chat hỗ trợ"
        style={{
          position: 'relative', width: 60, height: 60, borderRadius: '50%',
          border: 'none', background: '#0084ff', color: '#fff', fontSize: 28,
          cursor: 'pointer', boxShadow: '0 6px 20px rgba(0,132,255,0.45)',
        }}
      >
        {open ? '✕' : '💬'}
        {!open && unread > 0 && (
          <span style={{ position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, padding: '0 5px', borderRadius: 10, background: '#ef4444', color: '#fff', fontSize: 12, lineHeight: '20px' }}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    </div>
  );
}
