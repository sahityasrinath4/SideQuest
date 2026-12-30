import React, { useEffect, useState } from 'react';
import { registerAllQuests } from './quests';
import { LandingPage } from './views/LandingPage';
import { HostLoginPage } from './views/HostLoginPage';
import { HostConsolePage } from './views/HostConsolePage';
import { CommonDisplayPage } from './views/CommonDisplayPage';
import { PlayerPage } from './views/PlayerPage';
import { SetupGuidePage } from './views/SetupGuidePage';

// Register all modular quests into the central Game Registry at startup
registerAllQuests();

function parseHash(rawHash: string): { route: string; code?: string } {
  const cleaned = rawHash.replace(/^#\/?/, '').split('?')[0];
  const parts = cleaned.split('/').filter(Boolean);
  const head = (parts[0] ?? '').toLowerCase();
  const code = parts[1]?.toUpperCase();
  if (head === 'host' && code) return { route: 'host', code };
  if (head === 'display' && code) return { route: 'display', code };
  if (head === 'play') return { route: 'play', code };
  if (head === 'login') return { route: 'login' };
  if (head === 'setup') return { route: 'setup' };
  return { route: 'landing' };
}

export default function App() {
  const [hash, setHash] = useState<string>(() => window.location.hash || '#/');

  useEffect(() => {
    const onChange = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = (nextHash: string) => {
    const normalized = nextHash.startsWith('#') ? nextHash : `#${nextHash}`;
    window.location.hash = normalized;
    setHash(normalized);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const { route, code } = parseHash(hash);

  if (route === 'host' && code) {
    return <HostConsolePage roomCode={code} navigate={navigate} />;
  }
  if (route === 'display' && code) {
    return <CommonDisplayPage roomCode={code} />;
  }
  if (route === 'play') {
    return <PlayerPage initialRoomCode={code} navigate={navigate} />;
  }
  if (route === 'login') {
    return <HostLoginPage navigate={navigate} />;
  }
  if (route === 'setup') {
    return <SetupGuidePage navigate={navigate} />;
  }
  return <LandingPage navigate={navigate} />;
}
