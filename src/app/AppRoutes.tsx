import { Navigate, Route, Routes } from 'react-router';
import { HomeScreen } from '@/screens/Home/HomeScreen';
import { LibraryScreen } from '@/screens/Library/LibraryScreen';
import { ProfileScreen } from '@/screens/Profile/ProfileScreen';
import { SettingsScreen } from '@/screens/Settings/SettingsScreen';
import { StoreGameScreen } from '@/screens/Store/StoreGameScreen';
import { StoreScreen } from '@/screens/Store/StoreScreen';
import { AppShell } from './AppShell';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomeScreen />} />
        <Route path="store" element={<StoreScreen />} />
        <Route path="store/game/:gameId" element={<StoreGameScreen />} />
        <Route path="library" element={<LibraryScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="profile" element={<ProfileScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
