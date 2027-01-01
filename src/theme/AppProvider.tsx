/**
 * App-wide context: settings (persisted in SQLite), resolved theme colors and
 * Pro entitlement. Settings load once at boot and are written through.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, Settings } from '@/db/settings';
import { subscribe } from '@/db/bus';
import { getPalette, resolvePaletteId, ThemeColors } from './palettes';

interface AppContextValue {
  settings: Settings;
  ready: boolean;
  update: (patch: Partial<Settings>) => Promise<void>;
  colors: ThemeColors;
  dark: boolean;
  isPro: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const scheme = useColorScheme();

  const reload = useCallback(async () => {
    const s = await loadSettings();
    setSettings(s);
    setReady(true);
  }, []);

  useEffect(() => {
    reload();
    return subscribe((topics) => {
      if (topics.has('settings') || topics.has('all')) reload();
    });
  }, [reload]);

  const update = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    await saveSettings(patch);
  }, []);

  const value = useMemo<AppContextValue>(() => {
    const dark = settings.themeMode === 'system' ? scheme === 'dark' : settings.themeMode === 'dark';
    // Pro palettes fall back to the default palette if the entitlement is missing.
    const palette = getPalette(resolvePaletteId(settings.palette, settings.isPro));
    return { settings, ready, update, colors: dark ? palette.dark : palette.light, dark, isPro: settings.isPro };
  }, [settings, ready, update, scheme]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside AppProvider');
  return ctx;
}

export function useColors() {
  return useApp().colors;
}
