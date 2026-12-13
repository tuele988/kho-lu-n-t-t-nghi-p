import { useEffect, useRef, useState } from 'react';
import * as signalR from '@microsoft/signalr';
import { adminSession } from './session';
import { API_BASE } from '../config';

const HUB_URL = `${API_BASE}/adminHub`;

// Kết nối kênh thông báo realtime của admin. onEvent(type, notification) được gọi khi
// khách đặt hàng (type 'created') hoặc khách tự hủy đơn (type 'cancelled').
// Trả về trạng thái kết nối: 'connecting' | 'connected' | 'reconnecting' | 'disconnected'
export function useAdminNotifications(onEvent) {
  const [status, setStatus] = useState('connecting');
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      // Server chỉ cho token có role admin vào kênh này
      .withUrl(HUB_URL, { accessTokenFactory: () => adminSession.token() || '' })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    connection.on('OrderCreated', (n) => handlerRef.current?.('created', n));
    connection.on('OrderCancelled', (n) => handlerRef.current?.('cancelled', n));
    connection.onreconnecting(() => setStatus('reconnecting'));
    connection.onreconnected(() => setStatus('connected'));
    connection.onclose(() => setStatus('disconnected'));

    let stopped = false;
    connection
      .start()
      .then(() => !stopped && setStatus('connected'))
      .catch(() => !stopped && setStatus('disconnected'));

    return () => {
      stopped = true;
      connection.stop();
    };
  }, []);

  return status;
}

// Tiếng "ting" ngắn bằng Web Audio (không cần file âm thanh). Trình duyệt chặn thì bỏ qua.
export function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.12;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* không phát được âm thanh thì thôi */
  }
}
