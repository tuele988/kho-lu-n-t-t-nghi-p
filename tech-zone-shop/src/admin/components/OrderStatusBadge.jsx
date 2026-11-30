import React from 'react';
import { ORDER_STATUS } from '../constants';

export default function OrderStatusBadge({ statusId }) {
  const config = ORDER_STATUS.find((s) => s.id === statusId);
  if (!config) {
    return <span className="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">{statusId}</span>;
  }
  const Icon = config.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full border ${config.bgClass}`}>
      <Icon className="w-3 h-3" /> {config.name}
    </span>
  );
}
