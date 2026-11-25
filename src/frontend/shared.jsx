/** UI pieces shared by the issue panel, the Ops Room page and the admin page. */
import React from 'react';
import { Lozenge } from '@forge/react';

/** "in 5 h", "in 2 d" or "overdue" for an ISO deadline (null when there is none). */
export function timeUntil(isoDeadline) {
  if (!isoDeadline) return null;
  const hours = (Date.parse(isoDeadline) - Date.now()) / 3600000;
  if (hours <= 0) return 'overdue';
  return hours < 48 ? `in ${Math.ceil(hours)} h` : `in ${Math.round(hours / 24)} d`;
}

/** "3 h ago" / "2 d ago". */
export function timeAgo(isoTime) {
  const hours = (Date.now() - Date.parse(isoTime)) / 3600000;
  if (hours < 1) return 'just now';
  return hours < 48 ? `${Math.floor(hours)} h ago` : `${Math.floor(hours / 24)} d ago`;
}

/** The algedonic meter (-100 all pain ... +100 all pleasure) as a coloured lozenge. */
export function MeterLozenge({ value, label = 'Algedonic meter' }) {
  if (value == null) return <Lozenge>No signals yet</Lozenge>;
  const appearance = value < -30 ? 'removed' : value > 30 ? 'success' : 'moved';
  return <Lozenge appearance={appearance} isBold>{`${label} ${value > 0 ? '+' : ''}${value}`}</Lozenge>;
}

/** Kind + intensity lozenge: red for pain, green for pleasure. */
export function KindLozenge({ signal }) {
  return <Lozenge appearance={signal.kind === 'pain' ? 'removed' : 'success'} isBold>{`${signal.kind} ${signal.intensity}/5`}</Lozenge>;
}

/** Status lozenge. */
export function StatusLozenge({ status }) {
  const appearance = status === 'resolved' ? 'success' : status === 'acknowledged' ? 'inprogress' : 'default';
  return <Lozenge appearance={appearance}>{status}</Lozenge>;
}
