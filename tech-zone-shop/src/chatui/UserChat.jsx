import React, { useEffect, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';

const HUB_URL = 'https://localhost:44361/chatHub'; // đổi cho đúng port backend

export default function UserChat({ userId = 'USER_001', userName = 'Khách hàng A' }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('connecting'); // connecting | online | offline
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [unread, setUnread] = useState(0);

  const connectionRef = useRef(null);
  const bottomRef = useRef(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(HUB_URL)
      .withAutomaticReconnect()
      .build();
    connectionRef.current = connection;

    connection.on('ReceiveMessage', (data) => {
      setMessages((prev) => [...prev, data]);
      if (!openRef.current) setUnread((n) => n + 1);
    });

    connection.onreconnecting(() => setStatus('connecting'));
    connection.onreconnected(() => {
      setStatus('online');
      connection.invoke('JoinChat', userId, 'User').catch(console.error);
    });
    connection.onclose(() => setStatus('offline'));

    let cancelled = false;
    connection
      .start()
      .then(() => {
        if (cancelled) return;
        setStatus('online');
        return connection.invoke('JoinChat', userId, 'User');
      })
      .catch((err) => {
        console.error('Lỗi SignalR User:', err);
        if (!cancelled) setStatus('offline');
      });

    return () => {
      cancelled = true;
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

  const sendMessage = async () => {
    const text = message.trim();
    const conn = connectionRef.current;
    if (!text) return;
    if (!conn || conn.state !== signalR.HubConnectionState.Connected) {
      alert('Chưa kết nối tới máy chủ chat. Vui lòng thử lại sau.');
      return;
    }
    try {
      await conn.invoke('SendUserMessage', userId, userName, text);
      setMessage('');
    } catch (err) {
      console.error('Lỗi gửi tin nhắn:', err);
    }
  };

  const statusColor = { online: '#22c55e', connecting: '#f59e0b', offline: '#ef4444' }[status];
  const statusText = { online: 'Đang trực tuyến', connecting: 'Đang kết nối...', offline: 'Mất kết nối' }[status];

  return (
    <div style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 9999 }}>
      {/* POPUP */}
      {open && (
        <div
          style={{
            position: 'absolute', right: 0, bottom: 72,
            width: 340, maxWidth: 'calc(100vw - 32px)', height: 460,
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
            <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 20, cursor: 'pointer' }}>✕</button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 12, background: '#f7f8fa' }}>
            {messages.length === 0 && (
              <div style={{ textAlign: 'center', color: '#999', fontSize: 13, marginTop: 24 }}>
                Xin chào! Bạn cần hỗ trợ gì ạ?
              </div>
            )}
            {messages.map((item, i) => (
              <div key={i} style={{ textAlign: item.isFromAdmin ? 'left' : 'right', margin: '8px 0' }}>
                <small style={{ color: '#888', display: 'block' }}>{item.sender}</small>
                <div
                  style={{
                    display: 'inline-block', maxWidth: '80%', padding: '8px 12px',
                    borderRadius: 14, textAlign: 'left', wordBreak: 'break-word',
                    background: item.isFromAdmin ? '#e4e6eb' : '#0084ff',
                    color: item.isFromAdmin ? '#000' : '#fff',
                  }}
                >
                  {item.message}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <div style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #eee', background: '#fff' }}>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="Nhập tin nhắn..."
              style={{ flex: 1, padding: '8px 12px', borderRadius: 20, border: '1px solid #ddd', outline: 'none' }}
            />
            <button
              onClick={sendMessage}
              disabled={status !== 'online'}
              style={{
                padding: '8px 16px', borderRadius: 20, border: 'none', color: '#fff',
                background: status === 'online' ? '#0084ff' : '#9ca3af',
                cursor: status === 'online' ? 'pointer' : 'not-allowed',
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
            {unread}
          </span>
        )}
      </button>
    </div>
  );
}