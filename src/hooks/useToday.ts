import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayISO } from '@/lib/dates';

/** Current local date, updated at midnight and when the app returns to the foreground. */
export function useToday() {
  const [today, setToday] = useState(todayISO());
  useEffect(() => {
    const check = () => setToday((t) => (t === todayISO() ? t : todayISO()));
    const now = new Date();
    const msToMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 500;
    const timer = setTimeout(check, msToMidnight);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [today]);
  return today;
}
