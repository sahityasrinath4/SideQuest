import React from 'react';
import { ArrowLeft, ShieldCheck, Database, Globe, KeyRound } from 'lucide-react';
import { SidequestLogo } from '../components/SidequestLogo';

interface SetupGuidePageProps {
  navigate: (hash: string) => void;
}

const STEPS = [
  {
    n: '01',
    title: 'Create a free Supabase project',
    body: 'Sign in at supabase.com in your browser and create a brand-new project named "sidequest" (separate from any UNHINGED database). Copy your Project URL and Publishable / Anon key.',
  },
  {
    n: '02',
    title: 'Run the consolidated SQL setup',
    body: 'Open Supabase Dashboard → SQL Editor → New query. Paste the contents of supabase/setup.sql and click Run. This creates all tables, RLS policies, secure RPC functions, Realtime publication, and default quest content.',
  },
  {
    n: '03',
    title: 'Enable anonymous sign-ins',
    body: 'Go to Authentication → Providers → Anonymous Sign-Ins and toggle it ON. Players join instantly with a room code and display name without email or password.',
  },
  {
    n: '04',
    title: 'Create your administrator account',
    body: 'Go to Authentication → Users → Add user → Create new user with your host email and a strong password. Copy the generated User UID.',
  },
  {
    n: '05',
    title: 'Authorize your UID in app_admins',
    body: 'In SQL Editor, run: INSERT INTO public.app_admins (user_id, email) VALUES (\'YOUR_UID\', \'you@example.com\'); — database RLS and RPC functions verify this allowlist before allowing room creation.',
  },
  {
    n: '06',
    title: 'Connect & push to GitHub',
    body: 'Connect Google AI Studio to GitHub (or upload via browser) and push the SIDEQUEST repository to a new GitHub repo. Never commit real .env keys.',
  },
  {
    n: '07',
    title: 'Set Repository Variables in GitHub Actions',
    body: 'In GitHub → Settings → Secrets and variables → Actions → Variables tab, add VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, and VITE_BASE_PATH (e.g. /SIDEQUEST/ matching exact repo name and case).',
  },
  {
    n: '08',
    title: 'Enable GitHub Pages with GitHub Actions',
    body: 'Go to Settings → Pages → Source → choose "GitHub Actions". The included .github/workflows/deploy.yml builds Vite and deploys dist/ with hash routing and .nojekyll.',
  },
  {
    n: '09',
    title: 'Verify live hosting & admin login',
    body: 'Open the live GitHub Pages URL, click Host Login, sign in with your admin email/password, create a room, and scan the QR code from two phones.',
  },
  {
    n: '10',
    title: 'Add future quest modules anytime',
    body: 'Check ADDING_NEW_GAMES.md to drop a new quest folder into src/quests/ and register it in src/quests/index.ts. It automatically appears in the Quest Library without breaking existing rooms or templates.',
  },
];

export const SetupGuidePage: React.FC<SetupGuidePageProps> = ({ navigate }) => {
  return (
    <div className="min-h-screen bg-white text-[#282339]">
      <header className="max-w-5xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4 border-b-2 border-[#282339]">
        <button type="button" onClick={() => navigate('#/')} className="cursor-pointer">
          <SidequestLogo size="sm" />
        </button>
        <button type="button" onClick={() => navigate('#/')} className="sq-btn bg-white px-3.5 py-2 text-xs">
          <ArrowLeft className="w-4 h-4" /> Back Home
        </button>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-12 space-y-10">
        <div className="space-y-3">
          <p className="text-sm font-bold text-[#7655B5]">Browser-Only Free Deployment</p>
          <h1 className="text-4xl sm:text-5xl font-display font-extrabold">
            Administrator Setup Guide
          </h1>
          <p className="text-base text-[#282339]/75 max-w-2xl">
            Deploy SIDEQUEST on GitHub Pages + Supabase Free tier with zero local terminal tools, no Node.js production server, and no paid APIs.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sq-card-sm p-4 bg-[#DCEAF9] space-y-1">
            <Globe className="w-5 h-5" />
            <h3 className="font-display font-bold">GitHub Pages</h3>
            <p className="text-xs text-[#282339]/75">Free static hosting via GitHub Actions with hash routing.</p>
          </div>
          <div className="sq-card-sm p-4 bg-[#D9ED9D] space-y-1">
            <Database className="w-5 h-5" />
            <h3 className="font-display font-bold">Supabase Free Tier</h3>
            <p className="text-xs text-[#282339]/75">PostgreSQL, RLS, Auth, Realtime, and private drawing storage.</p>
          </div>
          <div className="sq-card-sm p-4 bg-[#F8DCD6] space-y-1">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="font-display font-bold">No Exposed Secrets</h3>
            <p className="text-xs text-[#282339]/75">Never expose service_role keys in frontend code or GitHub repos.</p>
          </div>
        </div>

        <div className="space-y-4">
          {STEPS.map((st) => (
            <div key={st.n} className="sq-card-sm p-5 flex gap-4 items-start">
              <div className="font-mono font-extrabold text-xl w-11 h-11 rounded-xl border-2 border-[#282339] bg-[#E6DBFA] flex items-center justify-center shrink-0">
                {st.n}
              </div>
              <div className="space-y-1">
                <h2 className="font-display font-extrabold text-lg">{st.title}</h2>
                <p className="text-sm text-[#282339]/80 leading-relaxed">{st.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="sq-card p-6 bg-[#FAF0B8] space-y-2">
          <h3 className="font-display font-extrabold text-xl flex items-center gap-2">
            <KeyRound className="w-5 h-5" /> Security Note for Public GitHub Repos
          </h3>
          <p className="text-sm text-[#282339]/85 leading-relaxed">
            Anyone can inspect a public frontend bundle. That is why live prompts, answer keys, drawings, and future scenario twists belong in Supabase tables protected by Row Level Security and role-scoped RPC functions. Only the public Supabase URL and publishable/anon key belong in VITE_* variables. Never place service_role keys anywhere in the frontend.
          </p>
        </div>
      </main>
    </div>
  );
};
